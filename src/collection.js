import { EXHIBITS } from './exhibit.js';

const STORAGE_KEY = 'ganbo-collection-v2';
const VALID_IDS = ['01','02','03','04','05','06','07','08'];
export const COLLECTION_TOTAL = VALID_IDS.length;
const TOTAL = COLLECTION_TOTAL;
const EXHIBIT_IDS = new Set(EXHIBITS.map((item) => item.productId));

export function createCollection({ products, onChange, onComplete, onFirstLight, petFor }) {
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}') || {}; } catch { stored = {}; }
  const collected = new Set(Array.isArray(stored.collected) ? stored.collected.filter((id) => VALID_IDS.includes(id)) : []);
  let certified = Boolean(stored.certified) && collected.size === TOTAL;
  // Keep the previous seven-card keepsake accessible without counting the new exhibit.
  const legacyId = stored.legacyId || (stored.certified && collected.size === 7 && !collected.has('08') ? stored.certificateId : null);
  let certificateId = certified ? stored.certificateId : null;

  function save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ collected:[...collected].sort(), certified, certificateId, legacyId })); } catch { /* Private storage may be unavailable; the session still works. */ }
  }

  /** 图鉴主位：展品本体（渲染图 + 已核实信息），结构只渲染一次，点亮状态随识别更新。 */
  function renderHero(exhibit) {
    const hero = document.querySelector(`#${exhibit.heroId}`);
    if (!hero || hero.dataset.rendered === 'true') return;
    const image = document.createElement('img');
    image.src = exhibit.modelImage;
    image.alt = exhibit.modelImageAlt;
    const body = document.createElement('div');
    body.className = 'collection-hero-body';
    const title = document.createElement('h3');
    title.textContent = exhibit.name;
    const meta = document.createElement('p');
    meta.className = 'collection-hero-meta';
    meta.textContent = exhibit.meta;
    const summary = document.createElement('p');
    summary.textContent = exhibit.summary;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.openExhibit = exhibit.productId;
    button.textContent = '查看 2D 展品介绍';
    const status = document.createElement('em');
    status.className = 'collection-hero-status';
    body.append(title, meta, summary, button);
    hero.append(image, status, body);
    hero.classList.toggle('is-portrait', Boolean(exhibit.portrait));
    hero.dataset.rendered = 'true';
  }

  function syncHero(exhibit) {
    const hero = document.querySelector(`#${exhibit.heroId}`);
    if (!hero) return;
    const lit = collected.has(exhibit.productId);
    hero.classList.toggle('is-collected', lit);
    const status = hero.querySelector('.collection-hero-status');
    if (status) status.textContent = lit ? '已点亮' : `待扫描 ${exhibit.productId}`;
  }

  function render() {
    for (const exhibit of EXHIBITS) { renderHero(exhibit); syncHero(exhibit); }
    const grid = document.querySelector('#collection-grid');
    grid.replaceChildren();
    // 01、07 和 08 款是展品本体，已作为主位呈现；这里只列其他相关文创。
    for (const product of products.filter((item) => !EXHIBIT_IDS.has(item.id))) {
      const unlocked = collected.has(product.id);
      const card = document.createElement('article');
      card.className = `collection-card${unlocked ? ' is-collected' : ''}`;
      card.dataset.productId = product.id;
      card.innerHTML = `<img src="${product.render}" alt="${unlocked ? product.name : '未点亮文创轮廓'}"><em>${unlocked ? '已点亮' : `待扫描 ${product.id}`}</em><strong>${product.id} · ${product.name}</strong><small>${product.kind}</small>`;
      const spirit = petFor?.(product.id);
      if (spirit) {
        const button = document.createElement('button');
        button.dataset.spOpen = spirit.id;
        button.className = 'sp-card-link';
        button.innerHTML = spirit.owned ? '<span>精灵已唤醒</span>查看精灵' : '查看精灵';
        card.append(button);
      }
      grid.appendChild(card);
    }
    // 三列网格的末行留空会露出分隔线底色，用无内容的占位格补齐。
    const accessories = products.length - EXHIBITS.length;
    for (let index = accessories % 3; index > 0 && index < 3; index++) {
      const filler = document.createElement('div');
      filler.className = 'collection-card is-filler';
      filler.setAttribute('aria-hidden', 'true');
      grid.appendChild(filler);
    }
    const text = `已点亮 ${collected.size}／${TOTAL}`;
    document.querySelector('#collection-progress').textContent = text;
    document.querySelector('#collection-count').textContent = `${collected.size}／${TOTAL}`;
    document.querySelector('#collection-hint').textContent = collected.size === TOTAL
      ? '三件展品与五款文创已集齐，可在本面板查看本机证书。关闭图鉴后仍可继续探索、转译和拍摄纪念卡。'
      : `还需扫描 ${TOTAL-collected.size} 款；识别成功后会自动点亮，不需要重新打开本面板。`;
    // 证书编号与入口必须在刷新后依然可用：记录存在本机，编号不该因为刷新而丢失。
    const certificate = document.querySelector('#certificate-id');
    if (certificate) certificate.textContent = certified ? `本机证书编号 · ${certificateId}` : '本机证书编号';
    const entry = document.querySelector('#collection-certificate');
    if (entry) entry.hidden = !certified;
    if (legacyId) {
      const legacy = document.querySelector('#previous-collection');
      legacy.hidden = false;
      legacy.textContent = '已保留七件共鸣纪念编号 · ' + legacyId;
    }
    onChange?.(collected.size);
  }

  function mark(id) {
    if (!VALID_IDS.includes(id)) return false;
    const isNew = !collected.has(id);
    collected.add(id);
    if (collected.size === TOTAL && !certified) {
      certified = true;
      const now = new Date();
      certificateId = `TB${TOTAL}-${now.getFullYear()}${String(now.getMonth()+1).padStart(2,'0')}${String(now.getDate()).padStart(2,'0')}-${Math.random().toString(36).slice(2,7).toUpperCase()}`;
    }
    if (isNew) {
      save();
      onFirstLight?.(id);
    }
    render();
    if (isNew && collected.size === TOTAL && certified) {
      // 证书编号已由 render() 写入，这里只负责触发共鸣与证书面板。
      onComplete?.();
    }
    return isNew;
  }

  render();
  return {
    mark, render, has:(id) => collected.has(id),
    get size() { return collected.size; },
    isCertified:() => certified,
    getCertificateId:() => certificateId,
    debug:() => ({ collected:[...collected].sort(), certified, certificateId, storageKey:STORAGE_KEY }),
  };
}

export function createResonance({ products, getIndex, onFinished }) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const skipButton = document.querySelector('#resonance-skip');
  let group = null;
  let frame = null;
  let animating = false;
  let started = 0;
  let sprites = [];

  function stop() {
    if (frame) cancelAnimationFrame(frame);
    frame = null;
    animating = false;
    skipButton.hidden = true;
    if (group) {
      group.parent?.remove(group);
      group.traverse((node) => {
        node.geometry?.dispose();
        if (node.material) {
          node.material.map?.dispose();
          node.material.dispose();
        }
      });
    }
    group = null;
    sprites = [];
  }

  function finish() {
    if (!animating) return;
    animating = false;
    if (frame) cancelAnimationFrame(frame);
    frame = null;
    skipButton.hidden = true;
    onFinished?.();
  }

  function start() {
    stop();
    const index = getIndex();
    const target = document.querySelector(`#target-${index}`);
    if (index < 0 || !target) { onFinished?.(); return; }
    group = new THREE.Group();
    group.name = 'Product_resonance';
    target.object3D.add(group);
    sprites = products.map((product, index) => {
      const texture = new THREE.TextureLoader().load(product.render);
      texture.colorSpace = THREE.SRGBColorSpace;
      const material = new THREE.SpriteMaterial({ map:texture, transparent:true, opacity:0, depthTest:false, depthWrite:false });
      const sprite = new THREE.Sprite(material);
      const angle = index / products.length * Math.PI * 2;
      sprite.position.set(Math.cos(angle)*.38, .46+Math.sin(angle)*.24, .16);
      sprite.scale.set(.17,.17,1);
      sprite.renderOrder = 30;
      group.add(sprite);
      return sprite;
    });
    const ringMaterial = new THREE.MeshBasicMaterial({ color:0xaf915f, transparent:true, opacity:0, depthWrite:false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(.46,.468,72), ringMaterial);
    ring.position.set(0,.44,.12);
    group.add(ring);
    group.userData.ring = ring;
    animating = true;
    started = performance.now();
    skipButton.hidden = false;
    const duration = reducedMotion ? 500 : 3200;
    const animate = (now) => {
      if (!animating || !group) return;
      const elapsed = now-started;
      const progress = Math.min(1,elapsed/duration);
      sprites.forEach((sprite,index) => { sprite.material.opacity = Math.max(0,Math.min(1,(elapsed-index*110)/420))*.88; });
      ring.material.opacity = Math.sin(progress*Math.PI)*.75;
      ring.scale.setScalar(.85+progress*.35);
      if (!reducedMotion) group.rotation.z = progress*Math.PI*.32;
      if (progress >= 1) { finish(); return; }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
  }

  skipButton.addEventListener('click', finish);
  return { start, stop, get animating() { return animating; }, debug:() => ({ animating, visible:Boolean(group?.parent), spriteCount:sprites.length, rotation:group?.rotation.z || 0 }) };
}
