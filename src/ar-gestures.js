const DEGREES = Math.PI / 180;
const DRAG_DEGREES_PER_PIXEL = 0.4;
const MAX_PITCH_DEGREES = 38;
const MIN_ZOOM = 0.6;
const MAX_ZOOM = 2.4;
const RESET_DURATION = 320;
const WHEEL_ZOOM = 0.0012;
const KEY_STEP_DEGREES = 5;
const KEY_ZOOM = 1.1;
const HINT = '拖动旋转 · 双指缩放';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wrapDegrees = (value) => ((value + 180) % 360 + 360) % 360 - 180;

function snapshot(object) {
  return {
    position: object.position.toArray(),
    scale: object.scale.toArray(),
    quaternion: object.quaternion.toArray(),
  };
}

function samePose(a, b) {
  if (!a || !b) return false;
  return ['position', 'scale', 'quaternion'].every((key) =>
    a[key].length === b[key].length && a[key].every((value, index) => Math.abs(value - b[key][index]) < 1e-6));
}

/**
 * 单指拖动旋转、双指捏合（或滚轮）缩放当前识别到的模型；方向键与加减号提供键盘等价操作。
 * 只改写当前模型姿态：不新建面板、不重建场景，也不触碰语音与转译状态。
 * 姿态以“手势会话基准 + 偏移”合成，外部（热点、转译、唤醒）改写姿态后会自动重新取基准。
 * 同一时刻只有一个写入者：用户操作会取消热点视角过渡，外部过渡或改写会取消复位补间。
 */
export function createGestureExperience({ details, getIndex, canInteract }) {
  const layer = document.querySelector('#gesture-layer');
  const hud = document.querySelector('#gesture-hud');
  const readout = document.querySelector('#gesture-readout');
  const resetButton = document.querySelector('#gesture-reset');
  const announce = document.querySelector('#gesture-announce');
  if (!layer || !hud || !readout || !resetButton) return { debug: () => ({ supported:false }) };

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pointers = new Map();
  const rotation = new THREE.Euler(0, 0, 0, 'YXZ');
  let base = null;
  let state = { yaw:0, pitch:0, zoom:1 };
  let pose = null;
  let pinch = null;
  let tween = null;
  let frame = null;
  let announceTimer = null;
  let enabled = false;
  let label = '';

  function currentView() { return details.views.get(getIndex()) || null; }
  function currentObject() { return currentView()?.gltf.object3D || null; }

  function cancelTween() {
    if (frame) cancelAnimationFrame(frame);
    frame = null;
    tween = null;
  }

  function apply() {
    const view = currentView();
    const object = currentObject();
    if (!view || !object || !base) return;
    rotation.set(state.pitch * DEGREES, state.yaw * DEGREES, 0, 'YXZ');
    object.quaternion.setFromEuler(rotation).multiply(base.quaternion);
    object.position.copy(base.position);
    object.scale.setScalar(view.baseScale * state.zoom);
    pose = snapshot(object);
  }

  /** 外部改写过姿态时重新取基准，否则沿用本次手势会话的基准。 */
  function adopt(force) {
    const view = currentView();
    const object = currentObject();
    if (!view || !object) return false;
    if (force || !base || !samePose(pose, snapshot(object))) {
      base = { position:object.position.clone(), quaternion:object.quaternion.clone() };
      state = { yaw:0, pitch:0, zoom:clamp(object.scale.x / view.baseScale, MIN_ZOOM, MAX_ZOOM) };
    }
    return true;
  }

  function describe() {
    const view = currentView();
    const object = currentObject();
    if (!view || !object) return null;
    rotation.setFromQuaternion(object.quaternion, 'YXZ');
    return {
      yaw: Math.round(wrapDegrees(THREE.MathUtils.radToDeg(rotation.y))),
      pitch: Math.round(THREE.MathUtils.radToDeg(rotation.x)),
      zoom: object.scale.x / view.baseScale,
    };
  }

  function textFor(described) {
    const atRest = Math.abs(described.yaw) < 1 && Math.abs(described.pitch) < 1 && Math.abs(described.zoom - 1) < 0.01;
    return atRest ? HINT : `水平 ${described.yaw}° · 俯仰 ${described.pitch}° · ${described.zoom.toFixed(2)}×`;
  }

  function render() {
    const described = describe();
    if (!described) return;
    const text = textFor(described);
    if (text === label) return;
    label = text;
    readout.textContent = text;
  }

  /** 读屏播报只在一次操作结束后更新一次，拖动过程中不逐帧刷屏。 */
  function announceLater(delay = 0) {
    if (!announce) return;
    clearTimeout(announceTimer);
    announceTimer = setTimeout(() => {
      const described = describe();
      if (!described) return;
      const text = textFor(described);
      announce.textContent = text === HINT ? '已回到整体视角' : `模型视角：${text}`;
    }, delay);
  }

  function rotateBy(yawDegrees, pitchDegrees) {
    state.yaw = wrapDegrees(state.yaw + yawDegrees);
    state.pitch = clamp(state.pitch + pitchDegrees, -MAX_PITCH_DEGREES, MAX_PITCH_DEGREES);
    apply();
  }

  function zoomBy(factor) {
    if (!(factor > 0)) return;
    state.zoom = clamp(state.zoom * factor, MIN_ZOOM, MAX_ZOOM);
    apply();
  }

  /**
   * 用户开始操作即接管姿态：取消复位补间与热点视角过渡，避免两个写入者叠成混合姿态。
   * 返回是否需要按当前姿态重新取基准。
   */
  function takeOver() {
    const view = currentView();
    const rebaseline = Boolean(tween) || Boolean(view?.transition);
    if (view) view.transition = null;
    cancelTween();
    return rebaseline;
  }

  /** 复位补间立即落到目标姿态，用于需要先拿到确定姿态的场景（例如转译快照）。 */
  function settle() {
    if (!tween) return false;
    const { object, to } = tween;
    cancelTween();
    object.position.copy(to.position);
    object.quaternion.copy(to.quaternion);
    object.scale.setScalar(to.scale);
    pose = snapshot(object);
    render();
    announceLater();
    return true;
  }

  function step(now) {
    frame = null;
    if (!tween) return;
    const object = currentObject();
    // 目标切换或丢失、热点过渡开始、外部（唤醒、转译）改写了姿态：立即让出控制权。
    if (!object || object !== tween.object || currentView()?.transition || !samePose(snapshot(object), tween.last)) {
      cancelTween();
      return;
    }
    const progress = clamp((now - tween.started) / RESET_DURATION, 0, 1);
    const eased = 1 - (1 - progress) ** 3;
    object.position.lerpVectors(tween.from.position, tween.to.position, eased);
    object.quaternion.slerpQuaternions(tween.from.quaternion, tween.to.quaternion, eased);
    object.scale.setScalar(THREE.MathUtils.lerp(tween.from.scale, tween.to.scale, eased));
    pose = snapshot(object);
    tween.last = pose;
    if (progress >= 1) {
      tween = null;
      render();
      announceLater();
      return;
    }
    frame = requestAnimationFrame(step);
  }

  /** 回到整体视角：位置、缩放和朝向恢复为模型初始姿态。 */
  function reset(reverse = false) {
    const view = currentView();
    const object = currentObject();
    if (!view || !object) return;
    view.transition = null;
    cancelTween();
    pointers.clear();
    pinch = null;
    const to = { position:view.basePosition.clone(), quaternion:new THREE.Quaternion(), scale:view.baseScale };
    if (reverse === true) to.quaternion.setFromAxisAngle(new THREE.Vector3(0,1,0), Math.PI);
    base = { position:to.position.clone(), quaternion:to.quaternion.clone() };
    state = { yaw:0, pitch:0, zoom:1 };
    if (reducedMotion) {
      object.position.copy(to.position);
      object.quaternion.copy(to.quaternion);
      object.scale.setScalar(to.scale);
      pose = snapshot(object);
      render();
      announceLater();
      return;
    }
    tween = {
      object,
      started: performance.now(),
      from: { position:object.position.clone(), quaternion:object.quaternion.clone(), scale:object.scale.x },
      to,
      last: snapshot(object),
    };
    frame = requestAnimationFrame(step);
  }

  layer.addEventListener('pointerdown', (event) => {
    if (!enabled) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const rebaseline = takeOver();
    if (!adopt(rebaseline)) return;
    pointers.set(event.pointerId, { x:event.clientX, y:event.clientY });
    if (pointers.size >= 2) {
      const [first, second] = [...pointers.values()];
      pinch = Math.hypot(first.x - second.x, first.y - second.y);
    }
    try { layer.setPointerCapture(event.pointerId); } catch { /* 合成事件没有可捕获的指针。 */ }
    event.preventDefault();
  });

  layer.addEventListener('pointermove', (event) => {
    const pointer = pointers.get(event.pointerId);
    if (!pointer || !enabled) return;
    const deltaX = event.clientX - pointer.x;
    const deltaY = event.clientY - pointer.y;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    if (pointers.size >= 2) {
      const [first, second] = [...pointers.values()];
      const distance = Math.hypot(first.x - second.x, first.y - second.y);
      if (pinch && pinch > 0 && distance > 0) zoomBy(distance / pinch);
      pinch = distance;
    } else {
      rotateBy(deltaX * DRAG_DEGREES_PER_PIXEL, deltaY * DRAG_DEGREES_PER_PIXEL);
    }
    render();
  });

  function release(event) {
    if (!pointers.delete(event.pointerId)) return;
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) announceLater();
  }
  layer.addEventListener('pointerup', release);
  layer.addEventListener('pointercancel', release);
  layer.addEventListener('lostpointercapture', release);
  layer.addEventListener('contextmenu', (event) => event.preventDefault());
  layer.addEventListener('wheel', (event) => {
    if (!enabled) return;
    event.preventDefault();
    const rebaseline = takeOver();
    if (!adopt(rebaseline)) return;
    zoomBy(Math.exp(-event.deltaY * WHEEL_ZOOM));
    render();
    announceLater(400);
  }, { passive:false });

  layer.addEventListener('keydown', (event) => {
    if (!enabled || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === '0' || event.key === 'Home') {
      event.preventDefault();
      reset();
      return;
    }
    const actions = {
      ArrowLeft: () => rotateBy(-KEY_STEP_DEGREES, 0),
      ArrowRight: () => rotateBy(KEY_STEP_DEGREES, 0),
      ArrowUp: () => rotateBy(0, -KEY_STEP_DEGREES),
      ArrowDown: () => rotateBy(0, KEY_STEP_DEGREES),
      '+': () => zoomBy(KEY_ZOOM),
      '=': () => zoomBy(KEY_ZOOM),
      '-': () => zoomBy(1 / KEY_ZOOM),
      _: () => zoomBy(1 / KEY_ZOOM),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    const rebaseline = takeOver();
    if (!adopt(rebaseline)) return;
    action();
    render();
    announceLater(250);
  });

  const flipButton = document.querySelector('#markerFlip');
  flipButton.addEventListener('click', () => {
    if (!enabled || currentView()?.gltf.id !== 'model-08') return;
    reset(Math.abs(describe().yaw) < 90);
  });
  const craftButton = document.querySelector('#markerCraft');
  const markers = document.querySelector('#ar-hotspots');
  let craft=null, mounted=null;
  resetButton.addEventListener('click', () => { craft?.reset(); reset(); });

  function sync() {
    const index = getIndex();
    const next = Boolean(canInteract?.()) && index >= 0 && details.activeTarget === index && Boolean(currentObject());
    if (next !== enabled) {
      enabled = next;
      layer.hidden = !enabled;
      hud.hidden = !enabled;
      if (!enabled) {
        pointers.clear();
        pinch = null;
        // 复位补间不在这里取消：打开面板不应把模型停在过渡中间，由 step 播完或让出控制权。
      }
    }
    const model = index >= 0 && details.activeTarget === index ? details.views.get(index)?.gltf : null;
    if (model !== mounted) {
      craft?.destroy();
      mounted = model;
      flipButton.hidden = model?.id !== 'model-08';
      craft = model ? window.createCraft(model.getObject3D('mesh'), model.id.slice(6), craftButton) : null;
    }
    const moving = Boolean(craft?.active);
    if (markers.classList.contains('part-moving') !== moving) markers.classList.toggle('part-moving', moving);
    if (enabled) render();
    requestAnimationFrame(sync);
  }
  requestAnimationFrame(sync);

  return {
    reset,
    settle,
    get enabled() { return enabled; },
    debug: () => {
      const view = currentView();
      const object = currentObject();
      return {
        supported:true, enabled, label,
        layerVisible:!layer.hidden, hudVisible:!hud.hidden,
        pointers:pointers.size, tweening:Boolean(tween),
        yaw:state.yaw, pitch:state.pitch, zoom:state.zoom,
        pose:object ? snapshot(object) : null,
        base:view ? { scale:view.baseScale, position:view.basePosition.toArray() } : null,
        announce:announce?.textContent || '',
        keyboard:layer.tabIndex >= 0,
      };
    },
  };
}
