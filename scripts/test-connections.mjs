import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {startStaticServer} from './static-server.mjs'
import {fileURLToPath} from 'node:url'
const dist=process.argv.includes('--root=dist')
const {server,origin}=await startStaticServer(fileURLToPath(new URL(dist?'../dist/':'../',import.meta.url)))
const errors=[]
let browser
try{
 browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'})
 await page.route('**/*',route=>route.request().url().startsWith(origin)?route.continue():route.abort())
 page.on('pageerror',e=>errors.push(e.message))
 page.on('response',r=>{if(r.status()>=400)errors.push(r.url())})
 await page.goto(origin+'/index.html?item=08')
 await page.waitForURL('**/gallery.html?item=08')
 await page.locator('#ar').click()
 await page.locator('#scan').click()
 await page.waitForURL('**/ar.html?product=08')
 await page.waitForFunction(()=>window.__immersiveReady)
 assert.match(await page.locator('#ar-card-name').innerText(),/双面神人/)
 console.log('Legacy 08 deep link → gallery → scan → correct mask card')
 await page.locator('.joinGame').click()
 await page.waitForURL('**/yaji.html')
 await page.waitForFunction(()=>document.querySelector('#play').innerText.length>5)
 await page.locator('#back').click()
 await page.waitForURL('**/gallery.html?item=02')
 await page.locator('#ar').click()
 await page.locator('#scan').click()
 await page.waitForURL('**/ar.html?product=02')
 await page.waitForFunction(()=>window.__immersiveReady)
 await page.locator('.sp-invite').click()
 await page.locator('#spirit-panel.is-visible').waitFor()
 assert.match(await page.locator('#sp-content').innerText(),/琥烟/)
 assert.deepEqual(errors,[])
 console.log('AR → five crafts game → gallery → scan 02 → spirit drawer OK')
}finally{
 await browser?.close()
 server.closeAllConnections();server.close()
}
