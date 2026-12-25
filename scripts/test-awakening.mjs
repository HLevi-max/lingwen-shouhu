import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './static-server.mjs';

const root = fileURLToPath(new URL(process.argv.includes('--root=dist')?'../dist/':'../',import.meta.url));
const artifacts = fileURLToPath(new URL('../artifacts/', import.meta.url));
mkdirSync(artifacts, { recursive:true });
const baseArgument = process.argv.find((argument) => argument.startsWith('--base='));
const { server, origin } = baseArgument
  ? { server:{ close(){} }, origin:baseArgument.slice(7).replace(/\/$/, '') }
  : await startStaticServer(root);
const report = { base:origin, stages:{}, checks:{}, errors:[] };
let browser;
const check = (condition, message) => { if (!condition) throw new Error(message); };
const debug = (page) => page.evaluate(() => window.__awakeningDebug?.());
const near = (a, b, tolerance = 0.00001) => Math.abs(a - b) <= tolerance;

function watch(page, label) {
  page.on('pageerror', (error) => report.errors.push(`${label}: ${error.message}`));
  page.on('response', (response) => { if (response.status() >= 400) report.errors.push(`${label}: HTTP ${response.status()} ${response.url()}`); });
  page.on('console', (message) => { if (message.type() === 'error') report.errors.push(`${label}: ${message.text()}`); });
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

async function recognizedPage(page, suffix = '') {
  await page.goto(`${origin}/ar.html?product=01${suffix}`);
  await page.waitForFunction(() => !!window.__webAR && !!window.__awakeningDebug);
  await page.click('#start-ar');
  await page.waitForFunction(() => window.__lastTargetFound === '01', undefined, { timeout:30000 });
  await page.waitForFunction(() => document.querySelector('#target-0')?.dataset.modelReady === 'true', undefined, { timeout:60000 });
  await page.waitForFunction(() => window.__awakeningDebug().state === 'playing');
  return page;
}

async function captureStage(page, id, seconds, assertion) {
  await page.evaluate((time) => window.__awakeningSeek(time), seconds);
  await page.waitForTimeout(180);
  const state = await debug(page);
  assertion(state);
  if (id === 'details') {
    report.checks.renderInfo = await page.evaluate(() => {
      const info = document.querySelector('a-scene').renderer.info.render;
      return { calls:info.calls, triangles:info.triangles, points:info.points, lines:info.lines };
    });
  }
  report.stages[id] = state;
  await page.screenshot({ path:`${artifacts}/awakening-${id}.png` });
}

try {
  browser = await chromium.launch({ headless:true, args:['--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport:{ width:390, height:844 }, deviceScaleFactor:1, isMobile:true, hasTouch:true });
  await fakeCamera(context, '01');
  const page = await context.newPage(); watch(page, 'awakening-full');
  await recognizedPage(page, '&motion=full');

  const initial = await debug(page);
  check(initial.duration === 12.6 && initial.audioPaused && !initial.soundEnabled, '完整动画时长或初始静音状态异常');
  check(!initial.hotspotsEnabled && initial.uiVisible, '仪式期间热点未隔离');
  const anchorPosition = [...initial.modelPosition];
  report.checks.initial = initial;

  // 声音只能由按钮手势开启；在开场阶段立即验证开关，避免结束后按钮隐藏。
  await page.click('#awakening-sound');
  await page.waitForFunction(() => !document.querySelector('#awakening-audio').paused);
  report.checks.soundOn = await debug(page);
  await page.click('#awakening-sound');
  check((await debug(page)).audioPaused, '关闭声效后音频仍在播放');

  await captureStage(page, 'scan', 0.9, (state) => {
    check(state.ringOpacity > 0.1 && state.motifsLit >= 2, `扫描光圈或云雷纹未点亮：${JSON.stringify(state)}`);
  });
  await captureStage(page, 'assemble', 3.1, (state) => {
    check(state.wireframeOpacity > 0.15 && state.productOpacity > 0 && state.particleCount === 72 && state.fragmentCount === 22, '线稿、碎片或粒子聚合未运行');
  });
  await captureStage(page, 'details', 5.2, (state) => {
    check(state.wingOpacity > 0.3 && state.tailOpacity > 0.3, '背鸟艺术化展翅或双尾流光未运行');
  });
  await captureStage(page, 'orbit', 8, (state) => {
    check(state.orbitDegrees > 90 && state.orbitDegrees < 360, `等效环绕角度异常：${state.orbitDegrees}`);
  });
  await captureStage(page, 'transform', 10.4, (state) => {
    check(state.flatOpacity > 0.8 && state.wireframeOpacity < 0.5, '线稿—扁平图形—产品过渡异常');
  });
  for (const state of Object.values(report.stages)) {
    check(state.targetPosition.every((value) => near(value, 0)), '识别锚点发生位移');
    check(state.modelPosition.every((value, index) => near(value, anchorPosition[index])), '仪式改变了模型锚定位置');
  }
  report.checks.anchorStable = true;

  await page.evaluate(() => window.__awakeningSeek(12.6));
  await page.waitForFunction(() => window.__awakeningDebug().state === 'ready');
  await page.waitForTimeout(500);
  check(await page.locator('#awakening-final').isVisible(), '结束后未出现标题与开始探索');
  check((await page.locator('#awakening-final h2').textContent()).replace(/\s/g, '') === '古老纹样，正在获得新的形态', '结束标题不正确');
  check((await debug(page)).productOpacity === 1, '结束后产品材质未恢复');
  await page.screenshot({ path:`${artifacts}/awakening-final.png` });

  // 主动重播后，不按 seek，实测完整 12.6 秒时间轴。
  await page.click('#awakening-replay-final');
  const replayStarted = Date.now();
  await page.waitForFunction(() => window.__awakeningDebug().state === 'ready', undefined, { timeout:20000 });
  const replayState = await debug(page);
  const wallSeconds = (Date.now() - replayStarted) / 1000;
  check(wallSeconds >= 10 && wallSeconds <= 16, `实际动画时长超出 10—15 秒附近的容许范围：${wallSeconds}`);
  report.checks.fullReplay = { wallSeconds, state:replayState };

  await page.click('#awakening-start');
  await page.waitForFunction(() => window.__arHotspotDebug().hotspots.some((item) => item.visible));
  let state = await debug(page);
  check(!state.uiVisible && state.hotspotsEnabled && state.productOpacity === 1, '开始探索后未恢复产品与热点');
  await page.click('[data-hotspot-id="bird"]');
  check((await page.locator('#detail-title').textContent()) === '背鸟', '仪式后背鸟热点不可用');
  await page.click('#detail-close');
  await page.waitForTimeout(500);
  // 现行设计：关闭细节说明即回到整体视角，"返回整体视角"按钮随之隐藏、可继续点击其他热点。
  check(await page.locator('#detail-panel').isHidden(), '关闭细节说明后细节面板未隐藏');
  check(await page.locator('#overall-view').isHidden(), '关闭细节说明后应回到整体视角并隐藏“返回整体视角”');
  check((await page.evaluate(() => window.__arHotspotDebug().selected)) === null, '关闭细节说明后仍有选中热点');
  await page.waitForTimeout(350);
  await page.screenshot({ path:`${artifacts}/awakening-hotspots-restored.png` });
  report.checks.hotspotsRestored = true;

  // 手动模拟一次丢失和重新识别；已完成仪式不得强制重播。
  await page.evaluate(() => document.querySelector('#target-0').dispatchEvent(new Event('targetLost')));
  await page.waitForFunction(() => window.__lastTargetFound === null, undefined, { timeout:5000 });
  await page.evaluate(() => document.querySelector('#target-0').dispatchEvent(new Event('targetFound')));
  await page.waitForFunction(() => window.__lastTargetFound === '01', undefined, { timeout:5000 });
  state = await debug(page);
  check(!state.uiVisible && state.state === 'idle' && state.playedProducts.includes('01'), '重新识别仍强制播放仪式');
  report.checks.reacquireDoesNotForce = state;

  await page.click('#awakening-replay');
  await page.waitForFunction(() => window.__awakeningDebug().state === 'playing' && window.__awakeningDebug().elapsed < 2);
  await page.click('#awakening-skip');
  state = await debug(page);
  check(!state.uiVisible && state.hotspotsEnabled && state.playedProducts.includes('01'), '跳过后未恢复探索状态');
  report.checks.replayAndSkip = true;

  // 运行中动态降级，保留静态产品和结束入口。
  await page.click('#awakening-replay');
  await page.evaluate(() => window.__awakeningDegrade());
  state = await debug(page);
  check(state.lowPower && state.duration === 1.6 && state.particleCount === 0, '动态性能降级未生效');
  await page.waitForFunction(() => window.__awakeningDebug().state === 'ready', undefined, { timeout:5000 });
  await page.click('#awakening-start');
  report.checks.dynamicFallback = true;
  await context.close();

  // 强制低性能路径：无粒子、无环绕，仅静态模型淡入。
  const lowContext = await browser.newContext({ viewport:{ width:375, height:812 }, deviceScaleFactor:1, isMobile:true, hasTouch:true });
  await fakeCamera(lowContext, '01');
  const lowPage = await lowContext.newPage(); watch(lowPage, 'awakening-low');
  await recognizedPage(lowPage, '&motion=low');
  state = await debug(lowPage);
  check(state.lowPower && state.duration === 1.6 && state.particleCount === 0 && state.fragmentCount === 0, '低性能模式仍创建动态效果');
  await lowPage.waitForFunction(() => window.__awakeningDebug().state === 'ready', undefined, { timeout:5000 });
  await lowPage.waitForTimeout(500);
  await lowPage.screenshot({ path:`${artifacts}/awakening-low-power.png` });
  await lowPage.click('#awakening-start');
  await lowPage.waitForFunction(() => window.__arHotspotDebug().hotspots.some((item) => item.visible));
  check(await lowPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '低性能手机布局横向溢出');
  const touchControls = await lowPage.locator('#awakening-replay').boundingBox();
  check(touchControls.height >= 44, '重播按钮触控区不足 44px');
  report.checks.lowPower = true;
  await lowContext.close();

  check(report.errors.length === 0, report.errors.join('\n'));
  console.log(JSON.stringify(report,null,2));
} catch (error) {
  report.failure = error.message;
  console.error(JSON.stringify(report,null,2));
  process.exitCode = 1;
} finally {
  writeFileSync(`${artifacts}/awakening-report.json`,JSON.stringify(report,null,2));
  await browser?.close();
  server.close();
}
