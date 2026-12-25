import {chromium} from 'playwright'
import {startStaticServer} from './static-server.mjs'
import {fileURLToPath} from 'node:url'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const dist=process.argv.includes('--root=dist')
export const folder=fileURLToPath(new URL('../artifacts/'+(process.argv.includes('--layout')?'layout':dist?'spirits-dist':'spirits')+'/',import.meta.url))
mkdirSync(folder,{recursive:true})
export async function run(fn){
 const {origin,server}=await startStaticServer(fileURLToPath(new URL(dist?'../dist/':'../',import.meta.url)))
 let browser,page
 const report={root:dist?'dist':'source',checks:[],errors:[],shots:[],newTabs:0}
 try{
  browser=await chromium.launch({headless:true,args:['--enable-webgl','--ignore-gpu-blocklist','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  async function open(width=390,height=844,reduce=true,init){
   const ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,isMobile:width<700,hasTouch:width<700,reducedMotion:reduce?'reduce':'no-preference'})
   if(init)await ctx.addInitScript(init)
   await ctx.addInitScript(()=>{
    window.openCount=0;window.open=()=>{window.openCount++;return null}
    window.cameraCount=0
    const canvas=document.createElement('canvas')
    canvas.width=540;canvas.height=800
    const g=canvas.getContext('2d')
    let frame
    window.cardInput=async id=>{
     if(!id){g.fillStyle='#b0aba3';g.fillRect(0,0,540,800);frame?.requestFrame?.();return}
     const pic=new Image()
     pic.src='target-src/'+id+'.png'
     await pic.decode()
     g.fillStyle='#b0aba3';g.fillRect(0,0,540,800)
     g.save();g.translate(270,420);g.rotate(.04)
     g.drawImage(pic,-181,-255,362,510);g.restore()
     frame?.requestFrame?.()
    }
    navigator.mediaDevices.getUserMedia=async()=>{
     window.cameraCount++
     const stream=canvas.captureStream(12)
     frame=stream.getVideoTracks()[0]
     const t=setInterval(()=>{if(!stream.active)clearInterval(t);else g.fillRect(0,0,1,1)},90)
     return stream
    }
   })
   page=await ctx.newPage()
   ctx.on('page',()=>report.newTabs++)
   page.on('pageerror',err=>report.errors.push(err.stack))
   page.on('console',m=>{if(m.type()==='error')report.errors.push(m.text())})
   page.on('response',r=>{if(r.status()>=400)report.errors.push([r.status(),r.url()])})
   page.setDefaultTimeout(18000)
   await page.goto(origin+'/'+(width===390?'ar':'index')+'.html?product=02')
   await page.waitForFunction(()=>window.__immersiveReady&&window.__narrationDebug)
   return page
  }
  const done=t=>{report.checks.push(t);console.log(t)}
  const wait=(f,arg,timeout=18000)=>page.waitForFunction(f,arg,{timeout})
  const call=(f,arg)=>page.evaluate(f,arg)
  const key=()=>call(()=>JSON.parse(localStorage.getItem('tiger-bird-spirits-v1')||'null'))
  const click=async sel=>{await page.locator(sel).first().click({timeout:14000})}
  const act=(s,v)=>click('.immersive-panel.is-visible:not([inert]) [data-s="'+s+'"]'+(v===undefined?'':'[data-v="'+v+'"]'))
  async function audit(){
   const issues=await call(()=>{
    const root=document.querySelector('.immersive-panel.is-visible:not([inert])')||document.body
    const controls=[...root.querySelectorAll('button,a')].filter(el=>{
     const r=el.getBoundingClientRect()
     return r.width>0&&r.height>0&&getComputedStyle(el).visibility==='visible'&&(r.width<43.99||r.height<43.99)
    }).map(el=>el.outerHTML.slice(0,130))
    if(document.documentElement.scrollWidth>innerWidth||document.body.scrollWidth>innerWidth)controls.push([document.documentElement.scrollWidth,document.body.scrollWidth,...[...document.body.children].filter(n=>n.getBoundingClientRect().right>innerWidth).map(n=>n.tagName+'#'+n.id)])
    for(const el of root.querySelectorAll('.sp-scroll,.sp-sheet'))if(el.scrollWidth>el.clientWidth+1)controls.push(el.id+' overflow')
    return controls
   })
   assert.deepEqual(issues,[])
  }
  async function shot(n){
   await page.waitForTimeout(190)
   await page.screenshot({path:folder+n+'.png'})
   report.shots.push(n)
  }
  async function card(id,first=false,snap=false){
   if(!first){await call(()=>window.cardInput(null));await wait(()=>!window.__lastTargetFound,undefined,18000)}
   await call(id=>window.cardInput(id),id)
   if(first)await click('#start-ar')
   await wait(id=>window.__lastTargetFound===id,id,90000)
   if(snap){
    await wait(()=>document.querySelector('#immersive-toast').textContent.includes('灵纹精灵已苏醒'))
    await shot('01-unlock')
   }
   if(await page.locator('#awakening-skip').isVisible())await click('#awakening-skip')
   await wait(()=>window.__immersiveDebug().gestures.enabled)
  }
  const top=id=>wait(id=>(window.__immersiveDebug().panels.stack.at(-1)||'')===id,id)
  async function back(){
   const n=await call(()=>__immersiveDebug().panels.depth)
   await call(()=>history.back())
   await wait(n=>__immersiveDebug().panels.depth===n-1,n)
   await page.waitForTimeout(165)
  }
  const idle=()=>wait(()=>document.querySelector('#sp-battle').getAttribute('aria-busy')==='false')
  async function turn(k,i){await idle();await act(k,i);await idle()}
  await fn({open,report,done,wait,call,key,click,act,shot,card,top,back,turn,idle,audit,assert})
  assert.equal(report.newTabs,0)
  assert.deepEqual(report.errors,[])
  report.success=true
 }catch(e){
  report.failure=e.stack
  if(page&&!page.isClosed()){
   console.error((await page.locator('body').innerText({timeout:3000}).catch(()=>'' )).slice(-460))
   await page.screenshot({path:folder+'failure.png',timeout:5000}).catch(()=>{})
  }
  console.error(report.errors.slice(0,3));throw e
 }finally{
  await browser?.close()
  server.closeAllConnections();server.close()
  writeFileSync(folder+'report.json',JSON.stringify(report,null,2))
 }
}
