import { chromium } from 'playwright';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './static-server.mjs';

// 浏览器级冒烟验收（沉浸式单页口径）：
//   同一 URL 下 8 款小卡逐一识别、模型定位正确、加载后不再发生文档跳转、不弹出新窗口；
//   375 / 390 / 768 / 1440 四档视口均正常渲染。

const root = fileURLToPath(new URL(process.argv.includes('--root=dist')?'../dist/':'../',import.meta.url));
const artifacts = fileURLToPath(new URL('../artifacts/', import.meta.url));
mkdirSync(artifacts, { recursive:true });
const baseArgument = process.argv.find((argument) => argument.startsWith('--base='));
const { server, origin } = baseArgument
  ? { server:{ close(){} }, origin:baseArgument.slice(7).replace(/\/$/, '') }
  : await startStaticServer(root);
const products = JSON.parse(readFileSync(`${root}assets/products.json`, 'utf8'));
const report = { base:origin, pages:[], imageTracking:[], viewports:[], navigation:[], popups:[], checks:[], errors:[] };
let browser;

function watch(page, label) {
  page.on('pageerror', (error) => report.errors.push(`${label}: ${error.message}`));
  page.on('response', (response) => { if (response.status() >= 400) report.errors.push(`${label}: HTTP ${response.status()} ${response.url()}`); });
  page.on('console', (message) => { if (message.type() === 'error') report.errors.push(`${label}: console ${message.text()}`); });
  page.on('popup', () => report.popups.push(label));
}

// 模拟相机：按实物小卡的取景清晰度给帧（打印稿 1240×1748，图案区约 225px）。
// 旧脚本用 510px 宽的缩略取景，会让 04 款误判成 02 款，属模拟失真而非素材混淆。
async function fakeCamera(context, id) {
  await context.addInitScript((targetId) => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080; canvas.height = 1620;
    const context2d = canvas.getContext('2d');
    const image = new Image();
    image.src = `assets/cards/${targetId}.webp`;
    const draw = () => {
      context2d.fillStyle = '#d5d0c4'; context2d.fillRect(0, 0, 1080, 1620);
      if (image.complete && image.naturalWidth) {
        const width = 960, height = Math.round(width * image.naturalHeight / image.naturalWidth);
        context2d.drawImage(image, (1080 - width) / 2, (1620 - height) / 2, width, height);
      }
    };
    image.onload = draw;
    setInterval(draw, 100);
    navigator.mediaDevices.getUserMedia = async () => { draw(); return canvas.captureStream(15); };
  }, id);
}

try {
  browser = await chromium.launch({ headless:true, args:['--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport:{ width:390, height:844 }, deviceScaleFactor:1, isMobile:true, hasTouch:true });
  const page = await context.newPage();
  watch(page, 'immersive');
  page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) report.navigation.push(frame.url()); });

  // 1) 同一 URL 下逐款检查初始卡片与文案。
  for (const product of products) {
    await page.goto(`${origin}/?product=${product.id}`);
    await page.waitForFunction(() => window.__immersiveReady === true, undefined, { timeout:60000 });
    const data = await page.evaluate(() => ({
      title: document.title,
      card: document.querySelector('#ar-card-preview').getAttribute('src'),
      cardName: document.querySelector('#ar-card-name').textContent,
      header: document.querySelector('#ar-header-product').textContent,
      modelCount: document.querySelectorAll('a-gltf-model').length,
    }));
    if (data.card !== `assets/cards/${product.id}.webp`) throw new Error(`${product.id} 款初始卡片不对：${data.card}`);
    if (data.cardName !== `${product.id} · ${product.name}`) throw new Error(`${product.id} 款卡片名称不对：${data.cardName}`);
    if (data.modelCount !== products.length) throw new Error(`模型数量不对：${data.modelCount}`);
    report.pages.push({ id:product.id, ...data });
  }
  report.checks.push(`8 款初始卡片与文案正确（${products.length} 款）`);

  // 2) 四档视口渲染。
  for (const viewport of [{ width:375, height:812 }, { width:390, height:844 }, { width:768, height:1024 }, { width:1440, height:1000 }]) {
    await page.setViewportSize(viewport);
    await page.goto(`${origin}/?product=01`);
    await page.waitForFunction(() => window.__immersiveReady === true, undefined, { timeout:60000 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    if (overflow) throw new Error(`${viewport.width} 宽度出现横向溢出`);
    await page.screenshot({ path:`${artifacts}/browser-viewport-${viewport.width}.png` });
    report.viewports.push({ ...viewport, overflow });
  }
  report.checks.push('375/390/768/1440 四档视口无横向溢出');

  // 3) 触控区抽样：底部导航按钮均不小于 44px。
  await page.setViewportSize({ width:390, height:844 });
  await page.goto(`${origin}/?product=01`);
  await page.waitForFunction(() => window.__immersiveReady === true, undefined, { timeout:60000 });
  const touchTargets = await page.locator('.immersive-bottom-nav button').evaluateAll((nodes) => nodes.map((node) => {
    const rect = node.getBoundingClientRect();
    return { label:node.textContent.trim(), width:rect.width, height:rect.height };
  }));
  if (touchTargets.some((item) => item.width < 44 || item.height < 44)) throw new Error(`底部导航触控区不足 44px：${JSON.stringify(touchTargets)}`);
  report.checks.push(`底部导航触控区均不小于 44px（${touchTargets.length} 个按钮）`);
  await context.close();

  // 4) 逐款 AR 识别：识别正确、模型可见且坐标有限、加载后不再发生文档跳转。
  for (const product of products) {
    const arContext = await browser.newContext({ viewport:{ width:390, height:844 }, deviceScaleFactor:1, isMobile:true, hasTouch:true });
    await fakeCamera(arContext, product.id);
    const arPage = await arContext.newPage();
    watch(arPage, `AR-${product.id}`);
    const navigations = [];
    arPage.on('framenavigated', (frame) => { if (frame === arPage.mainFrame()) navigations.push(frame.url()); });
    try {
      await arPage.goto(`${origin}/?product=${product.id}`);
      await arPage.waitForFunction(() => !!window.__webAR);
      await arPage.click('#start-ar');
      await arPage.waitForFunction((expected) => window.__lastTargetFound === expected, product.id, { timeout:60000 });
      await arPage.waitForFunction((expected) => document.querySelector(`#target-${Number(expected) - 1}`)?.dataset.modelReady === 'true', product.id, { timeout:180000 });
      const transform = await arPage.evaluate((index) => {
        const target = document.querySelector(`#target-${index}`).object3D;
        const model = document.querySelectorAll('a-gltf-model')[index].object3D;
        return { targetVisible:target.visible, modelVisible:model.visible, modelScale:model.scale.toArray(), modelPosition:model.position.toArray() };
      }, Number(product.id) - 1);
      if (!transform.targetVisible || !transform.modelVisible) throw new Error(`模型或目标不可见 ${product.id}`);
      if ([...transform.modelScale, ...transform.modelPosition].some((value) => !Number.isFinite(value))) throw new Error(`模型坐标异常 ${product.id}`);
      // 同一文档内的 history.replaceState 会再次触发 framenavigated（URL 不变），
      // 因此只要求不跳到别的地址，页面地址必须始终保持一致。
      const stray = navigations.filter((url) => url !== navigations[0]);
      if (stray.length) throw new Error(`加载后跳转到别的地址：${stray.join(' | ')}`);
      if (await arPage.evaluate(() => location.href) !== navigations[0]) throw new Error('加载后地址发生变化');
      report.imageTracking.push({ id:product.id, passed:true, transform });
      if (product.id === '01') await arPage.screenshot({ path:`${artifacts}/browser-ar-recognized-01.png` });
    } catch (error) {
      report.imageTracking.push({ id:product.id, passed:false, error:error.message });
      await arPage.screenshot({ path:`${artifacts}/browser-ar-failed-${product.id}.png` });
    }
    await arContext.close();
  }
  if (report.imageTracking.some((item) => !item.passed)) throw new Error('至少一款小卡的模拟图像识别未通过：' + JSON.stringify(report.imageTracking.filter((item) => !item.passed)));
  if (report.popups.length) throw new Error(`出现了新窗口：${report.popups.join(', ')}`);
  report.checks.push('8 款小卡全部识别成功且无新窗口');

  if (report.errors.length) throw new Error(`浏览器错误：\n${report.errors.join('\n')}`);
  console.log(JSON.stringify(report, null, 2));
} catch (error) {
  report.failure = error.message;
  console.error(JSON.stringify(report, null, 2));
  process.exitCode = 1;
} finally {
  writeFileSync(`${artifacts}/browser-report.json`, JSON.stringify(report, null, 2));
  await browser?.close();
  server.close();
}
