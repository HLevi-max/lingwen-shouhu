import { chromium } from 'playwright';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './static-server.mjs';

const root = fileURLToPath(new URL(process.argv.includes('--root=dist')?'../dist/':'../',import.meta.url));
const artifacts = fileURLToPath(new URL('../artifacts/', import.meta.url));
const baseArgument = process.argv.find((argument) => argument.startsWith('--base='));
const { server, origin } = baseArgument
  ? { server:{ close(){} }, origin:baseArgument.slice(7).replace(/\/$/, '') }
  : await startStaticServer(root);
const report = { base:origin, checks:{}, sequence:[], errors:[] };
let browser;
const check = (condition, message) => { if (!condition) throw new Error(message); };
const debug = (page) => page.evaluate(() => window.__narrationDebug?.());

function watch(page) {
  page.on('pageerror', (error) => report.errors.push(error.message));
  page.on('response', (response) => { if (response.status() >= 400) report.errors.push(`HTTP ${response.status()} ${response.url()}`); });
  page.on('console', (message) => { if (message.type() === 'error') report.errors.push(message.text()); });
}

async function checkMobileLayout(page, width) {
  await page.setViewportSize({ width, height:844 });
  const result = await page.evaluate(() => ({
    viewport:innerWidth,
    scrollWidth:document.documentElement.scrollWidth,
    buttons:[...document.querySelectorAll('.narration-button')].map((button) => {
      const box = button.getBoundingClientRect();
      return { id:button.id, width:box.width, height:box.height };
    }),
    visibleSubtitles:window.__narrationDebug().visibleSubtitles,
  }));
  check(result.scrollWidth <= width, `${width}px 页面出现横向溢出：${result.scrollWidth}`);
  check(result.buttons.every((button) => button.width >= 44 && button.height >= 44), `${width}px 播放按钮触控区不足 44px：${JSON.stringify(result.buttons)}`);
  check(result.visibleSubtitles === 2, `${width}px 字幕未全部显示`);
  report.checks[`mobile${width}`] = result;
}

try {
  browser = await chromium.launch({ headless:true });
  const context = await browser.newContext({ viewport:{ width:390, height:844 }, deviceScaleFactor:1, isMobile:true, hasTouch:true });
  const page = await context.newPage();
  watch(page);
  await page.goto(origin);
  await page.waitForFunction(() => window.__immersiveReady && window.__narrationDebug?.().state === 'idle');
  // The player now lives in a nested drawer. Exercise the same click handler without a camera.
  await page.locator('#open-narration').evaluate(b=>b.click());
  await page.locator('#narration-panel.is-visible').waitFor();
  const script=await page.evaluate(()=>fetch('assets/audio/narration.json').then(r=>r.json()));
  check(script.segments.length===2 && script.totalDuration===15.458, '八卡版青铜虎音轨清单已变更');

  const initial = await debug(page);
  check(initial.audioPaused && initial.currentTime === 0, '进入页面时音频自动播放');
  check(initial.totalDuration === script.totalDuration && script.segments.at(-1).end === initial.totalDuration, `总时长不符合要求：${initial.totalDuration}`);
  check(initial.visibleSubtitles === 2, '未播放时字幕没有完整显示');
  check(initial.activeSubtitle === null, '未播放时不应有当前句高亮');
  check(await page.locator('#narration-audio').evaluate((audio) => !audio.autoplay && !audio.hasAttribute('autoplay')), 'audio 含有自动播放设置');
  report.checks.noAutoplay = initial;
  await checkMobileLayout(page,390);
  await page.screenshot({ path:`${artifacts}/narration-ready-mobile.png`, fullPage:true });

  await page.click('#narration-play');
  await page.waitForFunction(() => window.__narrationDebug().state === 'playing' && window.__narrationDebug().currentTime > 0.65);
  let current = await debug(page);
  check(current.activeSubtitle === 'background-1' && !current.audioPaused, '播放后第一句未高亮或音频未播放');
  report.checks.play = current;

  await page.click('#narration-pause');
  const pausedAt = (await debug(page)).currentTime;
  await page.waitForTimeout(650);
  current = await debug(page);
  check(current.state === 'paused' && current.audioPaused, '暂停状态异常');
  check(Math.abs(current.currentTime - pausedAt) < 0.08, `暂停后进度仍变化：${pausedAt} → ${current.currentTime}`);
  check(current.visibleSubtitles === 2, '暂停后字幕被隐藏');
  report.checks.pause = { pausedAt, afterWait:current.currentTime };

  await page.click('#narration-play');
  await page.waitForFunction((time) => window.__narrationDebug().state === 'playing' && window.__narrationDebug().currentTime > time + 0.35, pausedAt);
  report.checks.resume = await debug(page);

  await page.click('#narration-replay');
  await page.waitForFunction(() => window.__narrationDebug().state === 'playing' && window.__narrationDebug().currentTime > 0.15 && window.__narrationDebug().currentTime < 2);
  current = await debug(page);
  check(current.currentSegment === 'background-1' && current.activeSubtitle === 'background-1', '重新播放未回到第一句');
  report.checks.replay = current;

  // 从头完整播放一次，记录每一次真实字幕切换及两段音频衔接。
  await page.click('#narration-replay');
  const started = Date.now();
  let lastSubtitle = null;
  while (Date.now() - started < 45000) {
    current = await debug(page);
    if (current.activeSubtitle && current.activeSubtitle !== lastSubtitle) {
      report.sequence.push({ id:current.activeSubtitle, at:current.currentTime });
      lastSubtitle = current.activeSubtitle;
    }
    if (current.state === 'ended') break;
    await page.waitForTimeout(100);
  }
  current = await debug(page);
  check(current.state === 'ended', '完整讲解未在 45 秒内结束');
  check(report.sequence.map((item) => item.id).join(',') === 'background-1,background-2', `两句播放顺序异常：${JSON.stringify(report.sequence)}`);
  const finalProgress = await page.locator('#narration-progress').evaluate((progress) => ({ value:progress.value, max:progress.max, text:progress.textContent }));
  check(Math.abs(finalProgress.value / finalProgress.max - 1) < 0.0001 && finalProgress.text === '100%', `结束后进度不是 100%：${JSON.stringify(finalProgress)}`);
  report.checks.complete = { state:current, progress:finalProgress, wallSeconds:(Date.now()-started)/1000 };
  await page.screenshot({ path:`${artifacts}/narration-complete-mobile.png`, fullPage:true });

  // 静音播放与直接阅读均保留全部字幕。
  await page.locator('#narration-audio').evaluate((audio) => { audio.muted = true; });
  await page.click('#narration-replay');
  await page.waitForFunction(() => window.__narrationDebug().currentTime > 0.3);
  current = await debug(page);
  check(current.audioMuted && current.visibleSubtitles === 2 && current.activeSubtitle === 'background-1', '静音播放时字幕或高亮异常');
  await page.click('#narration-pause');
  report.checks.mutedReading = current;

  await checkMobileLayout(page,375);
  await page.screenshot({ path:`${artifacts}/narration-paused-375.png`, fullPage:true });
  await page.setViewportSize({ width:1440, height:1000 });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '桌面讲解区出现横向溢出');
  await page.locator('#narration-panel').screenshot({ path:`${artifacts}/narration-desktop.png` });
  report.checks.desktop = true;

  check(report.errors.length === 0, report.errors.join('\n'));
  console.log(JSON.stringify(report,null,2));
} catch (error) {
  report.failure = error.message;
  console.error(JSON.stringify(report,null,2));
  process.exitCode = 1;
} finally {
  writeFileSync(`${artifacts}/narration-report.json`,JSON.stringify(report,null,2));
  await browser?.close();
  server.close();
}
