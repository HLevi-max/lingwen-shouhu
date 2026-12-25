const $ = (selector) => document.querySelector(selector);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function formatTime(seconds) {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  return `${String(Math.floor(safeSeconds / 60)).padStart(2, '0')}:${String(safeSeconds % 60).padStart(2, '0')}`;
}

/**
 * 四段本地 MP3 共用一条全局时间轴。每段真实时长由 build-narration.mjs 写入
 * assets/audio/narration.json，因此替换录音后不需要手工调整字幕时间。
 */
export async function createNarration() {
  const audio = $('#narration-audio');
  const playButton = $('#narration-play');
  const pauseButton = $('#narration-pause');
  const replayButton = $('#narration-replay');
  const progress = $('#narration-progress');
  const statusText = $('#narration-status');
  const lines = [...document.querySelectorAll('.narration-line')];
  if (!audio || !playButton || !pauseButton || !replayButton || !progress || !lines.length) return null;

  let data;
  let state = 'loading';
  let currentIndex = 0;
  let pausedAt = 0;
  let session = 0;
  let segmentTimer = null;
  let animationFrame = null;
  let hasStarted = false;

  audio.autoplay = false;
  audio.preload = 'metadata';

  function globalTime() {
    if (state === 'idle' || state === 'loading') return 0;
    if (state === 'ended') return data.totalDuration;
    if (state === 'paused' || state === 'error') return pausedAt;
    const segment = data.segments[currentIndex];
    const localTime = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
    return clamp(segment.start + Math.min(localTime, segment.duration), 0, data.totalDuration);
  }

  function render() {
    if (!data) return;
    const time = globalTime();
    progress.value = time;
    progress.textContent = `${Math.round(time / data.totalDuration * 100)}%`;
    progress.setAttribute('aria-valuetext', `${formatTime(time)}，共 ${formatTime(data.totalDuration)}`);
    $('#narration-current').textContent = formatTime(time);
    $('#narration-duration').textContent = formatTime(data.totalDuration);

    let activeIndex = currentIndex;
    if (state === 'ended') activeIndex = data.segments.length - 1;
    lines.forEach((line, index) => {
      const active = hasStarted && index === activeIndex;
      line.classList.toggle('is-active', active);
      line.classList.toggle('is-past', hasStarted && index < activeIndex);
      if (active) line.setAttribute('aria-current', 'step');
      else line.removeAttribute('aria-current');
    });

    playButton.disabled = state === 'loading' || state === 'playing';
    pauseButton.disabled = state !== 'playing' && state !== 'starting';
    replayButton.disabled = state === 'loading';
    $('.narration-play-label').textContent = state === 'paused' ? '继续播放' : state === 'ended' ? '再次播放' : '播放';
  }

  function clearScheduledSegment() {
    if (segmentTimer !== null) clearTimeout(segmentTimer);
    segmentTimer = null;
  }

  function stopAnimation() {
    if (animationFrame !== null) cancelAnimationFrame(animationFrame);
    animationFrame = null;
  }

  function animate() {
    animationFrame = null;
    if (state !== 'playing') return;
    render();
    animationFrame = requestAnimationFrame(animate);
  }

  function startAnimation() {
    stopAnimation();
    if (state === 'playing') animationFrame = requestAnimationFrame(animate);
  }

  function setSource(index) {
    const segment = data.segments[index];
    if (audio.dataset.segmentId !== segment.id) {
      audio.src = segment.src;
      audio.dataset.segmentId = segment.id;
      audio.load();
    }
  }

  function finish(token) {
    if (token !== session) return;
    clearScheduledSegment();
    stopAnimation();
    state = 'ended';
    pausedAt = data.totalDuration;
    statusText.textContent = '讲解已播放完毕，可重新播放。';
    render();
  }

  async function playAt(time, token) {
    if (token !== session) return;
    if (time >= data.totalDuration) {
      finish(token);
      return;
    }

    let index = data.segments.findIndex((segment, segmentIndex) =>
      time < segment.end || (segmentIndex < data.segments.length - 1 && time < data.segments[segmentIndex + 1].start));
    if (index < 0) index = data.segments.length - 1;
    const segment = data.segments[index];

    // 停顿期间保留上一句高亮，再按全局时间轴进入下一句。
    if (time >= segment.end && index < data.segments.length - 1) {
      currentIndex = index;
      state = 'playing';
      render();
      const delay = Math.max(0, (data.segments[index + 1].start - time) * 1000);
      clearScheduledSegment();
      segmentTimer = setTimeout(() => {
        segmentTimer = null;
        void playAt(data.segments[index + 1].start, token);
      }, delay);
      return;
    }

    currentIndex = index;
    state = 'starting';
    render();
    setSource(index);
    const localTime = clamp(time - segment.start, 0, segment.duration);
    try {
      if (Math.abs(audio.currentTime - localTime) > 0.08) audio.currentTime = localTime;
      await audio.play();
      if (token !== session) {
        audio.pause();
        return;
      }
      state = 'playing';
      hasStarted = true;
      statusText.textContent = `正在播放：${segment.section}`;
      render();
      startAnimation();
    } catch (error) {
      if (token !== session) return;
      pausedAt = time;
      state = 'error';
      stopAnimation();
      statusText.textContent = '音频暂时无法播放，请再次点击播放；字幕可直接阅读。';
      render();
    }
  }

  function play() {
    if (!data || state === 'playing' || state === 'starting') return;
    const token = ++session;
    clearScheduledSegment();
    stopAnimation();
    const resumeAt = state === 'paused' || state === 'error' ? pausedAt : 0;
    if (state === 'ended' || state === 'idle') {
      currentIndex = 0;
      hasStarted = false;
      audio.currentTime = 0;
    }
    statusText.textContent = '正在准备本地音频…';
    void playAt(resumeAt, token);
  }

  function pause() {
    if (!data || (state !== 'playing' && state !== 'starting')) return;
    pausedAt = globalTime();
    ++session;
    clearScheduledSegment();
    stopAnimation();
    audio.pause();
    state = 'paused';
    statusText.textContent = '已暂停，字幕仍可阅读。';
    render();
  }

  function replay() {
    if (!data || state === 'loading') return;
    ++session;
    clearScheduledSegment();
    stopAnimation();
    audio.pause();
    state = 'idle';
    pausedAt = 0;
    currentIndex = 0;
    hasStarted = false;
    setSource(0);
    audio.currentTime = 0;
    render();
    play();
  }

  audio.addEventListener('timeupdate', render);
  audio.addEventListener('ended', () => {
    if (state !== 'playing') return;
    const token = session;
    stopAnimation();
    if (currentIndex === data.segments.length - 1) {
      finish(token);
      return;
    }
    render();
    clearScheduledSegment();
    segmentTimer = setTimeout(() => {
      segmentTimer = null;
      void playAt(data.segments[currentIndex + 1].start, token);
    }, data.gapSeconds * 1000);
    // ended 后 audio.currentTime 保持在段尾，globalTime 因而停留在准确的分句终点。
  });
  audio.addEventListener('error', () => {
    if (!data || state === 'idle' || state === 'loading' || state === 'ended') return;
    pausedAt = globalTime();
    ++session;
    clearScheduledSegment();
    stopAnimation();
    state = 'error';
    statusText.textContent = '本地音频载入失败，请重试；字幕仍可阅读。';
    render();
  });
  playButton.addEventListener('click', play);
  pauseButton.addEventListener('click', pause);
  replayButton.addEventListener('click', replay);

  try {
    const response = await fetch('assets/audio/narration.json', { cache:'no-cache' });
    if (!response.ok) throw new Error(`讲解配置 ${response.status}`);
    data = await response.json();
    if (!Number.isFinite(data.totalDuration) || data.totalDuration <= 0 || data.segments.length !== lines.length) {
      throw new Error('讲解时长或字幕段数无效');
    }
    progress.max = data.totalDuration;
    lines.forEach((line, index) => {
      const segment = data.segments[index];
      line.dataset.segmentId = segment.id;
      line.querySelector('h3').textContent = segment.section;
      line.querySelector('p').textContent = segment.text;
    });
    state = 'idle';
    currentIndex = 0;
    setSource(0);
    statusText.textContent = `本地音频已就绪，共 ${Math.round(data.totalDuration)} 秒；点击播放开始。`;
    render();

    // 自动化测试只读取状态，不会触发播放。
    window.__narrationDebug = () => ({
      state,
      currentSegment:data.segments[currentIndex].id,
      currentTime:globalTime(),
      totalDuration:data.totalDuration,
      activeSubtitle:document.querySelector('.narration-line.is-active')?.dataset.segmentId || null,
      audioPaused:audio.paused,
      audioMuted:audio.muted,
      visibleSubtitles:lines.filter((line) => {
        const style = getComputedStyle(line);
        const box = line.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && box.height > 0;
      }).length,
    });
    return { play, pause, replay };
  } catch (error) {
    state = 'error';
    playButton.disabled = true;
    pauseButton.disabled = true;
    replayButton.disabled = true;
    statusText.textContent = '讲解音频暂未载入，以下字幕可直接阅读。';
    window.__narrationDebug = () => ({ state:'error', error:error.message, visibleSubtitles:lines.length });
    return null;
  }
}
