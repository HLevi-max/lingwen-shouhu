import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './static-server.mjs';

// 针对已修复缺陷的回归验收：
//   #1 模型载入失败后必须留下可达的重试路径，并能真正恢复到识别状态，且不得自动重试成死循环；
//   #2 关闭细节说明即回到整体视角（现行设计），断言与实现保持一致；
//   #3 细节面板不在栈顶时关闭不得留下幽灵条目、手势不得被锁死；
//   #5 AR 纪念卡的收集总数必须与图鉴口径一致（7 款）。

const rootArgument = process.argv.find((argument) => argument.startsWith('--root='));
const root = rootArgument ? rootArgument.slice(7).replace(/\/$/, '') : fileURLToPath(new URL('../', import.meta.url));
const artifacts = fileURLToPath(new URL('../artifacts/', import.meta.url));
mkdirSync(artifacts, { recursive:true });
const baseArgument = process.argv.find((argument) => argument.startsWith('--base='));
const { server, origin } = baseArgument
  ? { server:{ close(){} }, origin:baseArgument.slice(7).replace(/\/$/, '') }
  : await startStaticServer(root);
const report = { base:origin, checks:{}, errors:[] };
let browser;

function check(condition, message) { if (!condition) throw new Error(message); }
const debug = (page) => page.evaluate(() => window.__immersiveDebug());

// 故意中断谷仓模型的阶段里，请求失败属于预期，不计入错误。
let expectNetworkFailure = true;
function watch(page, label) {
  page.on('pageerror', (error) => report.errors.push(`${label}: ${error.message}`));
  page.on('response', (response) => {
    const expected = expectNetworkFailure && response.url().includes('07_granary.glb');
    if (response.status() >= 400 && !expected) report.errors.push(`${label}: HTTP ${response.status()} ${response.url()}`);
  });
  page.on('console', (message) => {
    const expected = expectNetworkFailure && message.text().includes('ERR_FAILED');
    if (message.type() === 'error' && !expected) report.errors.push(`${label}: ${message.text()}`);
  });
}

async function fakeCamera(context, id) {
  await context.addInitScript((targetId) => {
    const canvas = document.createElement('canvas'); canvas.width = 720; canvas.height = 1080;
    const drawing = canvas.getContext('2d'); const image = new Image(); image.src = `assets/cards/${targetId}.webp`;
    const draw = () => {
      drawing.fillStyle = '#d5d0c4'; drawing.fillRect(0,0,720,1080);
      if (image.complete && image.naturalWidth) {
        const width = 510, height = Math.round(width * image.naturalHeight / image.naturalWidth);
        drawing.drawImage(image,105,(1080-height)/2,width,height);
      }
    };
    image.onload = draw; setInterval(draw,100);
    navigator.mediaDevices.getUserMedia = async () => { draw(); return canvas.captureStream(15); };
  }, id);
}

// 记录纪念卡上写下的文字，用于核对收集总数口径。
async function captureCanvasText(context) {
  await context.addInitScript(() => {
    window.__canvasText = [];
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, ...rest) {
      try { window.__canvasText.push(String(text)); } catch { /* ignore */ }
      return original.call(this, text, ...rest);
    };
  });
}

async function tapHotspot(page, id) {
  const selector = `[data-hotspot-id="${id}"]`;
  await page.waitForFunction((target) => {
    const element = document.querySelector(target);
    if (!element || element.hidden) return false;
    const rect = element.getBoundingClientRect();
    return rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
  }, selector, { timeout:20000 });
  const point = await page.locator(selector).evaluate((element) => {
    const rect = element.getBoundingClientRect();
    return { x:rect.left + rect.width / 2, y:rect.top + rect.height / 2 };
  });
  await page.touchscreen.tap(point.x, point.y);
}

/** 选一个当前真正落在手机视口内的热点。 */
async function pickHotspot(page) {
  await page.waitForFunction(() => window.__arHotspotDebug().hotspots.some((item) => item.visible), undefined, { timeout:30000 });
  const candidates = await page.evaluate(() => window.__arHotspotDebug().hotspots.filter((item) => item.visible).map((item) => item.id));
  for (const id of candidates) {
    const usable = await page.evaluate((target) => {
      const element = document.querySelector(`[data-hotspot-id="${target}"]`);
      if (!element || element.hidden) return false;
      const rect = element.getBoundingClientRect();
      return rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight;
    }, id);
    if (usable) return id;
  }
  throw new Error(`没有落在视口内的可点击热点：${candidates.join(',')}`);
}

/** 等到唤醒仪式结束（跳过或已进入可探索状态）。 */
async function settleAwakening(page) {
  await page.waitForFunction(() => window.__awakeningDebug().state !== 'idle' || window.__arHotspotDebug().hotspots.length > 0, undefined, { timeout:60000 });
  const state = await page.evaluate(() => window.__awakeningDebug().state);
  if (state === 'playing') await page.click('#awakening-skip');
  else if (state === 'ready' && await page.locator('#awakening-final').isVisible()) await page.click('#awakening-start');
  await page.waitForFunction(() => window.__arHotspotDebug().hotspots.some((item) => item.visible), undefined, { timeout:30000 });
}

try {
  browser = await chromium.launch({ headless:true, args:['--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });

  // ============ #1 模型载入失败与恢复 ============
  const failContext = await browser.newContext({ viewport:{ width:390, height:844 }, deviceScaleFactor:1, isMobile:true, hasTouch:true });
  await fakeCamera(failContext, '07');
  const failPage = await failContext.newPage(); watch(failPage, 'regression-07');
  let granaryRequests = 0;
  failPage.on('request', (request) => { if (request.url().includes('07_granary.glb')) granaryRequests++; });
  await failPage.route('**/07_granary.glb', (route) => route.abort('failed'));
  await failPage.goto(`${origin}/?product=07`);
  await failPage.waitForFunction(() => window.__immersiveReady && window.__narrationDebug);
  await failPage.click('#start-ar');

  await failPage.waitForFunction(() => !document.querySelector('#retry-model').hidden, undefined, { timeout:120000 });
  const failure = await failPage.evaluate(() => ({
    errorVisible: !document.querySelector('#immersive-error').hidden,
    retryVisible: !document.querySelector('#retry-model').hidden,
    retryText: document.querySelector('#retry-model').textContent,
    status: document.querySelector('#scan-status').textContent,
    modelReady: document.querySelector('#target-6')?.dataset.modelReady || null,
    hasSrc: Boolean(document.querySelector('#model-07').getAttribute('src')),
  }));
  check(failure.errorVisible && failure.retryVisible, '模型失败后没有留下重试入口：' + JSON.stringify(failure));
  check(failure.hasSrc === false, '模型失败后仍保留失败的 src，重试会被跳过：' + JSON.stringify(failure));
  check(failure.status.includes('失败'), '模型失败后没有提示文案：' + failure.status);
  check(granaryRequests === 1, '模型失败后不应该反复请求：' + granaryRequests);

  // 关闭错误面板后，重试入口必须依然可达。
  await failPage.click('#error-dismiss');
  await failPage.waitForTimeout(250);
  check(await failPage.locator('#immersive-error').isHidden(), '错误面板没有关闭');
  check(await failPage.locator('#retry-model').isVisible(), '关闭错误面板后重试入口消失');

  // 重新扫描小卡不得被候选状态挡住，也不得触发自动重试死循环。
  await failPage.evaluate(() => document.querySelector('#target-6').dispatchEvent(new CustomEvent('targetFound')));
  await failPage.waitForTimeout(900);
  const afterRescan = await failPage.evaluate(() => ({
    status: document.querySelector('#scan-status').textContent,
    stableIndex: window.__webAR.getStableIndex(),
  }));
  check(granaryRequests === 1, '重新扫描后不应该自动重试模型：' + granaryRequests);
  check(afterRescan.status.includes('失败'), '重新扫描后没有停留在失败提示：' + afterRescan.status);
  check(afterRescan.stableIndex < 0, '模型未就绪时不应进入识别状态：' + afterRescan.stableIndex);

  // 恢复网络后重试：模型应重新载入并恢复到识别状态。
  await failPage.unroute('**/07_granary.glb');
  expectNetworkFailure = false;
  await failPage.click('#retry-model');
  await failPage.waitForFunction(() => document.querySelector('#target-6')?.dataset.modelReady === 'true', undefined, { timeout:180000 });
  await failPage.waitForFunction(() => window.__lastTargetFound === '07', undefined, { timeout:30000 });
  const recovered = await failPage.evaluate(() => ({
    found: window.__lastTargetFound,
    header: document.querySelector('#ar-header-product').textContent,
    stableIndex: window.__webAR.getStableIndex(),
    retryHidden: document.querySelector('#retry-model').hidden,
    errorHidden: document.querySelector('#immersive-error').hidden,
    status: document.querySelector('#scan-status').textContent,
  }));
  check(recovered.found === '07' && recovered.stableIndex === 6 && recovered.header.includes('07'),
    '重试后没有恢复到识别状态：' + JSON.stringify(recovered));
  check(recovered.retryHidden, '模型恢复后重试入口没有收起');
  check(recovered.errorHidden, '模型恢复后错误面板仍然显示');
  check(granaryRequests === 2, '重试应只新增一次模型请求：' + granaryRequests);
  report.checks.modelFailure = { failure, afterRescan, recovered, granaryRequests };
  await failPage.screenshot({ path:`${artifacts}/regression-model-recovered.png` });
  await failContext.close();

  // ============ #2 / #3 / #5 界面状态与纪念卡 ============
  const context = await browser.newContext({ viewport:{ width:390, height:844 }, deviceScaleFactor:1, isMobile:true, hasTouch:true });
  await fakeCamera(context, '01');
  await captureCanvasText(context);
  const page = await context.newPage(); watch(page, 'regression-01');
  await page.goto(`${origin}/?product=01`);
  await page.waitForFunction(() => window.__immersiveReady && window.__narrationDebug);
  await page.click('#start-ar');
  await page.waitForFunction(() => window.__lastTargetFound === '01', undefined, { timeout:60000 });
  await page.waitForFunction(() => document.querySelector('#target-0')?.dataset.modelReady === 'true', undefined, { timeout:60000 });
  await settleAwakening(page);
  const hotspot = await pickHotspot(page);

  // —— #2 关闭细节说明即回到整体视角 ——
  await tapHotspot(page, hotspot);
  await page.waitForTimeout(700);
  check((await debug(page)).panels.stack.join(',') === 'detail-panel', '热点说明没有进入面板栈');
  await page.click('#detail-close');
  await page.waitForTimeout(700);
  const detailClosed = await page.evaluate(() => ({
    panelHidden: document.querySelector('#detail-panel').hidden,
    overallHidden: document.querySelector('#overall-view').hidden,
    selected: window.__arHotspotDebug().selected,
    stack: window.__immersiveDebug().panels.stack.join(','),
  }));
  check(detailClosed.panelHidden && detailClosed.overallHidden && detailClosed.selected === null && detailClosed.stack === '',
    '关闭细节说明后没有回到整体视角：' + JSON.stringify(detailClosed));
  report.checks.detailClose = detailClosed;

  // —— #3 细节面板不在栈顶时关闭，不得留下幽灵条目 ——
  await tapHotspot(page, hotspot);
  await page.waitForTimeout(700);
  await page.evaluate(() => document.querySelector('[data-open-panel="collection-panel"]').click());
  await page.waitForFunction(() => window.__immersiveDebug().panels.stack.join(',') === 'detail-panel,collection-panel');
  // 目标丢失会触发细节面板被隐藏，此时细节面板并不在栈顶。
  await page.evaluate(() => document.querySelector('#target-0').dispatchEvent(new CustomEvent('targetLost')));
  await page.waitForTimeout(1800);
  const afterLoss = await debug(page);
  check(afterLoss.panels.stack.join(',') === 'collection-panel',
    '细节面板在非栈顶关闭后留下幽灵条目：' + afterLoss.panels.stack.join(','));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  const afterClose = await debug(page);
  check(afterClose.panels.stack.length === 0, '关闭图鉴后仍残留面板条目：' + afterClose.panels.stack.join(','));
  check(afterClose.panels.depth === 0, '面板深度没有归零：' + afterClose.panels.depth);
  // 重新识别后场景恢复交互，手势不得被面板栈锁死。
  await page.evaluate(() => document.querySelector('#target-0').dispatchEvent(new CustomEvent('targetFound')));
  await page.waitForTimeout(1400);
  const restored = await debug(page);
  check(restored.stableIndex === 0, '重新识别后没有恢复当前展品：' + restored.stableIndex);
  check(restored.gestures.enabled, '面板全部关闭后手势仍被锁死');
  report.checks.panelStack = { afterLoss:afterLoss.panels.stack, afterClose:afterClose.panels.stack, gestures:restored.gestures.enabled };

  // —— #5 纪念卡的收集总数口径 ——
  await settleAwakening(page);
  await page.evaluate(() => { window.__canvasText = []; });
  await page.evaluate(() => document.querySelector('[data-open-panel="photo-panel"]').click());
  await page.waitForFunction(() => document.querySelector('#photo-panel')?.classList.contains('is-visible'));
  await page.click('#capture-photo');
  await page.waitForFunction(() => document.querySelector('#photo-preview-panel')?.classList.contains('is-visible'), undefined, { timeout:20000 });
  const texts = await page.evaluate(() => window.__canvasText);
  const countLine = texts.find((text) => text.includes('已收集'));
  check(Boolean(countLine), '纪念卡上没有写出收集进度：' + JSON.stringify(texts));
  check(countLine.includes('／8'), '纪念卡的收集总数不是 8：' + countLine);
  check(!texts.some((text) => text.includes('／6')), '纪念卡仍在打印旧总数 6：' + JSON.stringify(texts));
  await page.screenshot({ path:`${artifacts}/regression-photo-preview.png` });
  report.checks.photoCount = countLine;
  await context.close();

  // ============ #4 唤醒自然播完后小卡离开画面，收尾入口不得消失 ============
  const lossContext = await browser.newContext({ viewport:{ width:390, height:844 }, deviceScaleFactor:1, isMobile:true, hasTouch:true });
  await fakeCamera(lossContext, '01');
  const lossPage = await lossContext.newPage(); watch(lossPage, 'regression-awakening-loss');
  await lossPage.goto(`${origin}/?product=01`);
  await lossPage.waitForFunction(() => window.__immersiveReady);
  await lossPage.click('#start-ar');
  await lossPage.waitForFunction(() => window.__lastTargetFound === '01', undefined, { timeout:60000 });
  await lossPage.waitForFunction(() => document.querySelector('#target-0')?.dataset.modelReady === 'true', undefined, { timeout:60000 });
  await lossPage.waitForFunction(() => window.__awakeningDebug().state === 'playing', undefined, { timeout:30000 });
  await lossPage.evaluate(() => window.__awakeningSeek(12.6));
  await lossPage.waitForFunction(() => window.__awakeningDebug().state === 'ready');
  check(await lossPage.locator('#awakening-final').isVisible(), '唤醒结束后没有出现收尾界面');
  // 小卡离开画面超过 0.9 秒（触发目标清除）。
  await lossPage.evaluate(() => document.querySelector('#target-0').dispatchEvent(new CustomEvent('targetLost')));
  await lossPage.waitForTimeout(1600);
  const afterAwakeLoss = await lossPage.evaluate(() => ({
    state: window.__awakeningDebug().state,
    finalVisible: !document.querySelector('#awakening-final').hidden,
    exhibitButton: window.__immersiveDebug().exhibitButtonVisible,
  }));
  check(afterAwakeLoss.finalVisible, '唤醒结束后小卡离开画面，收尾界面被静默关闭：' + JSON.stringify(afterAwakeLoss));
  // 收尾界面仍在，用户才能进入探索状态，不必重播 13 秒仪式。
  await lossPage.click('#awakening-start');
  await lossPage.waitForFunction(() => window.__awakeningDebug().state === 'idle');
  // 重新识别后 2D 展品介绍入口必须回来。
  await lossPage.evaluate(() => document.querySelector('#target-0').dispatchEvent(new CustomEvent('targetFound')));
  await lossPage.waitForFunction(() => window.__immersiveDebug().exhibitButtonVisible === true, undefined, { timeout:20000 });
  report.checks.awakeningLoss = afterAwakeLoss;
  await lossContext.close();

  // ============ #6 集齐后刷新仍要能拿到证书 ============
  const certContext = await browser.newContext({ viewport:{ width:390, height:844 }, deviceScaleFactor:1, isMobile:true, hasTouch:true });
  await certContext.addInitScript(() => {
    localStorage.setItem('ganbo-collection-v2', JSON.stringify({
      collected:['01','02','03','04','05','06','07','08'], certified:true, certificateId:'TB8-20261220-ABCDE',
    }));
  });
  const certPage = await certContext.newPage(); watch(certPage, 'regression-certificate');
  await certPage.goto(`${origin}/?product=01`);
  await certPage.waitForFunction(() => window.__immersiveReady);
  const certState = await certPage.evaluate(() => ({
    idText: document.querySelector('#certificate-id').textContent,
    progress: document.querySelector('#collection-progress').textContent,
    stored: JSON.parse(localStorage.getItem('ganbo-collection-v2') || '{}').certificateId,
  }));
  check(certState.progress === '已点亮 8／8', '刷新后图鉴进度不正确：' + certState.progress);
  check(certState.idText.includes('TB8-20261220-ABCDE'), '刷新后证书编号没有恢复：' + JSON.stringify(certState));
  // 未开相机时权限遮罩会盖住顶部按钮，走权限页里的"先查看本机图鉴"入口。
  await certPage.click('#permission-collection');
  await certPage.waitForFunction(() => document.querySelector('#collection-panel')?.classList.contains('is-visible'));
  check(await certPage.locator('#collection-certificate').isVisible(), '刷新后图鉴里没有可打开证书的入口');
  await certPage.click('#collection-certificate');
  await certPage.waitForFunction(() => document.querySelector('#certificate-panel')?.classList.contains('is-visible'), undefined, { timeout:10000 });
  const opened = await certPage.evaluate(() => ({
    idText: document.querySelector('#certificate-id').textContent,
    stack: window.__immersiveDebug().panels.stack.join(','),
  }));
  check(opened.idText.includes('TB8-20261220-ABCDE'), '证书面板里的编号不正确：' + opened.idText);
  report.checks.certificate = { certState, opened };
  await certContext.close();

  check(report.errors.length === 0, report.errors.join('\n'));
  console.log(JSON.stringify(report,null,2));
} catch (error) {
  report.failure = error.message;
  console.error(JSON.stringify(report,null,2));
  process.exitCode = 1;
} finally {
  writeFileSync(`${artifacts}/regression-report.json`,JSON.stringify(report,null,2));
  await browser?.close();
  server.close();
}
