import { chromium } from 'playwright';
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './static-server.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const artifacts = fileURLToPath(new URL('../artifacts/', import.meta.url));
mkdirSync(artifacts, { recursive:true });
const baseArgument = process.argv.find((argument) => argument.startsWith('--base='));
const { server, origin } = baseArgument
  ? { server:{ close(){} }, origin:baseArgument.slice(7).replace(/\/$/, '') }
  : await startStaticServer(root);
const report = { base:origin, checks:{}, errors:[] };
const check = (condition, message) => { if (!condition) throw new Error(message); };
let browser;

function watch(page, label) {
  page.on('pageerror', (error) => report.errors.push(`${label}: ${error.message}`));
  page.on('response', (response) => { if (response.status() >= 400) report.errors.push(`${label}: HTTP ${response.status()} ${response.url()}`); });
  page.on('console', (message) => { if (message.type() === 'error') report.errors.push(`${label}: ${message.text()}`); });
}

async function fakeCamera(context) {
  await context.addInitScript(() => {
    const canvas = document.createElement('canvas'); canvas.width = 720; canvas.height = 1080;
    const drawing = canvas.getContext('2d'); const image = new Image(); image.src = 'assets/cards/01.webp';
    const draw = () => {
      drawing.fillStyle = '#d5d0c4'; drawing.fillRect(0,0,720,1080);
      if (image.complete && image.naturalWidth) {
        const width = 510, height = Math.round(width * image.naturalHeight / image.naturalWidth);
        drawing.drawImage(image,105,(1080-height)/2,width,height);
      }
    };
    image.onload = draw; setInterval(draw,100);
    navigator.mediaDevices.getUserMedia = async () => { draw(); return canvas.captureStream(15); };
  });
}

async function noOverflow(page, label) {
  const dimensions = await page.evaluate(() => ({ viewport:innerWidth, page:document.documentElement.scrollWidth }));
  check(dimensions.page <= dimensions.viewport, `${label} 横向溢出：${JSON.stringify(dimensions)}`);
  return dimensions;
}

try {
  browser = await chromium.launch({ headless:true, args:['--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist'] });
  const context = await browser.newContext({ viewport:{ width:390, height:844 }, deviceScaleFactor:1, isMobile:true, hasTouch:true, acceptDownloads:true });
  await fakeCamera(context);
  const page = await context.newPage(); watch(page, 'lab-mobile');
  await page.goto(`${origin}/lab.html`);
  await page.waitForFunction(() => !!window.__patternLab);
  let state = await page.evaluate(() => window.__patternLab.state());
  check(state.gene === '背鸟轮廓＋云雷纹＋青铜绿' && state.dirty, '默认设计基因不正确');
  check(await page.locator('[data-outline]').count() === 3 && await page.locator('[data-pattern]').count() === 3 && await page.locator('[data-palette]').count() === 3, '限定素材数量不正确');
  report.checks.combinations = 27;
  const initialBadge = await page.evaluate(() => window.__patternLab.badge());
  await page.click('[data-outline="tails"]');
  await page.click('[data-pattern="cloud"]');
  await page.click('[data-palette="relic"]');
  state = await page.evaluate(() => window.__patternLab.state());
  check(state.gene === '双尾轮廓＋双尾卷云＋旧金青铜', '三步选择未实时同步设计基因');
  check((await page.evaluate(() => window.__patternLab.badge())) !== initialBadge, '选择后徽章 SVG 未更新');
  for (const product of ['figurine','share','mug']) {
    await page.click(`[data-product="${product}"]`);
    check((await page.evaluate(() => window.__patternLab.state())).activeProduct === product, `${product} 产品预览未切换`);
    check((await page.locator('#product-preview svg').count()) === 1, `${product} 产品 SVG 未生成`);
  }
  report.performance = await page.evaluate(() => { const resources=performance.getEntriesByType('resource'); return { requests:resources.length, encodedBytes:resources.reduce((sum,item) => sum+(item.encodedBodySize||0),0) }; });
  await page.click('#generate-design');
  state = await page.evaluate(() => window.__patternLab.state());
  check(!state.dirty && /^TB-\d{8}-[A-Z0-9]{6}$/.test(state.saved.id), '专属编号未生成');
  const firstId = state.saved.id;
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('tigerBirdLab.design.v1')));
  check(stored.id === firstId && stored.pattern === 'cloud', '设计未写入 localStorage');
  check(await page.locator('#open-ar-share').isVisible(), '生成后缺少 AR 分享卡入口');
  await noOverflow(page, '390px 实验室');
  await page.screenshot({ path:`${artifacts}/lab-mobile.png`, fullPage:true });
  const smallControls = await page.locator('.lab-page main button:visible, .lab-page main a:visible, .lab-header a:visible').evaluateAll((elements) => elements.map((element) => ({ label:element.textContent.trim().slice(0,20), height:element.getBoundingClientRect().height })).filter((item) => item.height < 43.5));
  check(smallControls.length === 0, `手机触控区不足 44px：${JSON.stringify(smallControls)}`);

  const svgDownloadPromise = page.waitForEvent('download');
  await page.click('#download-badge');
  const svgDownload = await svgDownloadPromise;
  const svgText = readFileSync(await svgDownload.path(), 'utf8');
  check(svgText.includes('<svg') && svgText.includes('双尾轮廓＋双尾卷云＋旧金青铜'), '下载的徽章 SVG 内容不匹配');
  const pngDownloadPromise = page.waitForEvent('download');
  await page.click('#download-card');
  const pngDownload = await pngDownloadPromise;
  const pngBytes = statSync(await pngDownload.path()).size;
  check(pngBytes > 10000, '下载的分享卡 PNG 为空或过小');
  report.checks.downloads = { svg:true, pngBytes };

  await page.reload();
  await page.waitForFunction(() => !!window.__patternLab);
  state = await page.evaluate(() => window.__patternLab.state());
  check(!state.dirty && state.saved.id === firstId, '刷新后未恢复本机设计');
  report.checks.persistence = true;
  await page.click('[data-outline="vessel"]');
  await page.click('[data-pattern="tigerbird"]');
  await page.click('[data-palette="cinnabar"]');
  state = await page.evaluate(() => window.__patternLab.state());
  check(state.dirty && state.saved.id === firstId && await page.locator('#open-ar-share').isHidden(), '未生成修改与已保存设计发生混用');
  await page.click('#generate-design');
  state = await page.evaluate(() => window.__patternLab.state());
  check(!state.dirty && state.saved.id !== firstId && state.gene === '整体器物轮廓＋虎鸟连纹＋朱砂展签', '重新生成未创建新编号或新组合');
  const secondId = state.saved.id;
  report.checks.regenerate = { firstId, secondId };

  await page.click('#open-ar-share');
  await page.waitForFunction(() => !!window.__shareAR);
  check((await page.locator('#share-header-id').textContent()) === secondId, 'AR 页面未读取最新设计');
  await page.click('#start-ar');
  await page.waitForFunction(() => window.__lastShareTargetFound === '01', undefined, { timeout:30000 });
  const arState = await page.evaluate(() => window.__shareARDebug());
  check(arState.designId === secondId && arState.visible && arState.targetVisible, '识别后未显示对应分享卡');
  check(arState.texture[0] === 840 && arState.texture[1] === 1188, 'AR 分享卡纹理尺寸异常');
  check(arState.meshSize[0] <= 0.65 && arState.meshSize[1] <= 0.9, 'AR 分享卡显示尺寸过大');
  await page.waitForTimeout(700);
  await page.screenshot({ path:`${artifacts}/lab-ar-share.png` });
  await page.evaluate(() => document.querySelector('#share-target').dispatchEvent(new Event('targetLost')));
  await page.waitForFunction(() => window.__lastShareTargetFound === null, undefined, { timeout:5000 });
  await page.evaluate(() => document.querySelector('#share-target').dispatchEvent(new Event('targetFound')));
  await page.waitForFunction(() => window.__lastShareTargetFound === '01', undefined, { timeout:5000 });
  report.checks.arShare = arState;
  await context.close();

  const emptyContext = await browser.newContext({ viewport:{ width:375, height:812 }, deviceScaleFactor:1, isMobile:true, hasTouch:true });
  const emptyPage = await emptyContext.newPage(); watch(emptyPage, 'lab-empty');
  await emptyPage.goto(`${origin}/share-ar.html`);
  check(await emptyPage.locator('#share-missing').isVisible() && await emptyPage.locator('#start-ar').isDisabled(), '无设计时缺少可理解的空状态');
  await emptyPage.screenshot({ path:`${artifacts}/lab-empty-mobile.png`, fullPage:true });
  await emptyPage.click('.ar-fallback');
  await emptyPage.waitForFunction(() => !!window.__patternLab);
  await noOverflow(emptyPage, '375px 实验室');
  report.checks.emptyState = true;
  await emptyContext.close();

  const desktopContext = await browser.newContext({ viewport:{ width:1440, height:1000 } });
  const desktop = await desktopContext.newPage(); watch(desktop, 'lab-desktop');
  await desktop.goto(`${origin}/lab.html`);
  await desktop.waitForFunction(() => !!window.__patternLab);
  await noOverflow(desktop, '1440px 实验室');
  await desktop.click('#generate-design');
  await desktop.screenshot({ path:`${artifacts}/lab-desktop.png`, fullPage:true });
  report.checks.desktop = true;
  await desktopContext.close();

  check(report.errors.length === 0, report.errors.join('\n'));
  console.log(JSON.stringify(report,null,2));
} catch (error) {
  report.failure = error.message;
  console.error(JSON.stringify(report,null,2));
  process.exitCode = 1;
} finally {
  writeFileSync(`${artifacts}/lab-report.json`,JSON.stringify(report,null,2));
  await browser?.close();
  server.close();
}
