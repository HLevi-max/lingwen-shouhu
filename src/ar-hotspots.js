const GOLD = '#c69a55';
const toRadians = (degrees) => degrees * Math.PI / 180;
const easeInOut = (value) => value < 0.5 ? 4 * value ** 3 : 1 - ((-2 * value + 2) ** 3) / 2;

function makeHalo() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const drawing = canvas.getContext('2d');
  drawing.strokeStyle = GOLD;
  drawing.lineWidth = 7;
  drawing.beginPath(); drawing.arc(64,64,45,0,Math.PI * 2); drawing.stroke();
  drawing.strokeStyle = '#fffdf7';
  drawing.lineWidth = 2;
  drawing.beginPath(); drawing.arc(64,64,34,0,Math.PI * 2); drawing.stroke();
  const material = new THREE.SpriteMaterial({ map:new THREE.CanvasTexture(canvas), transparent:true, depthTest:false, depthWrite:false });
  const sprite = new THREE.Sprite(material);
  sprite.renderOrder = 20;
  sprite.visible = false;
  return sprite;
}

/** Screen-space touch buttons + model-space highlighting for MindAR. */
export class ARDetailExperience {
  constructor({ scene, container, guide }) {
    this.scene = scene;
    this.container = container;
    this.guide = guide;
    this.configs = {};
    this.views = new Map();
    this.buttons = new Map();
    this.choices = new Map();
    this.activeTarget = -1;
    this.selected = null;
    this.interactionEnabled = true;
    this.reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.halo = makeHalo();
    scene.object3D.add(this.halo);
    this.tick = this.tick.bind(this);
    requestAnimationFrame(this.tick);
  }

  configure(productConfigs) { this.configs = productConfigs || {}; }

  setInteractionEnabled(enabled, { preserveSelection = false } = {}) {
    this.interactionEnabled = enabled;
    if (!enabled) {
      if (!preserveSelection) this.clearSelection();
      this.container.hidden = true;
    } else {
      this.buildButtons();
      this.paintSelection();
      this.syncButtons();
    }
  }

  registerModel(index, gltf, baseScale, basePosition) {
    const previous = this.views.get(index);
    if (previous) {
      // 同一目标重新载入模型（例如重试）时，上一份克隆材质已不在当前模型上，释放掉避免泄漏。
      const inUse = new Set();
      gltf.object3D.traverse((node) => {
        if (!node.isMesh) return;
        for (const material of Array.isArray(node.material) ? node.material : [node.material]) inUse.add(material);
      });
      for (const record of previous.materialRecords) if (!inUse.has(record.material)) record.material.dispose();
    }
    const materialRecords = [];
    gltf.object3D.traverse((node) => {
      if (!node.isMesh) return;
      const clone = (material) => {
        const copy = material.clone();
        materialRecords.push({ material:copy, emissive:copy.emissive?.clone() || null, intensity:copy.emissiveIntensity || 0 });
        return copy;
      };
      node.material = Array.isArray(node.material) ? node.material.map(clone) : clone(node.material);
    });
    this.views.set(index, { gltf, baseScale, basePosition:basePosition.clone(), materialRecords, transition:null, highlightedMeshes:0 });
    if (this.activeTarget === index && this.selected) this.highlight(this.selected);
  }

  setActiveTarget(index) {
    this.clearSelection();
    this.activeTarget = index;
    this.buildButtons();
    this.transitionOverall();
  }

  clearTarget() {
    this.clearSelection();
    this.activeTarget = -1;
    for (const button of this.buttons.values()) button.remove();
    this.buttons.clear();
    this.choices.clear();
    document.querySelector('#detail-choices').replaceChildren();
    this.container.hidden = true;
    for (const view of this.views.values()) {
      view.transition = null;
      view.gltf.object3D.position.copy(view.basePosition);
      view.gltf.object3D.scale.setScalar(view.baseScale);
      view.gltf.object3D.quaternion.identity();
    }
  }

  clearSelection() {
    this.guide.clear();
    this.selected = null;
    this.halo.visible = false;
    this.clearHighlight();
    this.paintSelection();
  }

  buildButtons() {
    for (const button of this.buttons.values()) button.remove();
    this.buttons.clear();
    this.choices.clear();
    document.querySelector('#detail-choices').replaceChildren();
    const hotspots = this.configs[String(this.activeTarget + 1).padStart(2, '0')] || [];
    this.container.hidden = !this.interactionEnabled || hotspots.length === 0;
    for (const hotspot of hotspots) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'detail-hotspot ar-detail-hotspot';
      button.dataset.hotspotId = hotspot.id;
      button.dataset.labelSide = hotspot.labelSide;
      button.setAttribute('aria-label', `查看${hotspot.label}细节`);
      button.setAttribute('aria-pressed', 'false');
      button.innerHTML = `<span class="hotspot-ring" aria-hidden="true"></span><span class="hotspot-label">${hotspot.label}</span>`;
      button.addEventListener('click', () => this.select(hotspot, button));
      this.container.appendChild(button);
      this.buttons.set(hotspot.id, button);
      const choice = document.createElement('button');
      choice.type = 'button';
      choice.className = 'detail-choice';
      choice.dataset.choiceId = hotspot.id;
      choice.textContent = hotspot.label;
      choice.setAttribute('aria-pressed', 'false');
      choice.addEventListener('click', () => this.select(hotspot, choice));
      document.querySelector('#detail-choices').appendChild(choice);
      this.choices.set(hotspot.id, choice);
    }
  }

  paintSelection() {
    for (const [id, button] of this.buttons) {
      const isActive = id === this.selected?.id;
      button.classList.toggle('is-active', isActive);
      button.classList.toggle('is-dimmed', Boolean(this.selected) && !isActive);
      button.setAttribute('aria-pressed', String(isActive));
    }
    for (const [id, choice] of this.choices) choice.setAttribute('aria-pressed', String(id === this.selected?.id));
  }

  select(hotspot, button) {
    if (!this.interactionEnabled) return;
    const view = this.views.get(this.activeTarget);
    if (!view) return;
    this.selected = hotspot;
    this.guide.show(hotspot, button);
    this.paintSelection();
    this.highlight(hotspot);
    this.transitionDetail(view, hotspot);
  }

  resetView() {
    this.clearSelection();
    this.transitionOverall();
  }

  transitionOverall() {
    const view = this.views.get(this.activeTarget);
    if (!view) return;
    this.startTransition(view, view.basePosition, view.baseScale, new THREE.Quaternion());
  }

  transitionDetail(view, hotspot) {
    const scale = view.baseScale * hotspot.view.zoom;
    const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(...hotspot.view.arRotation.map(toRadians)));
    const rotatedAnchor = new THREE.Vector3(...hotspot.position).multiplyScalar(scale).applyQuaternion(quaternion);
    const position = new THREE.Vector3(...hotspot.view.focusPoint).sub(rotatedAnchor);
    this.startTransition(view, position, scale, quaternion);
  }

  startTransition(view, position, scale, quaternion) {
    const object = view.gltf.object3D;
    view.transition = {
      started:performance.now(), duration:this.reducedMotion ? 0 : 720,
      fromPosition:object.position.clone(), toPosition:position.clone(),
      fromScale:object.scale.x, toScale:scale,
      fromQuaternion:object.quaternion.clone(), toQuaternion:quaternion.clone(),
    };
  }

  clearHighlight() {
    for (const view of this.views.values()) {
      for (const record of view.materialRecords) {
        if (record.emissive && record.material.emissive) record.material.emissive.copy(record.emissive);
        record.material.emissiveIntensity = record.intensity;
      }
      view.highlightedMeshes = 0;
    }
  }

  highlight(hotspot) {
    this.clearHighlight();
    const view = this.views.get(this.activeTarget);
    if (!view) return;
    if (hotspot.highlightMode === 'halo') {
      // Single-mesh models use a surface-anchored halo instead of recoloring the whole artifact.
      view.highlightedMeshes = 1;
      return;
    }
    view.gltf.object3D.traverse((node) => {
      if (!node.isMesh || !hotspot.nodePrefixes.some((prefix) => node.name.startsWith(prefix))) return;
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
        if (!material.emissive) continue;
        material.emissive.set(GOLD);
        material.emissiveIntensity = 0.55;
      }
      view.highlightedMeshes++;
    });
  }

  tick(now) {
    const view = this.views.get(this.activeTarget);
    if (this.interactionEnabled && view?.transition) {
      const transition = view.transition;
      const progress = transition.duration === 0 ? 1 : Math.min(1, (now - transition.started) / transition.duration);
      const eased = easeInOut(Math.max(0, progress));
      const object = view.gltf.object3D;
      object.position.lerpVectors(transition.fromPosition, transition.toPosition, eased);
      object.scale.setScalar(THREE.MathUtils.lerp(transition.fromScale, transition.toScale, eased));
      object.quaternion.slerpQuaternions(transition.fromQuaternion, transition.toQuaternion, eased);
      if (progress >= 1) view.transition = null;
    }
    this.syncButtons();
    requestAnimationFrame(this.tick);
  }

  syncButtons() {
    if (!this.interactionEnabled) {
      this.container.hidden = true;
      this.halo.visible = false;
      return;
    }
    const view = this.views.get(this.activeTarget);
    const target = document.querySelector(`#target-${this.activeTarget}`);
    if (!view || !target?.object3D.visible || !this.scene.camera) {
      this.container.hidden = true;
      this.halo.visible = false;
      return;
    }
    const hotspots = this.configs[String(this.activeTarget + 1).padStart(2, '0')] || [];
    this.container.hidden = hotspots.length === 0;
    this.scene.object3D.updateMatrixWorld(true);
    const width = innerWidth, height = innerHeight;
    const mask = view.gltf.id === 'model-08';
    const facing = mask ? view.gltf.object3D.worldToLocal(this.scene.camera.getWorldPosition(new THREE.Vector3())).z : 0;
    for (const hotspot of hotspots) {
      const button = this.buttons.get(hotspot.id);
      if (!button) continue;
      const world = new THREE.Vector3(...hotspot.position);
      view.gltf.object3D.localToWorld(world);
      const projected = world.clone().project(this.scene.camera);
      const x = (projected.x * 0.5 + 0.5) * width;
      const y = (-projected.y * 0.5 + 0.5) * height;
      const onSide = !mask || this.selected?.id === hotspot.id ||
        (hotspot.position[2] < 0 ? facing < 0 : facing >= 0);
      const visible = onSide && projected.z > -1 && projected.z < 1 && x > 18 && x < width - 18 && y > 112 && y < height - 70;
      button.hidden = !visible;
      button.style.left = `${x}px`;
      button.style.top = `${y}px`;
      button.dataset.labelSide = x > width - 105 ? 'left' : mask ? (x < 105 ? 'right' : 'left') : hotspot.labelSide;
      if (this.selected?.id === hotspot.id && visible) {
        this.halo.visible = true;
        this.halo.position.copy(world);
        const cameraPosition = new THREE.Vector3();
        this.scene.camera.getWorldPosition(cameraPosition);
        const size = Math.max(0.12, cameraPosition.distanceTo(world) * 0.055);
        this.halo.scale.set(size,size,size);
      }
    }
    if (this.selected && this.buttons.get(this.selected.id)?.hidden) this.halo.visible = false;
  }

  state() {
    const view = this.views.get(this.activeTarget);
    return {
      target:String(this.activeTarget + 1).padStart(2, '0'),
      selected:this.selected?.id || null,
      panelVisible:this.guide.panelVisible,
      highlightedMeshes:view?.highlightedMeshes || 0,
      highlightMode:this.selected?.highlightMode || 'material',
      haloVisible:this.halo.visible,
      transitioning:Boolean(view?.transition),
      scale:view?.gltf.object3D.scale.x || null,
      hotspots:[...this.buttons.values()].map((button) => ({ id:button.dataset.hotspotId, x:parseFloat(button.style.left), y:parseFloat(button.style.top), visible:!button.hidden })),
    };
  }
}
