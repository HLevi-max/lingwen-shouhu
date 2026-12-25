import './ar.js';
import { createGame } from './spirit-game.js';
import { bySource } from './spirit-data.js';
import { createSpiritUI } from './spirit-ui.js';
import { createNarration } from './narration.js';
import { createPanelManager } from './panel-manager.js';
import { createTranslationExperience } from './translation.js';
import { createCollection, createResonance, COLLECTION_TOTAL } from './collection.js';
import { createPhotoExperience } from './photo.js';
import { createGestureExperience } from './ar-gestures.js';
import { createExhibitIntro, getExhibit, isExhibit } from './exhibit.js';

const $ = (selector) => document.querySelector(selector);
let api = null;
let collection = null;
let translation = null;
let resonance = null;
let photo = null;
let gestures = null;
let exhibit = null;
const game = createGame();
let spirit = null;
let trackedId = null;
let completionPending = false;
let toastTimer = null;
let errorRetry = null;
let failedModelId = null;
let soundEnabled = true;

function toast(message) {
  clearTimeout(toastTimer);
  const element = $('#immersive-toast');
  element.textContent = message;
  element.hidden = false;
  toastTimer = setTimeout(() => { element.hidden = true; }, 2600);
}

function showError(message, retry = null) {
  errorRetry = retry;
  $('#error-message').textContent = message;
  $('#error-retry').hidden = !retry;
  $('#immersive-error').hidden = false;
}

const LOST_FLOW = '保持小卡在画面中';
let lastFlow = '扫描识别';
function setFlow(text) {
  const value = text || '自由探索';
  if (value !== LOST_FLOW) lastFlow = value;
  $('#flow-status').textContent = value;
}

const panels = createPanelManager({
  onDetailClose:() => {
    const details = api?.details;
    if (!details) return;
    // 关闭细节面板回到整体视角；已由“返回整体视角”复位过则只清选择，不重启动画。
    if (details.selected) details.resetView();
    else details.clearSelection();
  },
  onFlowChange:setFlow,
  onClose:(id) => {
    spirit?.closed(id);
    if (id === 'translation-panel') translation?.end();
    if (id === 'certificate-panel') resonance?.stop();
  },
});

function requireScene() {
  if (!api) { toast('AR 资源正在准备，请稍候。'); return false; }
  if (api.getStableIndex() < 0) {
    toast('请先将任一小卡正面放入相机画面。');
    return false;
  }
  return true;
}

function openFeature(id, flow) {
  if (!api) { toast('AR 资源正在准备，请稍候。'); return; }
  if (api.awakening.state === 'playing') { toast('请先完成或跳过文物唤醒。'); return; }
  if (id === 'translation-panel') {
    // 转译会快照当前姿态，先让进行中的复位补间落定，避免快照落在过渡中间。
    gestures?.settle();
    if (!translation.begin()) return;
  }
  if (id === 'photo-panel' && !requireScene()) return;
  if (id === 'collection-panel') collection.render();
  panels.open(id, { flow });
}

/** 2D 展品介绍入口只在识别到展品本体（01 / 07 / 08）、唤醒已结束且小卡仍在画面中时出现。 */
function syncExhibitButton() {
  const visible = Boolean(api) && isExhibit(trackedId) && api.awakening.state === 'idle';
  $('#exhibit-intro').hidden = !visible;
}

function openExhibit(productId) {
  if (!api) { toast('AR 资源正在准备，请稍候。'); return; }
  exhibit.render(productId || trackedId);
  panels.open('exhibit-panel', { flow:'2D 展品介绍' });
}

function tryCompletion() {
  if (!completionPending || !api || resonance.animating) return;
  if (api.awakening.state === 'playing' || !$('#awakening-ui').hidden) return;
  completionPending = false;
  setFlow('八件共鸣');
  resonance.start();
}

for (const button of document.querySelectorAll('[data-open-panel]')) {
  button.addEventListener('click', () => openFeature(button.dataset.openPanel,button.dataset.flow));
}
$('#collection-progress').addEventListener('click', () => openFeature('collection-panel','点亮图鉴'));
// 集齐后的回访用户：图鉴里可以直接打开本机证书，不必再等一次共鸣。
$('#collection-certificate').addEventListener('click', () => {
  if (!collection?.isCertified()) { toast('尚未集齐全部款式，完成共鸣后才会生成证书。'); return; }
  panels.open('certificate-panel', { flow:'收集完成' });
});
$('#permission-collection').addEventListener('click', () => openFeature('collection-panel','点亮图鉴'));
$('#resume-explore').addEventListener('click', () => { panels.closeTop(); setFlow('点击热点探索'); });
$('#exhibit-intro').addEventListener('click', () => openExhibit());
document.addEventListener('click', (event) => {
  const trigger = event.target.closest('[data-open-exhibit]');
  if (trigger) openExhibit(trigger.dataset.openExhibit);
});
for (const selector of ['#awakening-replay', '#awakening-replay-final']) $(selector).addEventListener('click', syncExhibitButton);
$('#open-narration').addEventListener('click', () => panels.open('narration-panel',{ flow:'语音与字幕' }));
$('#result-link').addEventListener('click', () => {
  if (api?.awakening.state === 'ready') api.awakening.explore();
  setFlow('自由探索');
});
$('#retake-photo').addEventListener('click', () => {
  panels.closeTop();
  $('#photo-status').textContent = '已返回当前 AR 场景，可重新调整构图并拍摄。';
});
$('#certificate-photo').addEventListener('click', () => {
  panels.closeTop();
  setTimeout(() => openFeature('photo-panel','AR 合影'),160);
});

$('#global-sound').addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  $('#global-sound').setAttribute('aria-pressed',String(soundEnabled));
  $('#global-sound').textContent = soundEnabled ? '声音 开' : '声音 关';
  $('#narration-audio').muted = !soundEnabled;
  $('#awakening-audio').muted = !soundEnabled;
  toast(soundEnabled ? '声音已开启；播放仍由你主动控制。' : '已静音，语音进度和字幕会继续保留。');
});

$('#error-retry').addEventListener('click', () => {
  $('#immersive-error').hidden = true;
  const retry = errorRetry;
  errorRetry = null;
  retry?.();
});
$('#error-dismiss').addEventListener('click', () => { $('#immersive-error').hidden = true; errorRetry = null; });
// 模型失败后的常驻重试入口：关闭错误面板也不会丢失恢复路径。
$('#retry-model').addEventListener('click', () => {
  if (!failedModelId) return;
  $('#immersive-error').hidden = true;
  api?.retryModelById(failedModelId);
});

addEventListener('ar-detail-open', () => panels.open('detail-panel',{ existing:true, flow:'细节探索' }));
addEventListener('ar-detail-close', () => panels.closeExisting('detail-panel'));
addEventListener('ar-camera-started', () => { trackedId = null; syncExhibitButton(); setFlow('扫描识别'); });
addEventListener('ar-camera-error', (event) => showError(event.detail,() => api?.startAR()));
addEventListener('ar-model-error', (event) => {
  failedModelId = event.detail;
  showError(`${event.detail} 款模型载入失败。相机与当前页面会保留，可直接重试模型。`,() => api?.retryModelById(failedModelId));
  const retry = $('#retry-model');
  retry.hidden = false;
  retry.textContent = `重试加载 ${event.detail} 模型`;
});
addEventListener('ar-model-loaded', (event) => {
  $('#immersive-error').hidden = true;
  if (failedModelId === event.detail) {
    failedModelId = null;
    $('#retry-model').hidden = true;
  }
  // 转译面板在等当前目标的模型时，模型就绪后自动接上转译。
  if (translation && panels.isOpen('translation-panel') && !translation.active && event.detail === api?.getCurrentProduct()?.id) {
    gestures?.settle();
    translation.begin({ quiet:true });
  }
});
addEventListener('ar-awakening-explore', () => { setFlow('自由探索'); syncExhibitButton(); tryCompletion(); });
addEventListener('product-target-lost', () => { trackedId = null; syncExhibitButton(); setFlow(LOST_FLOW); });
addEventListener('product-target-recovered', (event) => { trackedId = event.detail; syncExhibitButton(); setFlow(lastFlow); });
addEventListener('product-target-found', (event) => {
  const id = event.detail;
  trackedId = id;
  const link = $('#gameTransfer');
  link.hidden = !/^0[2-6]$/.test(id);
  link.onclick = () => {
    try { sessionStorage.setItem('yaji-found',JSON.stringify({id, time:Date.now()})) } catch {}
  };
  const isNew = collection?.mark(id);
  const exhibit = getExhibit(id);
  if (isNew && !bySource(id)) toast(exhibit ? `已点亮 ${exhibit.name} · ${collection.size}/${COLLECTION_TOTAL}` : `已点亮 ${id} 款文创 · ${collection.size}/${COLLECTION_TOTAL}`);
  if (translation?.active) {
    // 转译要跟到新目标上；新模型尚未载入时先停住，载入完成后自动接上。
    gestures?.settle();
    translation.end();
    if (!translation.begin({ quiet:true })) toast('新目标的模型尚未载入完成，载入后会自动继续转译。');
  }
  setFlow(api?.awakening.state === 'playing' ? '文物唤醒' : '自由探索');
  syncExhibitButton();
  tryCompletion();
});

function setup() {
  if (api || !window.__webAR) return;
  api = window.__webAR;
  window.__immersiveScene = api.scene;
  collection = createCollection({
    products:api.products,
    petFor:(id) => {
      const p=bySource(id);
      return p && {id:p.petId,owned:game.owns(p.petId)};
    },
    onFirstLight:(id) => {
      const unlocked=game.unlock(id);
      if (unlocked) {
        spirit?.refresh();
        toast('灵纹精灵已苏醒 · '+bySource(id).name+(unlocked.added.length?' · 五器同辉':''));
      }
    },
    onComplete:() => { completionPending = true; tryCompletion(); },
  });
  translation = createTranslationExperience({
    awakening:api.awakening,
    details:api.details,
    getIndex:() => api.getStableIndex(),
    onError:toast,
  });
  game.sync(collection.has);
  collection.render();
  resonance = createResonance({
    products:api.products,
    getIndex:() => api.getStableIndex(),
    onFinished:() => panels.open('certificate-panel',{ flow:'收集完成' }),
  });
  photo = createPhotoExperience({
    getProduct:() => api.getCurrentProduct(),
    getCollectionSize:() => collection.size,
    openPreview:() => panels.open('photo-preview-panel',{ flow:'合影预览' }),
    onError:showError,
  });
  exhibit = createExhibitIntro({ getHotspots:(productId) => api.details.configs[productId] || [] });
  gestures = createGestureExperience({
    details:api.details,
    getIndex:() => api.getStableIndex(),
    // 面板、唤醒、转译和共鸣进行时都不响应手势，避免与既有状态流互相覆盖。
    canInteract:() => api.details.interactionEnabled
      && api.awakening.state !== 'playing'
      && !document.body.classList.contains('is-awakening')
      && !translation.active
      && !resonance.animating
      && panels.depth === 0,
  });
  spirit = createSpiritUI({game,panels,collection,api,toast,tracked:()=>trackedId,translating:()=>translation.active});
  window.__immersiveDebug = () => ({
    sceneConnected:api.scene.isConnected,
    sceneSame:window.__immersiveScene === api.scene,
    cameraStarted:api.getStarted(),
    currentProduct:api.getCurrentProduct()?.id || null,
    stableIndex:api.getStableIndex(),
    panels:panels.debug(),
    collection:collection.debug(),
    translation:translation.debug(),
    photo:photo.debug(),
    gestures:gestures.debug(),
    resonance:resonance.debug(),
    exhibit:exhibit.debug(),
    exhibitButtonVisible:!$('#exhibit-intro').hidden,
    narration:window.__narrationDebug?.() || null,
    visiblePanels:[...document.querySelectorAll('.immersive-panel:not([hidden])')].map((element) => element.id),
    url:document.URL,
    modelCount:document.querySelectorAll('a-gltf-model').length,
  });
  window.__immersiveReady = true;
  dispatchEvent(new CustomEvent('immersive-ready'));
}

addEventListener('ar-products-ready',setup);
setup();
void createNarration();
