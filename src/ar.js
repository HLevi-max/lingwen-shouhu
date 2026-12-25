import { createDetailGuide } from './detail-guide.js';
import { ARDetailExperience } from './ar-hotspots.js';
import { ARAwakeningExperience } from './ar-awakening.js';

const $ = (selector) => document.querySelector(selector);
const scene = $('#ar-scene');
const detailGuide = createDetailGuide({
  onReset:() => details.resetView(),
  onShow:() => dispatchEvent(new CustomEvent('ar-detail-open')),
  onHide:() => dispatchEvent(new CustomEvent('ar-detail-close')),
});
const details = new ARDetailExperience({ scene, container:$('#ar-hotspots'), guide:detailGuide });
const awakening = new ARAwakeningExperience({ scene, details, audio:$('#awakening-audio') });
window.__arHotspotDebug = () => details.state();
window.__awakeningDebug = () => awakening.debug();
window.__awakeningSeek = (seconds) => awakening.seek(seconds);
window.__awakeningDegrade = () => awakening.activateFallback();
let products = [];
let currentProduct;
let started = false;
let recognitionMode = 'all';
let candidateIndex = -1;
let candidateToken = 0;
let stableIndex = -1;
let lostTimer;
let notFoundTimer;
let lostPending = false;
let pendingCommit = null;
// 模型载入状态：index -> 'loading' | 'failed' | 'ready'。
// 载入失败后不自动重试，交由用户点“重试模型”，避免失败—重试循环。
const modelStates = new Map();
const retryIndexes = new Set();

function errorMessage(message) {
  const error = $('#ar-error');
  error.hidden = false;
  error.textContent = message;
  $('#start-ar').disabled = false;
  $('#start-ar span').firstChild.textContent = '重试相机识别';
  $('#scan-interface').hidden = true;
  $('#ar-permission').hidden = false;
}

function scanPrompt() {
  return recognitionMode === 'locked'
    ? `本款专用：请对准 ${currentProduct.id} · ${currentProduct.name}小卡`
    : '八款通用：将任一小卡正面完整放入取景框';
}

function clearPending() {
  candidateToken++;
  candidateIndex = -1;
  pendingCommit = null;
}

/** 大体积模型按需下载：识别到该款小卡时才请求，不拖慢首屏。 */
function modelReady(index) {
  const product = products[index];
  const gltf = document.querySelector(`#model-${product?.id}`);
  return Boolean(gltf && gltf.dataset.modelReady === 'true');
}

function loadModel(index) {
  const product = products[index];
  const gltf = document.querySelector(`#model-${product?.id}`);
  if (!gltf || !product) return;
  if (modelReady(index)) return;
  // 同一次载入不重复发起；失败状态允许再次尝试（失败时 src 已被清掉）。
  if (modelStates.get(index) === 'loading') return;
  modelStates.set(index, 'loading');
  gltf.setAttribute('src', gltf.dataset.pendingSrc || product.model);
}

function scheduleNotFound() {
  clearTimeout(notFoundTimer);
  if (!started || stableIndex >= 0) return;
  notFoundTimer = setTimeout(() => {
    if (stableIndex < 0 && candidateIndex < 0) {
      $('#scan-status').textContent = recognitionMode === 'locked'
        ? `未找到 ${currentProduct.id} 卡，请核对编号或切换“八款通用”`
        : '暂未识别，请核对卡号、保持距离并避免反光';
    }
  }, 8000);
}

function resetRecognition(message = scanPrompt()) {
  clearTimeout(lostTimer);
  clearPending();
  lostPending = false;
  if (stableIndex >= 0) awakening.clearTarget(stableIndex);
  stableIndex = -1;
  details.clearTarget();
  window.__lastTargetFound = null;
  for (let i = 0; i < products.length; i++) {
    const target = $(`#target-${i}`);
    if (target) target.object3D.visible = false;
  }
  $('#ar-result').hidden = true;
  $('#scan-status').textContent = message;
  scheduleNotFound();
}

function commitResult(index, token) {
  if (token !== candidateToken || candidateIndex !== index) return;
  if (recognitionMode === 'locked' && index !== currentProduct.id - 1) return;
  const product = products[index];
  if (!product) return;
  // 懒加载款先等模型就绪，再挂接唤醒图层与热点，避免空模型进入场景。
  if (product.lazy && !modelReady(index)) {
    pendingCommit = { index, token };
    if (modelStates.get(index) === 'failed') {
      // 此前载入失败：不再自动重试，等待用户点“重试模型”，避免无限重试循环。
      $('#scan-status').textContent = `${product.name}模型载入失败，请点击屏幕上的“重试模型”`;
      return;
    }
    loadModel(index);
    $('#scan-status').textContent = `正在载入 ${product.id} · ${product.name} 三维模型…`;
    return;
  }
  currentProduct = product;
  $('#to-hall').href = './gallery.html?item='+product.id;
  $('#ar-header-product').textContent = `${product.id} · ${product.name}`;
  clearTimeout(lostTimer);
  clearTimeout(notFoundTimer);
  lostPending = false;
  candidateIndex = -1;
  stableIndex = index;
  awakening.prepareTarget(index);
  details.setActiveTarget(index);
  for (let i = 0; i < products.length; i++) {
    const target = $(`#target-${i}`);
    if (target) target.object3D.visible = i === index;
  }
  $('#scan-status').textContent = `已识别 ${product.id} · ${product.name}`;
  $('#result-kind').textContent = `稳定识别 / ${product.kind}`;
  $('#result-name').textContent = `${product.id} · ${product.name}`;
  $('#ar-result').hidden = false;
  window.__lastTargetFound = product.id;
  awakening.onTargetFound(index);
  dispatchEvent(new CustomEvent('product-target-found', { detail: product.id }));
}

function showResult(index) {
  if (recognitionMode === 'locked' && index !== currentProduct.id - 1) return;
  if (stableIndex === index && candidateIndex < 0) {
    clearTimeout(lostTimer);
    const recovered = lostPending;
    lostPending = false;
    // 同一目标短暂丢失后找回：保留用户姿态与热点高亮，只恢复界面与流程文字。
    awakening.resumeTarget(index);
    if (recovered) dispatchEvent(new CustomEvent('product-target-recovered', { detail:products[index].id }));
    return;
  }
  if (candidateIndex === index) return;
  const product = products[index];
  if (!product) return;
  clearTimeout(lostTimer);
  clearTimeout(notFoundTimer);
  candidateIndex = index;
  const token = ++candidateToken;
  $('#scan-status').textContent = `正在确认 ${product.id} · ${product.name}，请保持卡面稳定`;
  // A short dwell rejects transient mismatches before any product appears.
  setTimeout(() => commitResult(index, token), 400);
}

function hideResult(index) {
  if (candidateIndex === index) {
    clearPending();
    $('#scan-status').textContent = scanPrompt();
    scheduleNotFound();
  }
  if (stableIndex !== index) return;
  lostPending = true;
  dispatchEvent(new CustomEvent('product-target-lost', { detail:products[index].id }));
  awakening.pauseTarget(index);
  clearTimeout(lostTimer);
  lostTimer = setTimeout(() => {
    const target = $(`#target-${index}`);
    if (target) target.object3D.visible = false;
    awakening.clearTarget(index);
    lostPending = false;
    stableIndex = -1;
    details.clearTarget();
    window.__lastTargetFound = null;
    $('#ar-result').hidden = true;
    $('#scan-status').textContent = scanPrompt();
    scheduleNotFound();
  }, 900);
}

function applyRecognitionMode(mode) {
  recognitionMode = mode === 'all' ? 'all' : 'locked';
  for (const button of document.querySelectorAll('[data-recognition-mode]')) {
    button.setAttribute('aria-pressed', String(button.dataset.recognitionMode === recognitionMode));
  }
  const system = scene.systems['mindar-image-system'];
  if (system?.controller) {
    system.switchTarget(recognitionMode === 'locked' ? currentProduct.id - 1 : -1);
    // Clear a previous track when the user changes modes so it cannot linger.
    for (const state of system.controller.trackingStates) {
      state.showing = false;
      state.isTracking = false;
      state.currentModelViewTransform = null;
      state.trackCount = 0;
      state.trackMiss = 0;
    }
  }
  resetRecognition();
}

function fitModel(event, index) {
  const gltf = event.currentTarget;
  const bounds = products[index].bounds;
  const min = new THREE.Vector3().fromArray(bounds.min);
  const max = new THREE.Vector3().fromArray(bounds.max);
  const size = max.clone().sub(min);
  const center = min.clone().add(max).multiplyScalar(0.5);
  const maxDimension = Math.max(size.x, size.y, size.z);
  if (!Number.isFinite(maxDimension) || maxDimension <= 0) {
    console.error('Invalid verified model bounds', products[index].id);
    return;
  }
  const scale = 0.86 / maxDimension;
  gltf.object3D.scale.setScalar(scale);
  gltf.object3D.position.set(-center.x * scale, -min.y * scale, -center.z * scale);
  if (products[index].id === '08') gltf.object3D.traverse(node => {
    if (!node.isMesh) return;
    node.material.emissiveMap = node.material.map;
    node.material.emissive.setRGB(.78,.8,.79);
    node.material.metalness = .37;
    node.material.color.setRGB(1.13,1.15,1.12);
  });
  if (products[index].source) gltf.object3D.traverse(node => {
    if (node.isMesh && node.material?.name === 'Glass') node.material.depthWrite = false;
  });
  details.registerModel(index, gltf, scale, gltf.object3D.position);
  awakening.registerModel(index, gltf, scale, gltf.object3D.position, products[index]);
  if (stableIndex === index) awakening.onTargetFound(index);
  gltf.dataset.bounds = `${size.x},${size.y},${size.z}`;
  gltf.dataset.fitted = 'true';
  gltf.dataset.modelReady = 'true';
  modelStates.set(index, 'ready');
  const target = $(`#target-${index}`);
  if (target) target.dataset.modelReady = 'true';
  dispatchEvent(new CustomEvent('ar-model-loaded', { detail:products[index].id }));
  const wasRetry = retryIndexes.delete(index);
  // 模型就绪后补上被挂起的确认，让该款小卡继续走完整流程。
  if (pendingCommit && pendingCommit.index === index) {
    const { token: pendingToken } = pendingCommit;
    pendingCommit = null;
    commitResult(index, pendingToken);
  } else if (wasRetry && stableIndex < 0) {
    // 失败后重试成功、但没有挂起的确认：重新走一次识别确认流程。
    showResult(index);
  }
}

function retryModel(index) {
  const product = products[index];
  const model = document.querySelector(`#model-${product?.id}`);
  const target = document.querySelector(`#target-${index}`);
  if (!product || !model) return;
  modelStates.set(index, 'loading');
  retryIndexes.add(index);
  model.dataset.modelReady = 'false';
  if (target) target.dataset.modelReady = 'false';
  model.setAttribute('src', `${product.model}?retry=${Date.now()}`);
  $('#scan-status').textContent = `正在重新载入 ${product.id} · ${product.name} 三维模型…`;
}

function buildTargets() {
  const container = $('#targets');
  products.forEach((product, index) => {
    const target = document.createElement('a-entity');
    target.id = `target-${index}`;
    target.setAttribute('mindar-image-target', `targetIndex: ${index}`);
    target.object3D.visible = false;
    const upright = document.createElement('a-entity');
    upright.setAttribute('rotation', '0 0 0');
    // Centre the mask over its printed portrait, including the animation and hotspot layers.
    if (product.id === '08') upright.setAttribute('position','0 -0.34 0');
    const gltf = document.createElement('a-gltf-model');
    gltf.id = `model-${product.id}`;
    if (product.lazy) {
      // 大体积模型按需下载：识别到该款小卡时才请求，不拖慢首屏。
      gltf.dataset.pendingSrc = product.model;
    } else {
      gltf.setAttribute('src', product.model);
    }
    gltf.addEventListener('model-loaded', (event) => fitModel(event, index));
    gltf.addEventListener('model-error', () => {
      modelStates.set(index, 'failed');
      gltf.dataset.modelReady = 'false';
      const target = document.querySelector(`#target-${index}`);
      if (target) target.dataset.modelReady = 'false';
      // 清掉失败的 src，否则后续重试会被“已有 src”直接跳过，模型永远加载不上。
      if (gltf.getAttribute('src')) gltf.removeAttribute('src');
      // 回到未确认状态：重新扫描小卡即可再次进入流程，不会被 candidateIndex 挡住。
      if (candidateIndex === index) clearPending();
      else if (pendingCommit?.index === index) pendingCommit = null;
      $('#scan-status').textContent = `${product.name}模型载入失败，请点击屏幕上的“重试模型”`;
      dispatchEvent(new CustomEvent('ar-model-error', { detail:product.id }));
    });
    target.addEventListener('targetFound', () => showResult(index));
    target.addEventListener('targetLost', () => hideResult(index));
    upright.appendChild(gltf);
    target.appendChild(upright);
    container.appendChild(target);
  });
}

async function startAR() {
  if (started) return;
  started = true;
  $('#start-ar').disabled = true;
  $('#ar-error').hidden = true;
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('当前浏览器不支持相机访问，请使用手机版 Chrome 或 Safari。');
    const system = scene.systems['mindar-image-system'];
    if (!system) throw new Error('AR 组件未能初始化，请刷新后重试。');
    await system.start();
    // Some mobile browsers keep a newly attached stream paused despite the autoplay attribute.
    const video = system.video;
    if (video) {
      video.muted = true;
      const play = () => {
        if (video.paused) video.play().catch(() => {
          $('#scan-status').textContent = '轻触画面启动相机预览';
          document.addEventListener('click', () => {
            if (!video.isConnected) return;
            video.play().then(() => {
              if (stableIndex < 0) $('#scan-status').textContent = scanPrompt();
            }).catch(() => {
              system.stop();
              started = false;
              errorMessage('相机预览暂停，请重新开启识别。');
            });
          }, { once:true });
        });
      };
      if (video.readyState >= 1) play();
      else video.addEventListener('loadedmetadata', play, { once:true });
    }
    $('#ar-permission').hidden = true;
    $('#scan-interface').hidden = false;
    $('#scan-status').textContent = '正在准备相机与识别资源…';
    window.__arStarted = true;
    dispatchEvent(new CustomEvent('ar-camera-started'));
    scheduleNotFound();
  } catch (error) {
    console.error('AR start:', error);
    started = false;
    const message = error?.name === 'NotAllowedError'
      ? '相机权限未开启。请在浏览器设置中允许权限后点击重试；也可以先查看本机图鉴。'
      : `${error.message || '相机启动失败'} 请点击重试，或先查看本机图鉴。`;
    errorMessage(message);
    dispatchEvent(new CustomEvent('ar-camera-error', { detail:message }));
  }
}

async function init() {
  try {
    const [response, hotspotResponse] = await Promise.all([fetch('assets/products.json'), fetch('assets/hotspots.json')]);
    if (!response.ok) throw new Error('产品数据载入失败');
    products = await response.json();
    const hotspotData = hotspotResponse.ok ? await hotspotResponse.json() : { products:{} };
    details.configure(hotspotData.products);
    const id = new URLSearchParams(location.search).get('product') || '01';
    currentProduct = products.find((product) => product.id === id) || products[0];
    document.title = '识卡看展 · 赣博寻珍';
    document.querySelector('#to-hall').href = './gallery.html?item='+currentProduct.id;
    $('#ar-header-product').textContent = '八款通用 · 等待识别';
    $('#ar-card-preview').src = currentProduct.card;
    $('#ar-card-preview').alt = `${currentProduct.id} ${currentProduct.name} AR 小卡正面`;
    $('#ar-card-name').textContent = `${currentProduct.id} · ${currentProduct.name}`;
    buildTargets();
    // Defer the GLB until a card has been identified, including the selected card.
    for (const button of document.querySelectorAll('[data-recognition-mode]')) {
      button.addEventListener('click', () => applyRecognitionMode(button.dataset.recognitionMode));
    }
    scene.addEventListener('arReady', () => {
      applyRecognitionMode(recognitionMode);
      window.__arReady = true;
      $('#scan-status').textContent = scanPrompt();
    });
    scene.addEventListener('arError', (event) => {
      started = false;
      const message = event.detail?.message || '识别资源或相机启动失败，请在当前页面重试。';
      errorMessage(message);
      dispatchEvent(new CustomEvent('ar-camera-error', { detail:message }));
    });
    $('#start-ar').addEventListener('click', startAR);
    window.__webAR = {
      products, showResult, applyRecognitionMode, details, awakening, scene, retryModel, startAR,
      retryModelById:(productId) => retryModel(products.findIndex((product) => product.id === productId)),
      getCurrentProduct:() => currentProduct,
      getStableIndex:() => stableIndex,
      getStarted:() => started,
    };
    dispatchEvent(new CustomEvent('ar-products-ready'));
  } catch (error) {
    console.error(error);
    errorMessage('页面资源未能载入，请检查网络后点击重试。');
  }
}

init();
