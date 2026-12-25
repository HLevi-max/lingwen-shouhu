import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './static-server.mjs';

// 细节热点验收（沉浸式单页口径）：
//   文案长度、AR 热点高亮与坐标同步、关闭细节说明后回到整体视角（现行设计）。

const root = fileURLToPath(new URL(process.argv.includes('--root=dist')?'../dist/':'../',import.meta.url));
const artifacts = fileURLToPath(new URL('../artifacts/', import.meta.url));
const hotspotData = JSON.parse(readFileSync(root+'assets/hotspots.json', 'utf8'));
const baseArgument = process.argv.find((argument) => argument.startsWith('--base='));
const { server, origin } = baseArgument
  ? { server:{ close(){} }, origin:baseArgument.slice(7).replace(/\/$/,'') }
  : await startStaticServer(root);
const report = { base:origin, product:{}, ar:{}, copyLengths:{}, performance:{}, errors:[] };
let browser;

// 现行文案区间：新版短展签与双面观察提示均应为 20—100 字。
const COPY_MIN = 20;
const COPY_MAX = 100;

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

function check(condition, message) { if (!condition) throw new Error(message); }
const state = (page) => page.evaluate(() => window.__arHotspotDebug());
const positionDistance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);

// Hotspots follow a rotating model. Tap their current touch coordinates instead
// of waiting for Playwright's stationary-element heuristic, which never settles.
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

/** 选一个当前落在手机视口内的可见热点。 */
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

try {
  for (const [product, hotspots] of Object.entries(hotspotData.products)) {
    for (const hotspot of hotspots) {
      const lengths = [Array.from(hotspot.knowledge).length, Array.from(hotspot.design).length];
      check(lengths.every((length) => length >= COPY_MIN && length <= COPY_MAX), `${hotspot.id} 文案长度不在 ${COPY_MIN}—${COPY_MAX} 字区间：${lengths.join('/')}`);
      report.copyLengths[`${product}-${hotspot.id}`] = { knowledge:lengths[0], design:lengths[1] };
    }
  }

  browser = await chromium.launch({ headless:true, args:['--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });

  for (const id of ['01','06','07']) {
    const arContext = await browser.newContext({ viewport:{ width:390, height:844 }, deviceScaleFactor:1, isMobile:true, hasTouch:true });
    await fakeCamera(arContext,id);
    const arPage = await arContext.newPage(); watch(arPage,`AR-hotspots-${id}`);
    await arPage.goto(`${origin}/?product=${id}`);
    await arPage.waitForFunction(() => !!window.__webAR);
    await arPage.click('#start-ar');
    await arPage.waitForFunction((expected) => window.__lastTargetFound === expected,id,{ timeout:60000 });
    await arPage.waitForFunction((expected) => document.querySelector(`#target-${Number(expected)-1}`)?.dataset.modelReady === 'true',id,{ timeout:180000 });
    if (await arPage.locator('#awakening-ui').isVisible()) await arPage.click('#awakening-skip');
    await arPage.waitForFunction(() => window.__arHotspotDebug().hotspots.some((item) => item.visible), undefined, { timeout:30000 });
    const before = await state(arPage);
    const first = id === '01' ? 'bird' : id === '06' ? 'object-06-0' : await pickHotspot(arPage);
    const frameSample = id === '01' ? arPage.evaluate(() => new Promise((resolve) => { let frames=0; const started=performance.now(); const sample=(now) => { frames++; if(now-started>=1000) resolve(Math.round(frames*1000/(now-started))); else requestAnimationFrame(sample); }; requestAnimationFrame(sample); })) : null;
    await tapHotspot(arPage, first);
    await arPage.waitForTimeout(1000);
    const focused = await state(arPage);
    check(focused.selected === first && focused.highlightedMeshes > 0,`${first} 未高亮对应模型节点`);
    if (id === '01') check(focused.highlightMode === 'halo' && focused.haloVisible,'单网格模型未显示表面定位光圈');
    check(focused.scale > before.scale * 1.2,`${first} AR 未适度放大`);
    check(focused.hotspots.every((item) => Number.isFinite(item.x) && Number.isFinite(item.y)),`${first} 热点投影坐标无效`);
    check(await arPage.evaluate(() => innerWidth === 390 && document.documentElement.scrollWidth <= 390),'AR 手机视口被热点撑宽');
    if (frameSample) report.performance.ar01 = { fps:await frameSample, ...(await arPage.evaluate(() => { const resources=performance.getEntriesByType('resource'); return { requests:resources.length, encodedBytes:resources.reduce((sum,item) => sum+(item.encodedBodySize||0),0) }; })) };
    const arTouch = await arPage.locator(`[data-hotspot-id="${first}"]`).boundingBox();
    check(arTouch.width + 0.01 >= 48 && arTouch.height + 0.01 >= 48,`AR 热点触控区小于 48 px：${JSON.stringify(arTouch)}`);
    await arPage.screenshot({ path:`${artifacts}/ar-hotspot-${first}.png` });

    // 现行设计：关闭细节说明即回到整体视角，"返回整体视角"按钮随之隐藏。
    await arPage.click('#detail-close');
    await arPage.waitForTimeout(400);
    check(await arPage.locator('#detail-panel').isHidden() && await arPage.locator('#overall-view').isHidden(),'AR 关闭说明后未回到整体视角');
    check((await state(arPage)).selected === null,'AR 关闭说明后仍有选中热点');

    if (id === '01') {
      await arPage.waitForTimeout(900);
      const tailsBefore = (await state(arPage)).hotspots.find((item) => item.id === 'tails');
      await tapHotspot(arPage, 'tails'); await arPage.waitForTimeout(1000);
      const tails = await state(arPage);
      const tailsAfter = tails.hotspots.find((item) => item.id === 'tails');
      check(tails.selected === 'tails' && tails.highlightedMeshes > 0 && tails.haloVisible,'双尾 AR 表面光圈高亮失败');
      check(positionDistance(tailsBefore,tailsAfter) > 1,'模型姿态变化后热点坐标未同步');
      await arPage.screenshot({ path:`${artifacts}/ar-hotspot-tails.png` });
      await arPage.click('[data-choice-id="leiwen"]'); await arPage.waitForTimeout(900);
      const cloud = await state(arPage);
      check(cloud.selected === 'leiwen' && cloud.highlightedMeshes > 0 && cloud.haloVisible,'云雷纹 AR 表面光圈高亮失败');
      check((await arPage.locator('#detail-source').textContent()) === '展品外观','虎身纹饰标识缺失');
      await arPage.screenshot({ path:`${artifacts}/ar-hotspot-leiwen.png` });
      await arPage.click('#detail-panel [data-reset-view]'); await arPage.waitForTimeout(900);
      const arReset = await state(arPage);
      check(arReset.selected === null && Math.abs(arReset.scale-before.scale) < 0.0001,'AR 返回整体视角失败');
      report.ar['01'] = { bird:focused, tails, cloud, reset:arReset, coordinateSync:true };
    } else if (id === '06') {
      check((await state(arPage)).selected === null,'雪球返回整体失败');
      report.ar['06'] = { snow:focused };
    } else {
      const granary = await arPage.evaluate(() => window.__arHotspotDebug().hotspots.map((item) => item.id));
      check(granary.join(',') === 'pavilion,redglaze,figures,inscription,base','谷仓热点不正确：'+granary.join(','));
      const design = await arPage.evaluate(() => window.__webAR.details.configs['07'].map((hotspot) => hotspot.design));
      check(design.every((text) => text.includes('演绎')),'谷仓热点的设计依据缺少演绎声明');
      report.ar['07'] = { hotspot:first, focused, granary, designDisclaimer:true };
    }
    await arContext.close();
  }
  if (report.errors.length) throw new Error(report.errors.join('\n'));
  console.log(JSON.stringify(report,null,2));
} catch (error) {
  report.failure = error.message;
  console.error(JSON.stringify(report,null,2));
  process.exitCode = 1;
} finally {
  writeFileSync(`${artifacts}/hotspot-report.json`,JSON.stringify(report,null,2));
  await browser?.close();
  server.close();
}
