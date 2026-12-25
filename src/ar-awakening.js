const GOLD = 0xc69a55;
const BRONZE = 0x68b89b;
const DURATION = 12.6;
const FALLBACK_DURATION = 1.6;
const PARTICLE_COUNT = 72;
const FRAGMENT_COUNT = 22;
const STONE_BIRD = [0.32473433017730713, 2.4305100440979004, 0.0905611589550972];
const STONE_WING_SCALE = 0.48;
const STONE_TAIL_PATHS = [0, 1].map((tail) => [
  [-2.08, 0.58 + tail * 0.06, 0.54], [-2.38, 0.74 + tail * 0.05, 0.59],
  [-2.32, 1.03 + tail * 0.04, 0.63], [-2.08, 1.00 + tail * 0.04, 0.60],
]);

const KEYFRAMES = [
  { id:'scan', start:0, end:1.8, label:'01 · 扫描卡面', caption:'光圈掠过卡面，云雷纹依次点亮' },
  { id:'assemble', start:1.8, end:4.4, label:'02 · 碎片聚合', caption:'细小的金色碎片，聚成清晰轮廓' },
  { id:'details', start:4.4, end:6.2, label:'03 · 纹样苏醒', caption:'沿着金色的轮廓，寻找器物上的细节' },
  { id:'orbit', start:6.2, end:9.2, label:'04 · 环绕观形', caption:'换个角度，看看器物的另一面' },
  { id:'transform', start:9.2, end:11.6, label:'05 · 古意新作', caption:'让馆藏的身影与眼前的造型重叠' },
  { id:'ready', start:11.6, end:DURATION, label:'06 · 唤醒完成', caption:'古老纹样，正在获得新的形态' },
];

const clamp01 = (value) => THREE.MathUtils.clamp(value, 0, 1);
const range = (value, start, end) => clamp01((value - start) / (end - start));
const smooth = (value) => { const p = clamp01(value); return p * p * (3 - 2 * p); };
const easeInOut = (value) => value < 0.5 ? 4 * value ** 3 : 1 - ((-2 * value + 2) ** 3) / 2;

function seededRandom(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6D2B79F5;
    let result = value;
    result = Math.imul(result ^ result >>> 15, result | 1);
    result ^= result + Math.imul(result ^ result >>> 7, result | 61);
    return ((result ^ result >>> 14) >>> 0) / 4294967296;
  };
}

function lineMaterial(color = GOLD) {
  return new THREE.LineBasicMaterial({ color, transparent:true, opacity:0, blending:THREE.NormalBlending, depthWrite:false });
}

function makeWireframe(source, material) {
  // 将全部结构边变换到模型根坐标并合并，线稿只需一次 draw call。
  const positions = [];
  const point = new THREE.Vector3();
  function visit(node, parentMatrix) {
    const local = new THREE.Matrix4().compose(node.position, node.quaternion, node.scale);
    const matrix = new THREE.Matrix4().multiplyMatrices(parentMatrix, local);
    if (node.isMesh) {
      const edges = new THREE.EdgesGeometry(node.geometry, 32);
      const attribute = edges.getAttribute('position');
      for (let index = 0; index < attribute.count; index++) {
        point.fromBufferAttribute(attribute, index).applyMatrix4(matrix);
        positions.push(point.x, point.y, point.z);
      }
      edges.dispose();
    }
    for (const child of node.children) visit(child, matrix);
  }
  for (const child of source.children) visit(child, new THREE.Matrix4());
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const lines = new THREE.LineSegments(geometry, material);
  lines.position.copy(source.position);
  lines.quaternion.copy(source.quaternion);
  lines.scale.copy(source.scale);
  lines.renderOrder = 5;
  return lines;
}

function makeLeiwenMotif(x, y, index) {
  // 由连续转向生成方折回旋路径，不复刻未经核实的文物细部。
  const points = [new THREE.Vector3(0.5, 0.5, 0)];
  const lengths = [1, 1, 1, 0.72, 0.72, 0.44, 0.44, 0.18];
  const directions = [[-1,0],[0,-1],[1,0],[0,1]];
  let current = new THREE.Vector2(0.5, 0.5);
  lengths.forEach((length, step) => {
    const direction = directions[step % directions.length];
    current = current.clone().add(new THREE.Vector2(direction[0] * length, direction[1] * length));
    points.push(new THREE.Vector3(current.x, current.y, 0));
  });
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(points), lineMaterial(index % 2 ? BRONZE : GOLD));
  line.position.set(x, y, 0.018);
  line.scale.setScalar(0.13);
  line.renderOrder = 4;
  return line;
}

function makeWing(side, material) {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(side * 0.09, 0.08, side * 0.15, 0.02);
  shape.quadraticCurveTo(side * 0.09, -0.025, 0, 0);
  const wing = new THREE.Mesh(new THREE.ShapeGeometry(shape, 8), material);
  wing.renderOrder = 8;
  return wing;
}

/**
 * 识别成功后的单次开场仪式。所有视觉层都挂在识别目标下，不移动 MindAR 相机。
 * 产品模型只改变透明度、发光和展示角度；结束后完整恢复，热点继续接管原模型。
 */
export class ARAwakeningExperience {
  constructor({ scene, details, audio }) {
    this.scene = scene;
    this.details = details;
    this.audio = audio;
    this.views = new Map();
    this.playedProducts = new Set();
    this.activeIndex = -1;
    this.state = 'idle';
    this.elapsed = 0;
    this.tracking = false;
    this.currentStage = 'idle';
    this.lastFrame = performance.now();
    this.soundEnabled = false;
    this.fps = null;
    this.sampleFrames = 0;
    this.sampleSeconds = 0;
    this.forcedFull = new URLSearchParams(location.search).get('motion') === 'full';
    this.forcedLow = new URLSearchParams(location.search).get('motion') === 'low';
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.baseLowPower = this.forcedLow || this.reducedMotion ||
      (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
      (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4);
    this.lowPower = Boolean(this.baseLowPower);

    this.ui = document.querySelector('#awakening-ui');
    this.final = document.querySelector('#awakening-final');
    this.skipButton = document.querySelector('#awakening-skip');
    this.replayButton = document.querySelector('#awakening-replay');
    this.soundButton = document.querySelector('#awakening-sound');
    this.progress = document.querySelector('#awakening-progress-fill');
    this.stageLabel = document.querySelector('#awakening-stage');
    this.caption = document.querySelector('#awakening-caption');
    this.skipButton.addEventListener('click', () => this.skip());
    this.replayButton.addEventListener('click', () => this.replay());
    document.querySelector('#awakening-replay-final').addEventListener('click', () => this.replay());
    document.querySelector('#awakening-start').addEventListener('click', () => this.explore());
    this.soundButton.addEventListener('click', () => this.toggleSound());
    this.audio.addEventListener('ended', () => { this.audio.currentTime = 0; });
    this.tick = this.tick.bind(this);
    requestAnimationFrame(this.tick);
  }

  duration() { return this.lowPower ? FALLBACK_DURATION : DURATION; }

  /** 同一目标重新载入模型（例如重试）时释放旧图层，避免重复注册叠加与资源泄漏。 */
  disposeView(view) {
    if (!view) return;
    view.group.removeFromParent();
    view.group.traverse((node) => {
      // 精灵共用内部几何体，只释放材质；扁平贴图由所有图层共享，也不释放。
      if (node.isSprite) { node.material?.dispose?.(); return; }
      node.geometry?.dispose?.();
      view.flatTexture?.dispose?.();
      const material = node.material;
      if (Array.isArray(material)) material.forEach((item) => item.dispose?.());
      else material?.dispose?.();
    });
  }

  registerModel(index, gltf, baseScale, basePosition, product) {
    const target = document.querySelector(`#target-${index}`);
    this.disposeView(this.views.get(index));
    const group = new THREE.Group();
    group.name = `Awakening_${product.id}`;
    group.visible = false;
    target.object3D.add(group);

    const wireMaterial = new THREE.LineBasicMaterial({
      color:BRONZE, transparent:true, opacity:0,
      blending:THREE.NormalBlending, depthWrite:false,
    });
    const wireframe = makeWireframe(gltf.object3D, wireMaterial);
    group.add(wireframe);
    if (product.id === '08') wireframe.position.add(gltf.object3D.parent.position);

    const ringMaterial = new THREE.MeshBasicMaterial({ color:GOLD, transparent:true, opacity:0, side:THREE.DoubleSide, blending:THREE.NormalBlending, depthWrite:false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.39, 0.405, 64), ringMaterial);
    ring.position.z = 0.012;
    const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.48, 0.486, 64), ringMaterial.clone());
    outerRing.position.z = 0.012;
    group.add(ring, outerRing);

    const motifs = [
      makeLeiwenMotif(-0.35, 0.48, 0), makeLeiwenMotif(0.35, 0.48, 1),
      makeLeiwenMotif(-0.35, -0.48, 2), makeLeiwenMotif(0.35, -0.48, 3),
    ];
    group.add(...motifs);

    const random = seededRandom(4100 + index * 97);
    const particlePositions = new Float32Array(PARTICLE_COUNT * 3);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const angle = random() * Math.PI * 2;
      const radius = 0.25 + random() * 0.42;
      particlePositions[i * 3] = Math.cos(angle) * radius;
      particlePositions[i * 3 + 1] = 0.12 + random() * 0.72;
      particlePositions[i * 3 + 2] = (random() - 0.5) * 0.4;
    }
    const particleGeometry = new THREE.BufferGeometry();
    particleGeometry.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    const particleMaterial = new THREE.PointsMaterial({ color:BRONZE, size:0.018, transparent:true, opacity:0, blending:THREE.AdditiveBlending, depthWrite:false, sizeAttenuation:true });
    const particles = new THREE.Points(particleGeometry, particleMaterial);
    group.add(particles);

    const fragmentMaterial = new THREE.MeshBasicMaterial({ color:GOLD, transparent:true, opacity:0, blending:THREE.AdditiveBlending, depthWrite:false });
    const fragmentGeometry = new THREE.TetrahedronGeometry(0.027, 0);
    const fragments = [];
    for (let i = 0; i < FRAGMENT_COUNT; i++) {
      const mesh = new THREE.Mesh(fragmentGeometry, fragmentMaterial);
      const angle = random() * Math.PI * 2;
      const radius = 0.36 + random() * 0.28;
      const from = new THREE.Vector3(Math.cos(angle) * radius, 0.08 + random() * 0.72, Math.sin(angle) * radius * 0.5);
      const toAngle = random() * Math.PI * 2;
      const to = new THREE.Vector3(Math.cos(toAngle) * (0.08 + random() * 0.19), 0.2 + random() * 0.42, Math.sin(toAngle) * 0.09);
      mesh.position.copy(from);
      mesh.userData = { from, to, spin:0.5 + random() };
      fragments.push(mesh);
      group.add(mesh);
    }

    // 扁平图形按款取用：01 用虎鸟扁平图形，07、08 用两面对照图版。
    const flatTexture = new THREE.TextureLoader().load(product.flat || 'assets/awakening/flat-tiger-bird.webp', texture => {
      if (product.id !== '08') return;
      // Keep the printed face on the physical card from showing between the two views.
      const plate = document.createElement('canvas');
      plate.width = 1248;
      plate.height = 784;
      const g = plate.getContext('2d');
      g.fillStyle = '#14332f';
      g.fillRect(0,0,plate.width,plate.height);
      g.strokeStyle = '#d7b47b';
      g.lineWidth = 3;
      g.strokeRect(14,14,plate.width-28,plate.height-28);
      g.filter = 'brightness(1.28)';
      g.drawImage(texture.image,30,19,plate.width-60,plate.height-38);
      texture.image = plate;
      texture.needsUpdate = true;
    });
    flatTexture.colorSpace = THREE.SRGBColorSpace;
    const flatMaterial = new THREE.SpriteMaterial({ map:flatTexture, transparent:true, opacity:0, depthWrite:false });
    const flat = new THREE.Sprite(flatMaterial);
    flat.position.set(0, product.id === '08' ? 0.16 : 0.45, 0.16);
    flat.scale.set(0.76, 0.475, 1);
    flatTexture.onUpdate = () => {
      const image=flatTexture.image;
      if (image?.width) {
        const ratio=image.width/image.height;
        flat.scale.set(Math.min(.81,.72*ratio),Math.min(.72,.81/ratio),1);
      }
      flatTexture.onUpdate=null;
    };
    group.add(flat);

    const wingMaterial = new THREE.MeshBasicMaterial({ color:GOLD, transparent:true, opacity:0, side:THREE.DoubleSide, blending:THREE.NormalBlending, depthWrite:false });
    const wings = new THREE.Group();
    wings.userData.baseScale = product.id === '01' ? STONE_WING_SCALE : 1;
    const localBird = new THREE.Vector3(...STONE_BIRD).multiplyScalar(baseScale).add(basePosition);
    wings.position.copy(localBird);
    const leftWing = makeWing(-1, wingMaterial);
    const rightWing = makeWing(1, wingMaterial);
    wings.add(leftWing, rightWing);
    group.add(wings);

    const tailGroup = new THREE.Group();
    const tailCurves = [];
    const tailRunners = [];
    const tailMaterial = lineMaterial(BRONZE);
    const runnerMaterial = new THREE.MeshBasicMaterial({ color:GOLD, transparent:true, opacity:0, blending:THREE.AdditiveBlending, depthWrite:false });
    const runnerGeometry = new THREE.SphereGeometry(0.012, 6, 4);
    for (let tail = 0; tail < 2; tail++) {
      const points = STONE_TAIL_PATHS[tail].map((point) => new THREE.Vector3(...point).multiplyScalar(baseScale).add(basePosition));
      const curve = new THREE.CatmullRomCurve3(points, true);
      tailCurves.push(curve);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(curve.getPoints(48)), tailMaterial);
      tailGroup.add(line);
      for (let bead = 0; bead < 4; bead++) {
        const runner = new THREE.Mesh(runnerGeometry, runnerMaterial);
        runner.userData.offset = bead / 4 + tail * 0.12;
        tailRunners.push(runner);
        tailGroup.add(runner);
      }
    }
    group.add(tailGroup);

    const materialRecords = [];
    gltf.object3D.traverse((node) => {
      if (!node.isMesh) return;
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        materialRecords.push({
          material, opacity:material.opacity, transparent:material.transparent, depthWrite:material.depthWrite,
          emissive:material.emissive?.clone() || null, emissiveIntensity:material.emissiveIntensity || 0,
        });
      }
    });

    this.views.set(index, {
      product, gltf, baseScale, basePosition:basePosition.clone(), baseQuaternion:gltf.object3D.quaternion.clone(),
      group, wireframe, wireMaterial, ring, outerRing, motifs, particles, fragments, flat, flatTexture,
      wings, leftWing, rightWing, wingMaterial, tailGroup, tailCurves, tailRunners, tailMaterial, runnerMaterial,
      materialRecords, productOpacity:1,
    });
  }

  shouldPlay(productId) { return !this.playedProducts.has(productId); }

  prepareTarget(index) {
    const productId = String(index + 1).padStart(2, '0');
    const play = this.shouldPlay(productId);
    if (play) this.details.setInteractionEnabled(false);
    return play;
  }

  onTargetFound(index) {
    const view = this.views.get(index);
    if (!view) return;
    this.tracking = true;
    if (!this.shouldPlay(view.product.id)) {
      this.activeIndex = index;
      this.restore(view);
      // 唤醒刚结束、用户还没点"开始探索"时必须留着收尾界面：
      // 否则"开始探索"入口与 2D 展品介绍入口会一起消失，只能重播整段仪式。
      if (this.state !== 'ready') this.hideUI();
      this.details.setInteractionEnabled(true);
      this.replayButton.hidden = false;
      document.querySelector('#ar-result').hidden = false;
      return;
    }
    if (this.activeIndex !== index || this.state === 'idle') this.start(index, { userGesture:false });
    else {
      this.activeIndex = index;
      this.state = 'playing';
      this.tracking = true;
      this.showUI();
    }
    this.audio.pause(); // 识别事件不是用户手势，绝不在这里启动声音。
  }

  /**
   * 同一目标短暂丢失后重新找回：保留用户当前的模型姿态、细节过渡与热点高亮，只恢复界面。
   * 只有目标被真正清除（clearTarget）或切换到别的目标时才会复位姿态。
   */
  resumeTarget(index) {
    const view = this.views.get(index);
    if (!view) return;
    this.tracking = true;
    if (this.shouldPlay(view.product.id)) { this.onTargetFound(index); return; }
    this.activeIndex = index;
    // 唤醒完成的收尾界面不应被一次短暂丢失静默关掉。
    if (this.state !== 'ready') this.hideUI();
    this.replayButton.hidden = false;
    document.querySelector('#ar-result').hidden = false;
  }

  start(index, { userGesture = false } = {}) {
    if (this.activeIndex >= 0 && this.activeIndex !== index) {
      const previous = this.views.get(this.activeIndex);
      if (previous) { this.restore(previous); previous.group.visible = false; }
    }
    const view = this.views.get(index);
    if (!view) return;
    this.activeIndex = index;
    this.elapsed = 0;
    this.lowPower = Boolean(this.baseLowPower);
    this.state = 'playing';
    this.tracking = true;
    this.currentStage = this.lowPower ? 'fallback' : 'scan';
    this.sampleFrames = 0;
    this.sampleSeconds = 0;
    this.fps = null;
    this.details.setInteractionEnabled(false);
    this.resetModel(view);
    view.group.visible = !this.lowPower;
    this.showUI();
    this.final.hidden = true;
    this.skipButton.hidden = false;
    this.soundButton.hidden = false;
    this.audio.pause();
    this.audio.currentTime = 0;
    if (userGesture && this.soundEnabled) this.playSoundFromGesture();
    this.renderFrame(0);
  }

  pauseTarget(index) {
    if (index !== this.activeIndex || this.state !== 'playing') return;
    this.tracking = false;
    this.audio.pause();
    this.stageLabel.textContent = '已暂停 · 请保持小卡在画面中';
  }

  clearTarget(index) {
    if (index !== this.activeIndex) return;
    this.tracking = false;
    const view = this.views.get(index);
    if (view) view.group.visible = false;
    if (view && !this.shouldPlay(view.product.id)) this.restore(view);
    // 唤醒已完成时，收尾界面（开始探索）不能被一次目标清除静默关掉：
    // 否则用户既进不了探索状态，也拿不到 2D 展品介绍入口，只能重播整段仪式。
    if (this.state !== 'ready') this.hideUI();
    this.replayButton.hidden = true;
    this.audio.pause();
  }

  resetModel(view) {
    const object = view.gltf.object3D;
    object.position.copy(view.basePosition);
    object.scale.setScalar(view.baseScale);
    object.quaternion.copy(view.baseQuaternion);
    object.visible = true;
    const detailView = this.details.views.get(this.activeIndex);
    if (detailView) detailView.transition = null;
  }

  setProductOpacity(view, opacity) {
    view.productOpacity = opacity;
    for (const record of view.materialRecords) {
      record.material.opacity = record.opacity * opacity;
      const transparent = opacity < 0.999 ? true : record.transparent;
      if (record.material.transparent !== transparent) {
        record.material.transparent = transparent;
        record.material.needsUpdate = true;
      }
      record.material.depthWrite = opacity < 0.95 ? false : record.depthWrite;
    }
  }

  restore(view) {
    this.resetModel(view);
    this.setProductOpacity(view, 1);
    for (const record of view.materialRecords) {
      if (record.emissive && record.material.emissive) record.material.emissive.copy(record.emissive);
      record.material.emissiveIntensity = record.emissiveIntensity;
    }
    view.group.visible = false;
    view.wireMaterial.opacity = 0;
    view.flat.material.opacity = 0;
    this.details.clearHighlight();
  }

  showUI() {
    this.ui.hidden = false;
    document.body.classList.add('is-awakening');
    document.querySelector('#ar-result').hidden = true;
  }

  hideUI() {
    this.ui.hidden = true;
    this.final.hidden = true;
    document.body.classList.remove('is-awakening');
  }

  skip() {
    const view = this.views.get(this.activeIndex);
    if (!view) return;
    this.playedProducts.add(view.product.id);
    this.state = 'idle';
    this.audio.pause();
    this.audio.currentTime = 0;
    this.restore(view);
    this.hideUI();
    this.details.setInteractionEnabled(true);
    this.replayButton.hidden = false;
    document.querySelector('#ar-result').hidden = false;
    dispatchEvent(new CustomEvent('ar-awakening-explore', { detail:view.product.id }));
  }

  explore() { this.skip(); }

  replay() {
    const view = this.views.get(this.activeIndex);
    if (!view || !this.tracking) return;
    this.details.clearSelection();
    this.playedProducts.delete(view.product.id);
    this.start(this.activeIndex, { userGesture:true });
  }

  finish() {
    const view = this.views.get(this.activeIndex);
    if (!view || this.state === 'ready') return;
    this.elapsed = this.duration();
    this.state = 'ready';
    this.currentStage = 'ready';
    this.playedProducts.add(view.product.id);
    this.restore(view);
    this.audio.pause();
    this.progress.style.transform = 'scaleX(1)';
    this.stageLabel.textContent = '唤醒完成 · 艺术化演绎';
    this.caption.textContent = '从文物灵感到日常文创';
    this.final.hidden = false;
    this.skipButton.hidden = true;
    this.soundButton.hidden = true;
  }

  toggleSound() {
    this.soundEnabled = !this.soundEnabled;
    this.soundButton.setAttribute('aria-pressed', String(this.soundEnabled));
    this.soundButton.textContent = this.soundEnabled ? '声效 开' : '声效 关';
    if (this.soundEnabled && this.state === 'playing') this.playSoundFromGesture();
    else {
      this.audio.pause();
      if (!this.soundEnabled) this.audio.currentTime = 0;
    }
  }

  playSoundFromGesture() {
    if (!this.soundEnabled || this.state !== 'playing') return;
    const maxOffset = Number.isFinite(this.audio.duration) ? Math.min(this.elapsed, this.audio.duration) : 0;
    try { this.audio.currentTime = maxOffset; } catch { /* 元数据未就绪时从当前位置播放。 */ }
    const promise = this.audio.play();
    if (promise) promise.catch(() => {
      this.soundEnabled = false;
      this.soundButton.setAttribute('aria-pressed', 'false');
      this.soundButton.textContent = '声效 关';
      this.caption.textContent = '浏览器暂未允许声效，请再次点击开启';
    });
  }

  activateFallback() {
    if (this.lowPower || this.state !== 'playing') return;
    this.lowPower = true;
    this.elapsed = 0;
    this.currentStage = 'fallback';
    const view = this.views.get(this.activeIndex);
    if (view) {
      this.resetModel(view);
      view.group.visible = false;
    }
    this.audio.pause();
  }

  seek(seconds) {
    if (this.state !== 'playing') return;
    this.elapsed = THREE.MathUtils.clamp(Number(seconds) || 0, 0, this.duration());
    this.renderFrame(this.elapsed);
    if (this.elapsed >= this.duration()) this.finish();
  }

  stageAt(time) { return KEYFRAMES.find((stage) => time >= stage.start && time < stage.end) || KEYFRAMES.at(-1); }

  renderFrame(time) {
    const view = this.views.get(this.activeIndex);
    if (!view) return;
    const duration = this.duration();
    this.progress.style.transform = `scaleX(${clamp01(time / duration)})`;

    if (this.lowPower) {
      this.currentStage = 'fallback';
      this.stageLabel.textContent = '轻量唤醒 · 静态展示';
      this.caption.textContent = '已减少粒子与运动，保留淡入过渡';
      view.group.visible = false;
      this.resetModel(view);
      this.setProductOpacity(view, smooth(range(time, 0.08, 1.25)));
      return;
    }

    view.group.visible = true;
    const stage = this.stageAt(time);
    if (stage.id !== this.currentStage) {
      this.currentStage = stage.id;
      this.stageLabel.textContent = stage.label;
      this.caption.textContent = stage.caption;
    } else if (time === 0) {
      this.stageLabel.textContent = KEYFRAMES[0].label;
      this.caption.textContent = KEYFRAMES[0].caption;
    }

    const scan = smooth(range(time, 0, 1.8));
    const assemble = smooth(range(time, 1.8, 4.4));
    const detail = smooth(range(time, 4.4, 6.2));
    const orbit = easeInOut(range(time, 6.2, 9.2));
    const transform = smooth(range(time, 9.2, 11.6));

    view.ring.material.opacity = (1 - scan) * 0.82;
    view.outerRing.material.opacity = Math.sin(scan * Math.PI) * 0.7;
    view.ring.scale.setScalar(0.72 + scan * 0.52);
    view.outerRing.scale.setScalar(0.82 + scan * 0.35);
    view.ring.rotation.z = scan * Math.PI * 1.4;
    view.outerRing.rotation.z = -scan * Math.PI;
    view.motifs.forEach((motif, index) => {
      motif.material.opacity = smooth(range(scan, index * 0.14, index * 0.14 + 0.42)) * (1 - assemble) * 0.9;
    });

    const wireFade = 1 - range(time, 4.4, 6.2) * 0.68;
    view.wireMaterial.opacity = assemble * wireFade * (1 - transform) * 0.46;
    view.wireframe.scale.setScalar(view.baseScale * (0.9 + assemble * 0.1));
    view.particles.material.opacity = assemble * (1 - range(time, 6.2, 9.2)) * 0.65;
    view.particles.rotation.y = time * 0.24;
    view.particles.rotation.z = time * 0.08;
    view.fragments.forEach((fragment) => {
      fragment.position.lerpVectors(fragment.userData.from, fragment.userData.to, assemble);
      fragment.rotation.set(time * fragment.userData.spin, time * 0.7, time * 0.45);
      fragment.scale.setScalar(1 - assemble * 0.55);
    });
    view.fragments[0].material.opacity = Math.sin(assemble * Math.PI) * 0.82;

    let productOpacity = 0;
    if (time >= 1.8 && time < 4.4) productOpacity = assemble * 0.34;
    else if (time >= 4.4 && time < 6.2) productOpacity = 0.34 + detail * 0.36;
    else if (time >= 6.2 && time < 9.2) productOpacity = 0.70 + orbit * 0.20;
    else if (time >= 9.2 && time < 11.6) productOpacity = transform < 0.5 ? 0.90 - transform * 1.5 : 0.15 + (transform - 0.5) * 1.7;
    else if (time >= 11.6) productOpacity = 1;
    this.setProductOpacity(view, clamp01(productOpacity));

    const orbitAngle = orbit * Math.PI * 2;
    view.gltf.object3D.rotation.y = orbitAngle;
    view.wireframe.rotation.y = orbitAngle;
    const transformScale = 1 - Math.sin(transform * Math.PI) * 0.05;
    view.gltf.object3D.scale.setScalar(view.baseScale * transformScale);
    view.flat.material.opacity = Math.sin(transform * Math.PI) * 0.96;

    const wingVisibility = Math.sin(detail * Math.PI);
    view.wingMaterial.opacity = view.product.id === '01' ? wingVisibility * 0.72 : 0;
    view.leftWing.rotation.z = -0.18 - Math.sin(detail * Math.PI * 2) * 0.32;
    view.rightWing.rotation.z = 0.18 + Math.sin(detail * Math.PI * 2) * 0.32;
    view.wings.scale.setScalar(view.wings.userData.baseScale * (0.85 + wingVisibility * 0.25));
    const tailVisibility = view.product.id === '01' ? Math.sin(range(time, 4.4, 9.2) * Math.PI) : 0;
    view.tailMaterial.opacity = tailVisibility * 0.55;
    view.runnerMaterial.opacity = tailVisibility * 0.9;
    view.tailRunners.forEach((runner, index) => {
      const curve = view.tailCurves[index < 4 ? 0 : 1];
      runner.position.copy(curve.getPoint((detail * 0.8 + orbit + runner.userData.offset) % 1));
    });

    // 发光只用于翅膀、尾部光点、碎片和粒子，保留产品原有的青铜绿材质。
    for (const record of view.materialRecords) {
      if (record.emissive && record.material.emissive) record.material.emissive.copy(record.emissive);
      record.material.emissiveIntensity = record.emissiveIntensity;
    }
  }

  tick(now) {
    const delta = Math.min(0.08, Math.max(0, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    if (this.state === 'playing' && this.tracking) {
      this.elapsed += delta;
      if (!this.lowPower && !this.forcedFull) {
        this.sampleFrames++;
        this.sampleSeconds += delta;
        if (this.sampleSeconds >= 2) {
          this.fps = Math.round(this.sampleFrames / this.sampleSeconds);
          if (this.fps < 24) this.activateFallback();
          this.sampleFrames = 0;
          this.sampleSeconds = 0;
        }
      }
      this.renderFrame(this.elapsed);
      if (this.elapsed >= this.duration()) this.finish();
    }
    requestAnimationFrame(this.tick);
  }

  debug() {
    const view = this.views.get(this.activeIndex);
    return {
      state:this.state, productId:view?.product.id || null, elapsed:this.elapsed, duration:this.duration(),
      stage:this.currentStage, lowPower:this.lowPower, tracking:this.tracking, fps:this.fps,
      playedProducts:[...this.playedProducts], particleCount:this.lowPower ? 0 : PARTICLE_COUNT,
      fragmentCount:this.lowPower ? 0 : FRAGMENT_COUNT,
      ringOpacity:view?.ring.material.opacity || 0,
      motifsLit:view?.motifs.filter((motif) => motif.material.opacity > 0.45).length || 0,
      wireframeOpacity:view?.wireMaterial.opacity || 0, productOpacity:view?.productOpacity ?? 0,
      orbitDegrees:view ? THREE.MathUtils.radToDeg(view.gltf.object3D.rotation.y) : 0,
      wingOpacity:view?.wingMaterial.opacity || 0, tailOpacity:view?.runnerMaterial.opacity || 0,
      flatOpacity:view?.flat.material.opacity || 0,
      modelPosition:view?.gltf.object3D.position.toArray() || null,
      targetPosition:view ? document.querySelector(`#target-${this.activeIndex}`).object3D.position.toArray() : null,
      uiVisible:!this.ui.hidden, finalVisible:!this.final.hidden,
      hotspotsEnabled:this.details.interactionEnabled,
      soundEnabled:this.soundEnabled, audioPaused:this.audio.paused,
    };
  }
}
