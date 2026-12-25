const STAGES = [
  { title:'完整器形', description:'先看清展品的外轮廓，再从整体移向细节。', product:1, wire:0, flat:0 },
  { title:'轮廓提取', description:'淡去色彩，观察转角与弧线怎样勾勒出器形。', product:.18, wire:.82, flat:0 },
  { title:'灵感来源', description:'对照馆藏图像，找一找青铜虎的卷尾或瓷谷仓的飞檐。', product:.03, wire:.10, flat:1 },
  { title:'立体细节', description:'让光泽和颜色重新附着在表面，换个角度看看纹饰与造型。', product:1, wire:0, flat:0 },
];
const mix = (a,b,t) => a + (b-a)*t;
const smooth = (value) => value*value*(3-2*value);

export function createTranslationExperience({ awakening, details, getIndex, onError }) {
  const range = document.querySelector('#translation-range');
  const stepButtons = [...document.querySelectorAll('[data-translation-step]')];
  let active = null;

  /** 面板打开但转译未激活时（例如正在等新模型）禁用控件，避免留下看似可用实则无效的滑杆。 */
  function setControlsEnabled(enabled) {
    range.disabled = !enabled;
    for (const button of stepButtons) button.disabled = !enabled;
  }
  setControlsEnabled(false);

  function effectMaterials(view) {
    return [
      view.ring.material, view.outerRing.material, ...view.motifs.map((item) => item.material),
      view.particles.material, view.fragments[0].material, view.wingMaterial,
      view.tailMaterial, view.runnerMaterial,
    ];
  }

  /**
   * quiet 用于“面板已经开着、只是要跟到新目标”的场景：不在这里报错，由调用方决定提示，
   * 模型就绪后由 ar-model-loaded 重新接上。
   */
  function begin({ quiet = false } = {}) {
    if (active) return true;
    const index = getIndex();
    const view = awakening.views.get(index);
    if (index < 0 || !view) {
      if (!quiet) onError(index < 0 ? '请先识别一款小卡，再进入设计转译。' : '当前小卡的模型尚未载入完成，请稍候再试。');
      return false;
    }
    const object = view.gltf.object3D;
    active = {
      index, view, progress:0,
      position:object.position.clone(), scale:object.scale.clone(), quaternion:object.quaternion.clone(),
      groupVisible:view.group.visible, productOpacity:view.productOpacity,
      wireOpacity:view.wireMaterial.opacity, wireScale:view.wireframe.scale.clone(), wireQuaternion:view.wireframe.quaternion.clone(),
      flatOpacity:view.flat.material.opacity,
      effects:effectMaterials(view).map((material) => ({ material, opacity:material.opacity })),
    };
    details.setInteractionEnabled(false, { preserveSelection:true });
    view.group.visible = true;
    for (const { material } of active.effects) material.opacity = 0;
    setControlsEnabled(true);
    render(0);
    return true;
  }

  function render(value) {
    if (!active) return;
    const progress = Math.max(0, Math.min(3, Number(value) || 0));
    active.progress = progress;
    const lower = Math.min(2, Math.floor(progress));
    const upper = lower + 1;
    const fraction = smooth(progress - lower);
    const a = STAGES[lower], b = STAGES[upper];
    const { view } = active;
    awakening.setProductOpacity(view, mix(a.product,b.product,fraction));
    view.wireMaterial.opacity = mix(a.wire,b.wire,fraction);
    if (view.product.id === '08') {
      view.wireframe.quaternion.copy(active.quaternion);
      view.wireMaterial.opacity *= 1 - mix(a.flat,b.flat,fraction);
    }
    view.flat.material.opacity = mix(a.flat,b.flat,fraction);
    view.group.visible = true;
    const nearest = Math.round(progress);
    range.value = String(progress);
    const mask = view.product.id === '08';
    stepButtons[2].textContent = mask ? '双面对照' : STAGES[2].title;
    document.querySelector('#translation-stage-title').textContent = stepButtons[nearest].textContent;
    document.querySelector('#translation-description').textContent = mask && nearest === 2
      ? '同一件头像的两面并排展开。看看角上的回纹、眼孔和方齿。'
      : STAGES[nearest].description;
    document.querySelector('#translation-value').textContent = `${Math.round(progress/3*100)}%`;
    for (const button of stepButtons) {
      button.setAttribute('aria-pressed', String(Number(button.dataset.translationStep) === nearest));
    }
  }

  function end() {
    if (!active) return;
    const { view } = active;
    view.gltf.object3D.position.copy(active.position);
    view.gltf.object3D.scale.copy(active.scale);
    view.gltf.object3D.quaternion.copy(active.quaternion);
    view.wireframe.scale.copy(active.wireScale);
    view.wireframe.quaternion.copy(active.wireQuaternion);
    awakening.setProductOpacity(view, active.productOpacity);
    view.group.visible = active.groupVisible;
    view.wireMaterial.opacity = active.wireOpacity;
    view.flat.material.opacity = active.flatOpacity;
    for (const { material, opacity } of active.effects) material.opacity = opacity;
    active = null;
    setControlsEnabled(false);
    details.setInteractionEnabled(true);
    details.paintSelection();
  }

  range.addEventListener('input', () => render(range.value));
  for (const button of stepButtons) {
    button.addEventListener('click', () => render(button.dataset.translationStep));
  }

  return {
    begin, end, render,
    get active() { return Boolean(active); },
    debug:() => ({
      active:Boolean(active), progress:active?.progress ?? null,
      controlsEnabled:!range.disabled,
      productOpacity:active?.view.productOpacity ?? null,
      wireOpacity:active?.view.wireMaterial.opacity ?? null,
      flatOpacity:active?.view.flat.material.opacity ?? null,
      modelPosition:active?.view.gltf.object3D.position.toArray() ?? null,
    }),
  };
}
