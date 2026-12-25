import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './static-server.mjs';

const rootArgument = process.argv.find((argument) => argument.startsWith('--root='));
const root = rootArgument
  ? fileURLToPath(new URL(`../${rootArgument.slice(7).replace(/^\/+|\/+$/g,'')}/`, import.meta.url))
  : fileURLToPath(new URL('../', import.meta.url));
const artifacts = fileURLToPath(new URL('../artifacts/', import.meta.url));
mkdirSync(artifacts,{ recursive:true });
const baseArgument = process.argv.find((argument) => argument.startsWith('--base='));
const { server, origin } = baseArgument
  ? { server:{ close(){} }, origin:baseArgument.slice(7).replace(/\/$/,'') }
  : await startStaticServer(root);
const report = { base:origin, checks:{}, errors:[], navigation:[], popups:[], performance:{} };
let browser;
const check = (condition,message) => { if (!condition) throw new Error(message); };
const debug = (page) => page.evaluate(() => window.__immersiveDebug());

function watch(page,label) {
  page.on('pageerror',(error) => report.errors.push(`${label}: ${error.message}`));
  page.on('response',(response) => { if (response.status() >= 400) report.errors.push(`${label}: HTTP ${response.status()} ${response.url()}`); });
  page.on('console',(message) => { if (message.type() === 'error') report.errors.push(`${label}: ${message.text()}`); });
  page.on('popup',(page) => report.popups.push(page.url()));
  page.on('request',(request) => {
    if (request.isNavigationRequest() && request.resourceType() === 'document') report.navigation.push(request.url());
  });
}

async function fakeCamera(context,id) {
  await context.addInitScript((targetId) => {
    window.__cameraCalls = 0;
    const canvas = document.createElement('canvas'); canvas.width = 720; canvas.height = 1080;
    const drawing = canvas.getContext('2d'); const image = new Image(); image.src = `assets/cards/${targetId}.webp`;
    const draw = () => {
      drawing.fillStyle = '#d5d0c4'; drawing.fillRect(0,0,720,1080);
      if (image.complete && image.naturalWidth) {
        const width = 510, height = Math.round(width*image.naturalHeight/image.naturalWidth);
        drawing.drawImage(image,105,(1080-height)/2,width,height);
      }
    };
    image.onload = draw; setInterval(draw,100);
    navigator.mediaDevices.getUserMedia = async () => { window.__cameraCalls++; draw(); return canvas.captureStream(15); };
  },id);
}

async function tapHotspot(page,id) {
  const selector = `[data-hotspot-id="${id}"]`;
  await page.waitForFunction((target) => {
    const element = document.querySelector(target);
    if (!element || element.hidden) return false;
    const rect = element.getBoundingClientRect();
    return rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
  },selector,{ timeout:20000 });
  const point = await page.locator(selector).evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { x:rect.left+rect.width/2,y:rect.top+rect.height/2 };
  });
  await page.touchscreen.tap(point.x,point.y);
}

async function openPanel(page,id) {
  await page.click(`[data-open-panel="${id}"]`);
  await page.waitForFunction((panelId) => document.querySelector(`#${panelId}`)?.classList.contains('is-visible'),id);
}

async function closeTop(page) {
  await page.waitForFunction(() => (window.__immersiveDebug().panels.stack.length) > 0);
  await page.evaluate(() => history.back());
  await page.waitForTimeout(220);
}

const touchStep = (type, points) => ({ type, touchPoints:points.map(([x, y], index) => ({ x, y, id:index + 1, radiusX:8, radiusY:8, force:1 })) });

/** 通过 CDP 发送真实触摸输入，而不是在页面里伪造指针事件。 */
async function touchSequence(page, steps) {
  const client = await page.context().newCDPSession(page);
  try { for (const step of steps) await client.send('Input.dispatchTouchEvent', step); }
  finally { await client.detach(); }
  await page.waitForTimeout(180);
}

async function dragScene(page, from, to) {
  const steps = [touchStep('touchStart', [from])];
  for (let index = 1; index <= 10; index++) {
    steps.push(touchStep('touchMove', [[from[0] + (to[0] - from[0]) * index / 10, from[1] + (to[1] - from[1]) * index / 10]]));
  }
  steps.push(touchStep('touchEnd', []));
  await touchSequence(page, steps);
}

async function pinchScene(page, first, second, firstTo, secondTo) {
  const steps = [touchStep('touchStart', [first, second])];
  for (let index = 1; index <= 10; index++) {
    steps.push(touchStep('touchMove', [
      [first[0] + (firstTo[0] - first[0]) * index / 10, first[1] + (firstTo[1] - first[1]) * index / 10],
      [second[0] + (secondTo[0] - second[0]) * index / 10, second[1] + (secondTo[1] - second[1]) * index / 10],
    ]));
  }
  steps.push(touchStep('touchEnd', []));
  await touchSequence(page, steps);
}

/** 找一块不被热点、导航和提示遮挡的场景区域，保证触摸落在手势层上。 */
async function freeSpot(page, width, height) {
  const spot = await page.evaluate(([spanWidth, spanHeight]) => {
    const blocked = [...document.querySelectorAll('.ar-detail-hotspot, .gesture-hud, .immersive-header, .immersive-bottom-nav, #awakening-replay, #overall-view, #exhibit-intro, #resonance-skip, #scan-status')]
      .filter((element) => !element.hidden && element.getClientRects().length)
      .map((element) => element.getBoundingClientRect());
    const margin = 28;
    for (let y = 190; y <= innerHeight - 230; y += 16) {
      for (let x = 44; x + spanWidth <= innerWidth - 44; x += 16) {
        const left = x - margin, right = x + spanWidth + margin, top = y - margin, bottom = y + spanHeight + margin;
        if (blocked.every((rect) => right < rect.left || left > rect.right || bottom < rect.top || top > rect.bottom)) return [x, y];
      }
    }
    return null;
  }, [width, height]);
  check(spot, '找不到可用的手势测试区域');
  return spot;
}

async function auditLayout(page, label) {
  const result = await page.evaluate(() => {
    const controls = [...document.querySelectorAll('button')].filter((element) => {
      const style = getComputedStyle(element);
      return element.getClientRects().length && style.display !== 'none' && style.visibility !== 'hidden' && !element.closest('[inert]');
    });
    return {
      viewport:[innerWidth,innerHeight],
      scrollX,
      visualOffsetLeft:visualViewport?.offsetLeft || 0,
      bodyRect:[document.body.getBoundingClientRect().left,document.body.getBoundingClientRect().right],
      overflow:document.documentElement.scrollWidth > innerWidth,
      smallControls:controls.map((element) => {
        const rect = element.getBoundingClientRect();
        return { id:element.id || element.dataset.hotspotId || element.textContent.trim().slice(0,20),width:Math.round(rect.width),height:Math.round(rect.height) };
      }).filter((item) => item.width < 44 || item.height < 44),
    };
  });
  check(!result.overflow,`${label} 出现横向溢出`);
  check(result.scrollX === 0 && result.bodyRect[0] === 0,`${label} 页面发生水平偏移：${JSON.stringify(result)}`);
  check(result.smallControls.length === 0,`${label} 存在小于 44px 的按钮：${JSON.stringify(result.smallControls)}`);
  report.checks[`layout_${label}`] = result;
}

try {
  browser = await chromium.launch({ headless:true,args:['--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport:{ width:390,height:844 },deviceScaleFactor:1,isMobile:true,hasTouch:true,acceptDownloads:true });
  await fakeCamera(context,'01');
  const page = await context.newPage(); watch(page,'immersive-mobile');
  await page.goto(`${origin}/?product=01`);
  await page.waitForFunction(() => window.__immersiveReady && window.__narrationDebug);
  report.navigation.length = 0;
  const initialURL = page.url();
  const initial = await debug(page);
  check(initial.sceneConnected && initial.modelCount === 8,'初始 AR 场景或八模型结构不完整');
  check(initial.narration.state === 'idle' && initial.narration.audioPaused,'进入页面时语音自动播放');
  check(initial.collection.collected.length === 0,'新会话图鉴不是空状态');
  await page.screenshot({ path:`${artifacts}/immersive-permission-mobile.png` });
  await auditLayout(page,'permission-mobile');
  report.checks.initial = initial;

  await page.click('#permission-collection');
  await page.waitForFunction(() => document.querySelector('#collection-panel')?.classList.contains('is-visible'));
  check((await debug(page)).panels.stack.join(',') === 'collection-panel','权限页图鉴未在当前页打开');
  const heroBeforeScan = await page.evaluate(() => ({
    status: document.querySelector('#collection-hero .collection-hero-status').textContent,
    lit: document.querySelector('#collection-hero').classList.contains('is-collected'),
    ids: [...document.querySelectorAll('#collection-grid .collection-card[data-product-id]')].map((element) => element.dataset.productId).join(','),
  }));
  check(heroBeforeScan.status === '待扫描 01' && !heroBeforeScan.lit && heroBeforeScan.ids === '02,03,04,05,06', '识别前图鉴主位或文创列表不正确：' + JSON.stringify(heroBeforeScan));
  await closeTop(page);
  check((await debug(page)).panels.stack.length === 0,'关闭图鉴后面板栈未清空');

  await page.click('#start-ar');
  await page.waitForFunction(() => window.__lastTargetFound === '01',undefined,{ timeout:30000 });
  await page.waitForFunction(() => document.querySelector('#target-0')?.dataset.modelReady === 'true',undefined,{ timeout:60000 });
  await page.waitForFunction(() => window.__awakeningDebug().state === 'playing');
  await page.evaluate(() => {
    window.__acceptanceScene = window.__immersiveScene;
    window.__acceptanceCamera = window.__immersiveScene.camera;
    window.__acceptanceModel = document.querySelector('#model-01').object3D;
  });
  await page.click('#awakening-skip');
  await page.waitForFunction(() => window.__arHotspotDebug().hotspots.some((item) => item.visible));
  check((await debug(page)).collection.collected.join(',') === '01','识别成功后未点亮 01 图鉴');
  report.checks.recognition = await debug(page);
  await page.screenshot({ path:`${artifacts}/immersive-explore-mobile.png` });

  // 2D 展品介绍：识别到 01 款后出现场景内入口，打开的是同一页面板；图形标注与细节说明联动。
  await page.waitForFunction(() => window.__immersiveDebug().exhibitButtonVisible);
  check(await page.locator('#exhibit-intro').isVisible(), '识别到 01 款后没有出现 2D 展品介绍入口');
  await page.click('#exhibit-intro');
  await page.waitForFunction(() => document.querySelector('#exhibit-panel')?.classList.contains('is-visible'));
  const exhibitState = await page.evaluate(() => {
    const image = document.querySelector('#exhibit-image').getBoundingClientRect();
    return {
      stack: window.__immersiveDebug().panels.stack.join(','),
      points: [...document.querySelectorAll('.exhibit-point')].map((element) => element.dataset.exhibitPoint),
      cards: [...document.querySelectorAll('.exhibit-detail')].map((element) => element.dataset.exhibitDetail),
      title: document.querySelector('#exhibit-title').textContent,
      meta: document.querySelector('#exhibit-meta').textContent,
      note: document.querySelector('#exhibit-note').textContent,
      figure: { width:image.width, height:image.height },
    };
  });
  check(exhibitState.stack === 'exhibit-panel' && exhibitState.points.join(',') === 'bird,tails,leiwen' && exhibitState.cards.join(',') === 'bird,tails,leiwen',
    '2D 展品介绍面板内容不正确：' + JSON.stringify(exhibitState));
  check(exhibitState.title === '伏鸟双尾青铜虎' && exhibitState.meta.includes('江西省博物馆') && exhibitState.note.includes('并非文物原状复原'),
    '2D 展品介绍缺少文物信息或演绎声明：' + JSON.stringify(exhibitState));
  check(Math.abs(exhibitState.figure.width / exhibitState.figure.height - 1000 / 625) < 0.02, '2D 图形比例被拉伸：' + JSON.stringify(exhibitState.figure));
  const hotspotDesigns = await page.evaluate(() => window.__webAR.details.configs['01'].map((hotspot) => ({ id:hotspot.id, design:hotspot.design })));
  check(hotspotDesigns.length === 3 && hotspotDesigns.every((item) => item.design.includes('演绎')) && hotspotDesigns.every((item) => !item.design.includes('氧化金配色') && !item.design.includes('系列视觉焦点')),
    '01 款热点的设计依据仍是摆件设计文案：' + JSON.stringify(hotspotDesigns));
  await auditLayout(page,'exhibit-mobile');
  await page.click('[data-exhibit-point="tails"]');
  const tailsSelected = await page.evaluate(() => ({
    pressed: document.querySelector('[data-exhibit-point="tails"]').getAttribute('aria-pressed'),
    active: document.querySelector('[data-exhibit-detail="tails"]').classList.contains('is-active'),
    others: [...document.querySelectorAll('.exhibit-point')].filter((element) => element.dataset.exhibitPoint !== 'tails').map((element) => element.getAttribute('aria-pressed')).join(','),
  }));
  check(tailsSelected.pressed === 'true' && tailsSelected.active && tailsSelected.others === 'false,false', '图形标注与细节说明没有联动：' + JSON.stringify(tailsSelected));
  await page.waitForTimeout(200);
  await page.screenshot({ path:`${artifacts}/immersive-exhibit-mobile.png` });
  await closeTop(page);
  const afterExhibit = await debug(page);
  check(afterExhibit.panels.stack.length === 0 && afterExhibit.exhibitButtonVisible, '关闭 2D 展品介绍后入口或面板栈异常：' + JSON.stringify(afterExhibit.panels));
  report.checks.exhibit = { ...exhibitState, tailsSelected };

  // 手势旋转与缩放：拖动与捏合使用真实触摸输入；面板打开时的守卫用事件注入验证。
  await page.waitForFunction(() => window.__immersiveDebug().gestures.enabled && !document.querySelector('#gesture-hud').hidden);
  const gesturesAtRest = (await debug(page)).gestures;
  check(gesturesAtRest.label === '拖动旋转 · 双指缩放' && gesturesAtRest.zoom === 1 && gesturesAtRest.pointers === 0, '手势初始状态不正确');
  await auditLayout(page,'gesture-mobile');
  const [dragX, dragY] = await freeSpot(page, 100, 0);
  await dragScene(page, [dragX, dragY], [dragX + 100, dragY]);
  const rotatedGestures = (await debug(page)).gestures;
  check(Math.abs(rotatedGestures.yaw - 40) < 0.5 && Math.abs(rotatedGestures.pitch) < 0.5, `单指拖动没有按预期旋转：${JSON.stringify(rotatedGestures)}`);
  check(rotatedGestures.label.startsWith('水平'), '拖动后角度提示没有更新');
  check(JSON.stringify(rotatedGestures.pose.quaternion) !== JSON.stringify(gesturesAtRest.pose.quaternion), '拖动后模型朝向没有变化');
  const [pinchX, pinchY] = await freeSpot(page, 90, 0);
  await pinchScene(page, [pinchX, pinchY], [pinchX + 90, pinchY], [pinchX - 40, pinchY], [pinchX + 130, pinchY]);
  const zoomedGestures = (await debug(page)).gestures;
  check(Math.abs(zoomedGestures.zoom - 170 / 90) < 0.02, `双指捏合没有按预期缩放：${JSON.stringify(zoomedGestures)}`);
  check(zoomedGestures.yaw === rotatedGestures.yaw && zoomedGestures.pitch === rotatedGestures.pitch, '捏合缩放改变了旋转角度');
  await page.screenshot({ path:`${artifacts}/immersive-gesture-mobile.png` });
  await page.click('#gesture-reset');
  await page.waitForFunction(() => !window.__immersiveDebug().gestures.tweening);
  const resetGestures = (await debug(page)).gestures;
  const near = (a, b) => a.length === b.length && a.every((value, index) => Math.abs(value - b[index]) < 1e-5);
  const isBasePose = (gestures) => near(gestures.pose.position, gestures.base.position)
    && near(gestures.pose.scale, [gestures.base.scale, gestures.base.scale, gestures.base.scale])
    && near(gestures.pose.quaternion, [0, 0, 0, 1]);
  check(near(resetGestures.pose.position, resetGestures.base.position)
    && near(resetGestures.pose.scale, [resetGestures.base.scale, resetGestures.base.scale, resetGestures.base.scale])
    && near(resetGestures.pose.quaternion, [0, 0, 0, 1]), `复位没有回到整体视角：${JSON.stringify(resetGestures)}`);
  check(resetGestures.label === '拖动旋转 · 双指缩放', '复位后提示没有回到初始文案');

  // 手势姿态必须能穿过设计转译的快照恢复。
  await dragScene(page, [dragX, dragY], [dragX + 60, dragY]);
  const gesturePose = (await debug(page)).gestures.pose;
  await openPanel(page,'translation-panel');
  const guarded = await page.evaluate(() => {
    const layer = document.querySelector('#gesture-layer');
    const hud = document.querySelector('#gesture-hud');
    const before = JSON.stringify(window.__immersiveDebug().gestures.pose);
    const fire = (type, x, y) => layer.dispatchEvent(new PointerEvent(type, { pointerId:91, clientX:x, clientY:y, pointerType:'touch', bubbles:true, cancelable:true }));
    fire('pointerdown', 120, 420); fire('pointermove', 220, 420); fire('pointerup', 220, 420);
    const after = window.__immersiveDebug().gestures;
    return { layerHidden:layer.hidden, hudHidden:hud.hidden, enabled:after.enabled, unchanged:before === JSON.stringify(after.pose) };
  });
  check(guarded.layerHidden && guarded.hudHidden && !guarded.enabled && guarded.unchanged, `面板打开时手势仍在控制模型：${JSON.stringify(guarded)}`);
  await page.locator('#translation-range').evaluate((element) => { element.value = '2'; element.dispatchEvent(new Event('input',{ bubbles:true })); });
  await closeTop(page);
  const gesturePoseAfterTranslation = (await debug(page)).gestures.pose;
  check(JSON.stringify(gesturePoseAfterTranslation) === JSON.stringify(gesturePose), '转译关闭后手势姿态没有恢复');
  await page.click('#gesture-reset');
  await page.waitForFunction(() => !window.__immersiveDebug().gestures.tweening);
  report.checks.gestures = { rotated:{ yaw:rotatedGestures.yaw, pitch:rotatedGestures.pitch }, zoomed:zoomedGestures.zoom, reset:true, translationKept:true, guarded };

  // 回归：复位补间进行中打开面板，模型仍要落回整体视角，不停在过渡中间。
  const [resetX, resetY] = await freeSpot(page, 100, 0);
  await dragScene(page, [resetX, resetY], [resetX + 100, resetY]);
  await page.click('#gesture-reset');
  await openPanel(page,'collection-panel');
  await page.waitForTimeout(600);
  const behindPanel = (await debug(page)).gestures;
  check(!behindPanel.tweening && isBasePose(behindPanel), '打开面板把复位补间停在过渡中间：' + JSON.stringify(behindPanel));
  await closeTop(page);
  check((await debug(page)).gestures.label === '拖动旋转 · 双指缩放', '关闭面板后读数没有回到初始文案');

  // 回归：键盘等价操作与读屏播报（读数不再逐帧播报，一次操作结束后播报一次）。
  const a11y = await page.evaluate(() => ({
    readoutRole: document.querySelector('#gesture-readout').getAttribute('role'),
    announceLive: document.querySelector('#gesture-announce')?.getAttribute('aria-live'),
    tabIndex: document.querySelector('#gesture-layer').tabIndex,
    label: document.querySelector('#gesture-layer').getAttribute('aria-label'),
  }));
  check(a11y.readoutRole === null && a11y.announceLive === 'polite' && a11y.tabIndex === 0 && Boolean(a11y.label), '手势读屏属性不正确：' + JSON.stringify(a11y));
  await page.focus('#gesture-layer');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  const afterKeys = (await debug(page)).gestures;
  check(Math.abs(afterKeys.yaw - 10) < 0.01 && Math.abs(afterKeys.pitch + 5) < 0.01, '方向键没有按预期旋转：' + JSON.stringify(afterKeys));
  await page.keyboard.press('Equal');
  const afterZoomKey = (await debug(page)).gestures;
  check(Math.abs(afterZoomKey.zoom - 1.1) < 0.01, '等号键没有按预期缩放：' + JSON.stringify(afterZoomKey));
  await page.waitForTimeout(450);
  check((await debug(page)).gestures.announce === '模型视角：水平 10° · 俯仰 -5° · 1.10×', '键盘操作后没有播报最终视角');
  await page.keyboard.press('Digit0');
  await page.waitForFunction(() => !window.__immersiveDebug().gestures.tweening && window.__immersiveDebug().gestures.announce === '已回到整体视角');
  check(isBasePose((await debug(page)).gestures), '0 键没有复位到整体视角');

  // 回归：拖动过程中读屏不逐帧播报，松手后播报一次最终视角。
  const [announceX, announceY] = await freeSpot(page, 100, 0);
  const announceBefore = (await debug(page)).gestures.announce;
  const touchClient = await page.context().newCDPSession(page);
  await touchClient.send('Input.dispatchTouchEvent', touchStep('touchStart', [[announceX, announceY]]));
  for (let index = 1; index <= 10; index++) await touchClient.send('Input.dispatchTouchEvent', touchStep('touchMove', [[announceX + 10 * index, announceY]]));
  const announceDuring = (await debug(page)).gestures.announce;
  await touchClient.send('Input.dispatchTouchEvent', touchStep('touchEnd', []));
  await touchClient.detach();
  await page.waitForTimeout(250);
  const announceAfter = (await debug(page)).gestures.announce;
  check(announceDuring === announceBefore && announceAfter === '模型视角：水平 40° · 俯仰 0° · 1.00×', '读屏播报时机不正确：' + JSON.stringify({ announceBefore, announceDuring, announceAfter }));
  await page.click('#gesture-reset');
  await page.waitForFunction(() => !window.__immersiveDebug().gestures.tweening);

  // 回归：细节视角过渡期间开始拖动，手势接管姿态，不再与过渡互相写入。
  await tapHotspot(page,'bird');
  await page.waitForTimeout(850);
  await page.click('.detail-reset');
  await page.waitForFunction(() => window.__immersiveDebug().panels.stack.length === 0);
  const transitioningBeforeDrag = await page.evaluate(() => window.__arHotspotDebug().transitioning);
  const [takeoverX, takeoverY] = await freeSpot(page, 100, 0);
  await dragScene(page, [takeoverX, takeoverY], [takeoverX + 100, takeoverY]);
  const afterTakeover = await page.evaluate(() => ({ hotspot:window.__arHotspotDebug(), gestures:window.__immersiveDebug().gestures }));
  check(transitioningBeforeDrag, '点击“返回整体视角”后没有进入过渡，无法验证手势接管');
  check(!afterTakeover.hotspot.transitioning, '拖动没有取消细节视角过渡');
  check(Math.abs(afterTakeover.gestures.yaw - 40) < 0.5 && Math.abs(afterTakeover.gestures.zoom - afterTakeover.hotspot.scale / afterTakeover.gestures.base.scale) < 0.01,
    '拖动后手势状态与模型姿态不一致：' + JSON.stringify(afterTakeover));
  await page.waitForTimeout(900);
  check(JSON.stringify((await debug(page)).gestures.pose) === JSON.stringify(afterTakeover.gestures.pose), '拖动结束后姿态仍在被外部过渡改写');
  await page.click('#gesture-reset');
  await page.waitForFunction(() => !window.__immersiveDebug().gestures.tweening);

  // 回归：小卡短暂丢失再找回，保留姿态、热点高亮与流程文字；关闭细节面板回到整体视角。
  const [lossX, lossY] = await freeSpot(page, 100, 0);
  await dragScene(page, [lossX, lossY], [lossX + 100, lossY]);
  await tapHotspot(page,'bird');
  await page.waitForTimeout(850);
  const lossState = () => page.evaluate(() => ({
    pose: JSON.stringify(window.__immersiveDebug().gestures.pose),
    label: window.__immersiveDebug().gestures.label,
    flow: document.querySelector('#flow-status').textContent,
    selected: window.__arHotspotDebug().selected,
    highlighted: window.__arHotspotDebug().highlightedMeshes,
    stack: window.__immersiveDebug().panels.stack.join(','),
    stableIndex: window.__immersiveDebug().stableIndex,
  }));
  const beforeLoss = await lossState();
  check(beforeLoss.selected === 'bird' && beforeLoss.highlighted > 0 && beforeLoss.stack === 'detail-panel', '丢失前状态不正确：' + JSON.stringify(beforeLoss));
  await page.evaluate(() => document.querySelector('#target-0').dispatchEvent(new CustomEvent('targetLost')));
  await page.waitForTimeout(250);
  const lostFlow = await page.evaluate(() => document.querySelector('#flow-status').textContent);
  await page.evaluate(() => document.querySelector('#target-0').dispatchEvent(new CustomEvent('targetFound')));
  await page.waitForTimeout(700);
  const afterLoss = await lossState();
  check(lostFlow === '保持小卡在画面中', '丢失时流程文字不正确：' + lostFlow);
  check(afterLoss.pose === beforeLoss.pose && afterLoss.label === beforeLoss.label, '短暂丢失后姿态被重置：' + JSON.stringify({ beforeLoss, afterLoss }));
  check(afterLoss.selected === beforeLoss.selected && afterLoss.highlighted === beforeLoss.highlighted, '短暂丢失后热点高亮被清除');
  check(afterLoss.stack === beforeLoss.stack && afterLoss.flow === beforeLoss.flow && afterLoss.stableIndex === 0, '短暂丢失后流程文字或面板栈未恢复：' + JSON.stringify(afterLoss));
  await page.click('#detail-close');
  await page.waitForFunction(() => window.__immersiveDebug().panels.stack.length === 0);
  await page.waitForFunction(() => !window.__arHotspotDebug().transitioning);
  await page.waitForTimeout(150);
  const afterDetailClose = (await debug(page)).gestures;
  check(isBasePose(afterDetailClose) && afterDetailClose.label === '拖动旋转 · 双指缩放', '关闭细节面板后没有回到整体视角：' + JSON.stringify(afterDetailClose));
  check(await page.evaluate(() => document.querySelector('#overall-view').hidden && window.__arHotspotDebug().selected === null), '关闭细节面板后仍有选中热点或残留按钮');
  report.checks.regressions = {
    resetBehindPanel:true, a11y,
    keyboard:{ yaw:afterKeys.yaw, pitch:afterKeys.pitch, zoom:afterZoomKey.zoom },
    announce:{ announceBefore, announceDuring, announceAfter },
    takeover:{ transitioningBeforeDrag, yaw:afterTakeover.gestures.yaw, label:afterTakeover.gestures.label },
    briefLoss:{ beforeLoss, afterLoss },
    detailClose:true,
  };

  await tapHotspot(page,'bird');
  await page.waitForTimeout(850);
  check((await debug(page)).panels.stack.join(',') === 'detail-panel','热点说明未进入单页面板栈');
  const poseBeforeTranslation = await page.evaluate(() => {
    const object = document.querySelector('#model-01').object3D;
    return { position:object.position.toArray(),scale:object.scale.toArray(),quaternion:object.quaternion.toArray() };
  });
  await page.screenshot({ path:`${artifacts}/immersive-hotspot-mobile.png` });

  await openPanel(page,'translation-panel');
  await page.locator('#translation-range').evaluate((element) => { element.value = '2'; element.dispatchEvent(new Event('input',{ bubbles:true })); });
  const translated = await debug(page);
  check(translated.translation.active && translated.translation.flatOpacity > .99 && translated.translation.productOpacity < .04,'转译未进入扁平图形阶段');
  check(translated.panels.stack.join(',') === 'detail-panel,translation-panel','转译未叠加在当前细节状态上');
  await page.waitForTimeout(350);
  await page.screenshot({ path:`${artifacts}/immersive-translation-mobile.png` });
  await auditLayout(page,'translation-mobile');
  await closeTop(page);
  const restored = await debug(page);
  check(restored.panels.stack.join(',') === 'detail-panel','关闭转译时把下层细节一起关闭');
  check(!restored.translation.active,'关闭转译后仍控制模型材质');
  const poseAfterTranslation = await page.evaluate(() => {
    const object = document.querySelector('#model-01').object3D;
    return { position:object.position.toArray(),scale:object.scale.toArray(),quaternion:object.quaternion.toArray() };
  });
  check(JSON.stringify(poseBeforeTranslation) === JSON.stringify(poseAfterTranslation),'转译关闭后模型角度或位置未恢复');
  report.checks.translation = { translated, restoredPose:true };

  await openPanel(page,'explore-panel');
  await page.click('#open-narration');
  await page.waitForFunction(() => document.querySelector('#narration-panel')?.classList.contains('is-visible'));
  await page.click('#narration-play');
  await page.waitForFunction(() => window.__narrationDebug().currentTime > .4);
  const narrationBeforeClose = await page.evaluate(() => window.__narrationDebug().currentTime);
  await page.screenshot({ path:`${artifacts}/immersive-narration-mobile.png` });
  await closeTop(page);
  await page.waitForTimeout(650);
  const narrationAfterClose = await page.evaluate(() => window.__narrationDebug());
  check(narrationAfterClose.state === 'playing' && narrationAfterClose.currentTime > narrationBeforeClose,'关闭语音面板后进度丢失或意外暂停');
  check((await debug(page)).panels.stack.join(',') === 'detail-panel,explore-panel','语音关闭未返回探索下层');
  await closeTop(page);
  await page.click('#detail-close');
  await page.waitForTimeout(200);
  check((await debug(page)).panels.stack.length === 0,'细节关闭后仍有遗留面板');
  check((await page.evaluate(() => window.__narrationDebug().state)) === 'playing','切换其他面板导致语音重播或停止');
  await openPanel(page,'explore-panel'); await page.click('#open-narration');
  await page.click('#narration-pause');
  const pausedAt = await page.evaluate(() => window.__narrationDebug().currentTime);
  await closeTop(page); await closeTop(page);
  check((await page.evaluate(() => window.__narrationDebug().currentTime)) === pausedAt,'暂停后面板切换改变了语音进度');
  report.checks.narration = { before:narrationBeforeClose,after:narrationAfterClose.currentTime,pausedAt };

  await openPanel(page,'collection-panel');
  const hero = await page.evaluate(() => ({
    title: document.querySelector('#collection-hero h3')?.textContent,
    meta: document.querySelector('#collection-hero .collection-hero-meta')?.textContent,
    image: document.querySelector('#collection-hero img')?.getAttribute('src'),
    cards: document.querySelectorAll('#collection-grid .collection-card[data-product-id]').length,
    ids: [...document.querySelectorAll('#collection-grid .collection-card[data-product-id]')].map((element) => element.dataset.productId).join(','),
    status: document.querySelector('#collection-hero .collection-hero-status').textContent,
    lit: document.querySelector('#collection-hero').classList.contains('is-collected'),
    progress: document.querySelector('#collection-progress').textContent,
    hero2: { title: document.querySelector('#collection-hero-07 h3')?.textContent, meta: document.querySelector('#collection-hero-07 .collection-hero-meta')?.textContent, image: document.querySelector('#collection-hero-07 img')?.getAttribute('src'), status: document.querySelector('#collection-hero-07 .collection-hero-status')?.textContent },
    order: [...document.querySelectorAll('#collection-panel .panel-surface > *')].map((element) => element.id || element.tagName.toLowerCase()),
  }));
  check(hero.title === '伏鸟双尾青铜虎' && hero.meta.includes('江西省博物馆') && hero.image === 'assets/renders/01_exhibit.webp'
    && hero.cards === 5 && hero.ids === '02,03,04,05,06' && hero.status === '已点亮' && hero.lit && hero.progress === '已点亮 1／8',
    '图鉴没有以文物为主位：' + JSON.stringify(hero));
  check(hero.order.indexOf('collection-hero') >= 0 && hero.order.indexOf('collection-hero') < hero.order.indexOf('collection-grid'), '图鉴主位没有排在文创之前：' + JSON.stringify(hero.order));
  check(hero.hero2.title === '青花釉里红楼阁谷仓' && hero.hero2.image === 'assets/renders/07_granary.webp' && hero.hero2.status === '待扫描 07', '第二个展品主位不正确：' + JSON.stringify(hero.hero2));
  await page.click('#collection-hero [data-open-exhibit]');
  await page.waitForFunction(() => document.querySelector('#exhibit-panel')?.classList.contains('is-visible'));
  check((await debug(page)).panels.stack.join(',') === 'collection-panel,exhibit-panel', '图鉴主位没有在同一页叠加 2D 展品介绍');
  await closeTop(page);
  check((await debug(page)).panels.stack.join(',') === 'collection-panel', '关闭 2D 展品介绍时把下层图鉴一起关闭');
  await page.waitForTimeout(200);
  await page.screenshot({ path:`${artifacts}/immersive-collection-mobile.png` });
  report.checks.collectionHero = hero;
  const urlBeforeBack = page.url();
  await page.goBack();
  await page.waitForTimeout(220);
  check(page.url() === urlBeforeBack && (await debug(page)).panels.stack.length === 0,'手机返回键未优先关闭最上层面板');
  report.checks.browserBack = true;

  await openPanel(page,'photo-panel');
  await page.click('#capture-photo');
  await page.waitForFunction(() => document.querySelector('#photo-preview-panel')?.classList.contains('is-visible'));
  const captured = await debug(page);
  check(captured.photo.generated && captured.photo.width === 1080 && captured.photo.height === 1440 && captured.photo.bytes > 50000,'纪念卡未实际生成或尺寸异常');
  check(captured.panels.stack.join(',') === 'photo-panel,photo-preview-panel','合影预览未叠加在当前拍摄层');
  await page.waitForTimeout(350);
  await auditLayout(page,'photo-mobile');
  await page.screenshot({ path:`${artifacts}/immersive-photo-preview-mobile.png` });
  const downloadPromise = page.waitForEvent('download');
  await page.click('#save-photo');
  const download = await downloadPromise;
  check(download.suggestedFilename().endsWith('.jpg'),'保存图片没有触发 JPG 下载');
  await page.evaluate(() => {
    window.__sharedFiles = [];
    navigator.canShare = () => true;
    navigator.share = async (data) => { window.__sharedFiles = data.files.map((file) => ({ name:file.name,size:file.size,type:file.type })); };
  });
  await page.click('#share-photo');
  await page.waitForFunction(() => window.__sharedFiles.length === 1);
  const shared = await page.evaluate(() => window.__sharedFiles);
  check(shared[0].type === 'image/jpeg' && shared[0].size > 50000,'系统分享未收到实际图片文件');
  await page.click('#retake-photo');
  await page.waitForTimeout(200);
  check((await debug(page)).panels.stack.join(',') === 'photo-panel','重新拍摄未返回当前相机层');
  await page.click('#capture-photo');
  await page.waitForFunction(() => document.querySelector('#photo-preview-panel')?.classList.contains('is-visible'));
  await closeTop(page); await closeTop(page);
  check((await debug(page)).panels.stack.length === 0,'关闭合影后仍有浮层');
  report.checks.photo = { ...captured.photo,download:download.suggestedFilename(),shared };

  for (const id of ['02','03','04','05','06','07','08']) {
      await page.evaluate((productId) => dispatchEvent(new CustomEvent('product-target-found',{ detail:productId })),id);
    await page.waitForTimeout(60);
  }
  await page.waitForFunction(() => window.__immersiveDebug().resonance.spriteCount === 8);
  await page.waitForTimeout(800);
  await page.screenshot({ path:`${artifacts}/immersive-resonance-mobile.png` });
  await page.waitForFunction(() => document.querySelector('#certificate-panel')?.classList.contains('is-visible'),undefined,{ timeout:6000 });
  const complete = await debug(page);
  check(complete.collection.collected.length === 8 && complete.collection.certified,'八款图鉴或完成状态未保存');
  check(complete.resonance.spriteCount === 8,'八款共鸣没有创建八款图层');
  await page.screenshot({ path:`${artifacts}/immersive-certificate-mobile.png` });
  await page.click('#certificate-panel .certificate-actions [data-close-panel]');
  await page.waitForTimeout(200);
  check(!(await debug(page)).resonance.visible,'关闭证书后共鸣图层未清理');
  report.checks.completion = complete.collection;

  // 回归：模型重试不得重复注册唤醒图层（连续重试两次后仍只有一个图层）。
  const targetChildren = () => page.evaluate(() => document.querySelector('#target-0').object3D.children.map((child) => child.name || child.type));
  const childrenBeforeRetry = await targetChildren();
  const retryModel = async () => {
    await page.evaluate(() => dispatchEvent(new CustomEvent('ar-model-error',{ detail:'01' })));
    check(await page.locator('#immersive-error').isVisible(),'模型失败没有当前页提示');
    await page.click('#error-retry');
    await page.waitForFunction(() => document.querySelector('#target-0')?.dataset.modelReady === 'false');
    await page.waitForFunction(() => document.querySelector('#target-0')?.dataset.modelReady === 'true',undefined,{ timeout:60000 });
  };
  await retryModel();
  const childrenAfterFirstRetry = await targetChildren();
  await retryModel();
  const childrenAfterSecondRetry = await targetChildren();
  const awakeningLayers = (children) => children.filter((name) => name === 'Awakening_01').length;
  check(awakeningLayers(childrenBeforeRetry) === 1 && awakeningLayers(childrenAfterFirstRetry) === 1 && awakeningLayers(childrenAfterSecondRetry) === 1
    && childrenAfterFirstRetry.length === childrenBeforeRetry.length && childrenAfterSecondRetry.length === childrenBeforeRetry.length,
    '模型重试后唤醒图层重复：' + JSON.stringify({ childrenBeforeRetry, childrenAfterFirstRetry, childrenAfterSecondRetry }));
  report.checks.modelRetry = { childrenBeforeRetry, childrenAfterFirstRetry, childrenAfterSecondRetry };

  const final = await debug(page);
  const identity = await page.evaluate(() => ({
    scene:window.__acceptanceScene === window.__immersiveScene,
    camera:window.__acceptanceCamera === window.__immersiveScene.camera,
    model:window.__acceptanceModel === document.querySelector('#model-01').object3D,
    cameraCalls:window.__cameraCalls,
  }));
  check(identity.scene && identity.camera && identity.model && identity.cameraCalls === 1,'面板操作重建了场景、相机、模型或重新请求权限');
  check(final.sceneConnected && final.sceneSame && final.cameraStarted,'最终 AR 场景未保持运行');
  check(page.url() === initialURL,'体验过程中 URL 发生变化');
  check(report.navigation.length === 0 && report.popups.length === 0,'体验过程中发生页面导航或新标签页');
  report.checks.identity = identity;
  report.checks.final = final;
  await auditLayout(page,'scene-mobile');

  // 托管品牌浮层适配：公开环境已有真实浮层时直接测量；本地没有时注入同类元素模拟，只验证布局规则。
  const brand = await page.evaluate(() => {
    const existing = document.querySelector('.kimi-brand-container');
    const simulated = existing ? null : document.createElement('div');
    if (simulated) {
      simulated.className = 'kimi-brand-container';
      simulated.style.cssText = 'position:fixed;right:12px;bottom:10px;width:76px;height:32px;z-index:80;background:#111;color:#fff';
      document.body.appendChild(simulated);
    }
    const box = (selector) => { const node = document.querySelector(selector); const rect = node.getBoundingClientRect(); return { top:rect.top, bottom:rect.bottom, left:rect.left, right:rect.right }; };
    const result = { simulated:Boolean(simulated), brand:box('.kimi-brand-container'), nav:box('.immersive-bottom-nav'), status:box('#scan-status'), replay:box('#awakening-replay'), hud:box('#gesture-hud') };
    simulated?.remove();
    return result;
  });
  const overlaps = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  check(!overlaps(brand.nav, brand.brand) && !overlaps(brand.status, brand.brand) && !overlaps(brand.replay, brand.brand) && !overlaps(brand.hud, brand.brand),
    `品牌浮层遮挡控件：${JSON.stringify(brand)}`);
  report.checks.brandOverlay = brand;
  report.performance = await page.evaluate(() => {
    const resources = performance.getEntriesByType('resource');
    const info = document.querySelector('a-scene').renderer.info.render;
    return { requests:resources.length,encodedBytes:resources.reduce((sum,item) => sum+(item.encodedBodySize||0),0),render:{ calls:info.calls,triangles:info.triangles,points:info.points,lines:info.lines } };
  });

  await page.setViewportSize({ width:1440,height:1000 });
  await openPanel(page,'collection-panel');
  await page.screenshot({ path:`${artifacts}/immersive-collection-desktop.png` });
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),'桌面出现横向滚动');
  await closeTop(page);
  await context.close();

  const deniedContext = await browser.newContext({ viewport:{ width:375,height:812 },isMobile:true,hasTouch:true });
  await deniedContext.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('Permission denied','NotAllowedError'); };
  });
  const denied = await deniedContext.newPage(); watch(denied,'permission-denied');
  await denied.goto(origin);
  await denied.waitForFunction(() => window.__immersiveReady);
  await denied.click('#start-ar');
  await denied.waitForFunction(() => !document.querySelector('#ar-error').hidden);
  check(await denied.locator('#ar-permission').isVisible(),'相机拒绝后退出了当前 AR 权限层');
  await denied.click('#permission-collection');
  await denied.waitForFunction(() => document.querySelector('#collection-panel')?.classList.contains('is-visible'));
  check(await denied.locator('#ar-permission').isVisible(),'权限失败时打开图鉴销毁了权限与场景状态');
  await deniedContext.close();
  report.checks.permissionDenied = true;

  // 附加会话：唤醒收尾界面在短暂丢失时保留；转译在等模型时停住、就绪后自动接上；抽屉把手随内容滚动仍可见。
  const extraContext = await browser.newContext({ viewport:{ width:390,height:640 },deviceScaleFactor:1,isMobile:true,hasTouch:true });
  await fakeCamera(extraContext,'01');
  const extra = await extraContext.newPage(); watch(extra,'immersive-extra');
  await extra.goto(`${origin}/?product=01`);
  await extra.waitForFunction(() => window.__immersiveReady && window.__narrationDebug);
  await extra.click('#start-ar');
  await extra.waitForFunction(() => window.__lastTargetFound === '01',undefined,{ timeout:30000 });
  await extra.waitForFunction(() => document.querySelector('#target-0')?.dataset.modelReady === 'true',undefined,{ timeout:60000 });
  await extra.waitForFunction(() => window.__awakeningDebug().state === 'playing');
  await extra.evaluate(() => window.__awakeningSeek(999));
  await extra.waitForFunction(() => window.__awakeningDebug().state === 'ready' && !document.querySelector('#awakening-final').hidden);
  await extra.evaluate(() => document.querySelector('#target-0').dispatchEvent(new CustomEvent('targetLost')));
  await extra.waitForTimeout(250);
  await extra.evaluate(() => document.querySelector('#target-0').dispatchEvent(new CustomEvent('targetFound')));
  await extra.waitForTimeout(600);
  const finalKept = await extra.evaluate(() => !document.querySelector('#awakening-final').hidden && window.__awakeningDebug().state === 'ready');
  check(finalKept,'小卡短暂丢失把唤醒完成的收尾界面关掉了');
  await extra.click('#awakening-start');
  await extra.waitForFunction(() => window.__arHotspotDebug().hotspots.some((item) => item.visible));

  await openPanel(extra,'translation-panel');
  check((await debug(extra)).translation.active,'转译面板没有激活');
  await extra.evaluate(() => { window.__savedView = window.__webAR.awakening.views.get(0); window.__webAR.awakening.views.delete(0); });
  await extra.evaluate(() => dispatchEvent(new CustomEvent('product-target-found',{ detail:'01' })));
  await extra.waitForTimeout(250);
  const pendingTranslation = await extra.evaluate(() => ({
    stack: window.__immersiveDebug().panels.stack.join(','),
    active: window.__immersiveDebug().translation.active,
    controlsEnabled: window.__immersiveDebug().translation.controlsEnabled,
    toast: document.querySelector('#immersive-toast').textContent,
  }));
  check(pendingTranslation.stack === 'translation-panel' && !pendingTranslation.active && !pendingTranslation.controlsEnabled && pendingTranslation.toast.includes('模型尚未载入完成'),
    '转译在等模型时的状态不正确：' + JSON.stringify(pendingTranslation));
  await extra.evaluate(() => { window.__webAR.awakening.views.set(0, window.__savedView); dispatchEvent(new CustomEvent('ar-model-loaded',{ detail:'01' })); });
  await extra.waitForTimeout(250);
  const resumedTranslation = (await debug(extra)).translation;
  check(resumedTranslation.active && resumedTranslation.controlsEnabled, '模型就绪后转译没有自动接上：' + JSON.stringify(resumedTranslation));
  await closeTop(extra);

  // 2D 展品介绍入口只属于 01 款：切到其他款即隐藏，切回 01 款再出现。
  check(await extra.evaluate(() => window.__immersiveDebug().exhibitButtonVisible), '01 款没有出现 2D 展品介绍入口');
  await extra.evaluate(() => dispatchEvent(new CustomEvent('product-target-found',{ detail:'02' })));
  await extra.waitForTimeout(120);
  const hiddenForOther = await extra.evaluate(() => document.querySelector('#exhibit-intro').hidden);
  await extra.evaluate(() => dispatchEvent(new CustomEvent('product-target-found',{ detail:'01' })));
  await extra.waitForTimeout(120);
  check(hiddenForOther && await extra.evaluate(() => window.__immersiveDebug().exhibitButtonVisible), '2D 展品介绍入口没有跟随当前识别款');
  report.checks.exhibitScope = { hiddenForOther };

  await openPanel(extra,'collection-panel');
  // 用 CDP 直接量伪元素盒模型：把手在滚动前后必须停在同一位置。
  const handleClient = await extra.context().newCDPSession(extra);
  const { root:handleDocument } = await handleClient.send('DOM.getDocument', { depth:1 });
  const { nodeId:handleSurfaceId } = await handleClient.send('DOM.querySelector', { nodeId:handleDocument.nodeId, selector:'#collection-panel .panel-surface' });
  const measureHandle = async (scrollTop) => {
    await extra.evaluate((top) => { document.querySelector('#collection-panel .panel-surface').scrollTop = top; }, scrollTop);
    await extra.waitForTimeout(150);
    const { node } = await handleClient.send('DOM.describeNode', { nodeId:handleSurfaceId });
    const pseudo = (node.pseudoElements || []).find((item) => item.pseudoType === 'before');
    const { model } = await handleClient.send('DOM.getBoxModel', { nodeId:pseudo.nodeId });
    const surface = await extra.evaluate(() => { const element = document.querySelector('#collection-panel .panel-surface'); const rect = element.getBoundingClientRect(); return { top:rect.top, left:rect.left, scrollTop:element.scrollTop, scrollable:element.scrollHeight > element.clientHeight }; });
    const [x1, y1, , , x3, y3] = model.border;
    return { scrollTop:surface.scrollTop, scrollable:surface.scrollable, offsetLeft:Math.round(x1 - surface.left), offsetTop:Math.round(y1 - surface.top), width:Math.round(x3 - x1), height:Math.round(y3 - y1) };
  };
  const handleAtTop = await measureHandle(0);
  const handleAtBottom = await measureHandle(99999);
  await handleClient.detach();
  check(handleAtBottom.scrollable && handleAtBottom.scrollTop > 0 && handleAtTop.offsetTop === handleAtBottom.offsetTop && handleAtTop.offsetTop <= 12 && handleAtBottom.width === 38 && handleAtBottom.height === 4,
    '抽屉把手没有随内容保持可见：' + JSON.stringify({ handleAtTop, handleAtBottom }));
  await extra.waitForTimeout(200);
  await extra.screenshot({ path:`${artifacts}/immersive-drawer-handle-mobile.png` });
  await closeTop(extra);
  report.checks.extra = { finalKept, pendingTranslation, resumedTranslation, handle:{ atTop:handleAtTop, atBottom:handleAtBottom } };
  await extraContext.close();

  // 附加会话：07 款谷仓按需加载、热点与 2D 展品介绍。
  const granaryContext = await browser.newContext({ viewport:{ width:390, height:844 }, deviceScaleFactor:1, isMobile:true, hasTouch:true });
  await fakeCamera(granaryContext,'07');
  const granary = await granaryContext.newPage(); watch(granary,'immersive-granary');
  await granary.goto(`${origin}/?product=07`);
  await granary.waitForFunction(() => window.__immersiveReady && window.__narrationDebug);
  check(await granary.evaluate(() => !document.querySelector('#model-07').getAttribute('src')), '谷仓模型在首屏就被请求');
  await granary.click('#start-ar');
  await granary.waitForFunction(() => window.__lastTargetFound === '07',undefined,{ timeout:45000 });
  await granary.waitForFunction(() => document.querySelector('#target-6')?.dataset.modelReady === 'true',undefined,{ timeout:180000 });
  await granary.waitForFunction(() => window.__awakeningDebug().state === 'playing');
  await granary.click('#awakening-skip');
  await granary.waitForFunction(() => window.__arHotspotDebug().hotspots.some((item) => item.visible),undefined,{ timeout:30000 });
  const granaryState = await granary.evaluate(() => ({
    collected: window.__immersiveDebug().collection.collected.join(','),
    hotspots: window.__arHotspotDebug().hotspots.map((item) => item.id),
    modelReady: document.querySelector('#target-6').dataset.modelReady,
    scale: window.__arHotspotDebug().scale,
  }));
  check(granaryState.collected === '07' && granaryState.modelReady === 'true', '谷仓识别后没有点亮 07：' + JSON.stringify(granaryState));
  check(granaryState.hotspots.join(',') === 'pavilion,redglaze,figures,inscription,base', '谷仓热点不正确：' + JSON.stringify(granaryState.hotspots));
  const granaryDesigns = await granary.evaluate(() => window.__webAR.details.configs['07'].map((hotspot) => ({ id:hotspot.id, design:hotspot.design })));
  check(granaryDesigns.length === 5 && granaryDesigns.every((item) => item.design.includes('演绎')), '谷仓热点的设计依据缺少演绎声明：' + JSON.stringify(granaryDesigns));
  await granary.waitForFunction(() => window.__immersiveDebug().exhibitButtonVisible);
  await granary.click('#exhibit-intro');
  await granary.waitForFunction(() => document.querySelector('#exhibit-panel')?.classList.contains('is-visible'));
  const granaryExhibit = await granary.evaluate(() => ({
    points: [...document.querySelectorAll('.exhibit-point')].map((element) => element.dataset.exhibitPoint),
    cards: [...document.querySelectorAll('.exhibit-detail')].map((element) => element.dataset.exhibitDetail),
    title: document.querySelector('#exhibit-title').textContent,
    meta: document.querySelector('#exhibit-meta').textContent,
    note: document.querySelector('#exhibit-note').textContent,
    image: document.querySelector('#exhibit-image').getAttribute('src'),
  }));
  check(granaryExhibit.points.join(',') === 'pavilion,redglaze,figures,inscription,base'
    && granaryExhibit.cards.join(',') === 'pavilion,redglaze,figures,inscription,base'
    && granaryExhibit.title === '青花釉里红楼阁谷仓' && granaryExhibit.image === 'assets/renders/07_exhibit.webp'
    && granaryExhibit.note.includes('并非文物原状复原'),
    '谷仓的 2D 展品介绍不正确：' + JSON.stringify(granaryExhibit));
  await granary.screenshot({ path:`${artifacts}/immersive-granary-mobile.png` });
  report.checks.granary = { granaryState, granaryExhibit, granaryDesigns };
  await granaryContext.close();

  check(report.errors.length === 0,report.errors.join('\n'));
  console.log(JSON.stringify(report,null,2));
} catch (error) {
  report.failure = error.message;
  console.error(JSON.stringify(report,null,2));
  process.exitCode = 1;
} finally {
  writeFileSync(`${artifacts}/immersive-report.json`,JSON.stringify(report,null,2));
  await browser?.close();
  server.close();
}
