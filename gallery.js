'use strict'
const $ = selector=>document.querySelector(selector)
const $$ = selector=>Array.from(document.querySelectorAll(selector))
const tap = (id,fn)=>{document.getElementById(id).onclick=fn}
const icons={
 ar:'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M12 5.5l6 3.3v6.6L12 19l-6-3.6V8.8zM6 9l6 3.4 6-3.4m-6 3.4v6.3',
 heart:'M12 20.7 3.7 12C-2 5.5 6.5-.6 12 6.1 17.5-.6 26 5.5 20.3 12Z',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9c0-4.2 6.1-4.2 6.1-.3 0 2.6-3.1 2.5-3.1 5.1m0 3.4v.25',
 book:'M12 6Q7 3 2 4.5v15Q7 18 12 21q5-3 10-1.5v-15Q17 3 12 6v15',
 audio:'M3 14v-2a9 9 0 0 1 18 0v2M7 13H5q-2 0-2 2v3q0 2 2 2h2q1 0 1-1v-5q0-1-1-1zm10 0h2q2 0 2 2v3q0 2-2 2h-2q-1 0-1-1v-5q0-1 1-1z',
 rotate:'M14 4c4 1 7 4 7 8a9 9 0 0 1-18 0q0-6.5 7-8M7 1l3 3-3 3M10 9l5 3-5 3z',
 reset:'M3 11a9 9 0 1 0 3-5l-3 3m0-5v6h6',
 expand:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
 shrink:'M9 3v6H3m18 0h-6V3M9 21v-6H3m12 6v-6h6',
 drag:'M4 9C-3 12 1 17 12 17c11 0 15-5 8-8M9 14l3 3-3 3M8 10V6q4-2 8 0v4',
 close:'M5 5l14 14M19 5 5 19',left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',stop:'M6 6h12v12H6z',
 flip:'M3 11a9 9 0 0 1 16-5l2 3m0-5v5h-5M21 13a9 9 0 0 1-16 5l-2-3m0 5v-5h5',
 cam:'M2 8h5l2-3h6l2 3h5v12H2zM16 13.5a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
 card:'M5 2h14v20H5zM8 6h8v7H8zM8 17h6',
 scan:'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M2 12h20M7 7h10M7 17h10',
 share:'M3 14v7h18v-7M12 16V2M7 7l5-5 5 5'
}
const svg=name=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>'
const icon=name=>'<i data-i="'+name+'">'+svg(name)+'</i>'
$$('i[data-i]').forEach(i=>i.innerHTML=svg(i.dataset.i))
const params=new URLSearchParams(location.search)
const byId = id=>works.find(p=>p.id===id)
const body=document.body, sheet=$('#sheet'), view=$('#view'), poster=$('#poster')
const mobile=matchMedia('(max-width:800px), (max-aspect-ratio:10/11)')
const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
const isFile=location.protocol==='file:'
const host='https://ganbo-ar-gallery-tiger-bird.cleangown128.chatgpt.site/'
const siteURL=()=>isFile||['127.0.0.1','localhost'].includes(location.hostname)?host:new URL('./',location.href).href
const asset=(p)=>window.PACK?.[p]||p
const art=p=>asset('art/'+p.id+'.webp')
let current,stage,craft,ready=false,point=-1,auto=false,inspecting=false,capturing=false
let toastTimer,frame,transition,sequence=0,offset=[0,0],pinButtons=[],prevTime=0
let state
const cap=(n,lo,hi)=>Math.min(hi,Math.max(lo,n))
function notice(msg){
  clearTimeout(toastTimer)
  const t=$('#toast')
  t.textContent=msg;t.hidden=false
  toastTimer=setTimeout(()=>t.hidden=true,2700)
}
function setButton(id,text,pressed){
  const b=$('#'+id)
  b.title=text;b.setAttribute('aria-label',text)
  if(pressed!=null)b.setAttribute('aria-pressed',pressed)
}
let liked=new Set()
try{liked=new Set(JSON.parse(localStorage.getItem('gan-favorites-v2')||'[]').filter(byId))}catch{}
function likeUI(){
 const yes=liked.has(current.id)
 setButton('favorite',yes?'取消收藏':'加入收藏',yes)
}
tap('favorite',()=>{
 const yes=liked.has(current.id)
 if(yes)liked.delete(current.id)
 else liked.add(current.id)
 likeUI()
 try{localStorage.setItem('gan-favorites-v2',JSON.stringify([...liked]))}
 catch{return notice('浏览器限制存储，收藏仅在本次参观有效')}
 notice(yes?'已移出收藏':'已收藏 · '+current.short)
})
function thumb(p,more=false){
 return '<button class="thumb" data-id="'+p.id+'" aria-label="'+p.label+'"><img draggable="false" src="'+(more&&p.id==='08'?asset(p.flat):art(p))+'" alt=""><span>'+p.short+'</span>'+(more?'<small>'+p.seal+' · '+(p.seal==='文创'?p.title:p.material)+'</small>':'')+'</button>'
}
$('#rail').innerHTML=works.map(p=>thumb(p)).join('')
$('#rail').onclick=e=>{const id=e.target.closest('.thumb')?.dataset.id;if(id)select(byId(id))}
for(let i=0;i<(reduced?0:46);i++){
 const d=document.createElement('i')
 const random=Math.random
 d.style.cssText='width:'+(random()*2.4+.75)+'px;aspect-ratio:1;top:'+(22+random()*63)+'%;left:'+(8+random()*89)+'%;--t:'+(7+random()*12)+'s;--delay:-'+random()*14+'s'
 $('#dust').append(d)
}
if(matchMedia('(pointer:coarse)').matches)$('.zoomTip').textContent='双指缩放'
function homePose(){return {yaw:current.angle[0],pitch:current.angle[1],zoom:1,focus:0,at:[0,0,0]}}
function refit(){
 if(!ready)return
 const w=view.clientWidth,h=view.clientHeight
 const [x,y,bottom,center]=capturing?[.64,.51,.7,true]:inspecting?[.82,.76,.84,true]:mobile.matches?[.748,.737,.852,false]:[.786,.77,.891,false]
 stage.fit(w,h,x,y,bottom,center,Math.min(2,devicePixelRatio||1,1900/Math.max(w,h)))
 paint()
}
function paint(){
 if(!ready)return
 stage.render(state)
 const showPins=!craft?.active&&!capturing&&point<0&&!auto&&!transition
 $('#pins').hidden=!showPins
 if(!showPins)return
 const front=Math.cos(state.yaw)
 pinButtons.forEach((el,i)=>{
    const pos=current.spots[i][1]
    const [x,y]=stage.screen(pos)
    const facing=current.id==='08'&&i===2 ? front<-.1||Math.sin(state.yaw)>.65 : pos[2]<0?front<-.1:front>-.14
    el.hidden=!facing||x<.04||x>.96||y<.035||y>.965
    el.style.left=x*100+'%';el.style.top=y*100+'%'
 })
}
function animate(time){
 frame=null
 if(!ready)return
 if(transition){
   const {start,from,to}=transition
   let k=cap((time-start)/620,0,1);k=k*k*(3-2*k)
   const mix=(a,b)=>a+(b-a)*k
   for(const key of ['yaw','pitch','zoom','focus'])state[key]=mix(from[key],to[key])
   state.at=to.at.map((n,i)=>mix(from.at[i],n))
   if(k===1)transition=null
 }else if(auto){
   state.yaw+=(Math.min(42,time-prevTime)||0)*.00042
 }
 prevTime=time
 paint()
 if(auto||transition)queue()
}
function queue(){if(!frame)frame=requestAnimationFrame(animate)}
function fly(to){
 if(reduced||!ready){state=to;transition=null;paint();return}
 const diff=to.yaw-state.yaw
 to.yaw=state.yaw+Math.atan2(Math.sin(diff),Math.cos(diff))
 transition={start:performance.now(),from:{...state},to}
 queue()
}
function spin(value){
 auto=value
 setButton('spin',value?'暂停旋转':'自动旋转',value)
 $('#spin i').innerHTML=svg(value?'stop':'rotate')
 if(value){prevTime=performance.now();queue()}
 else paint()
}
function clearPoint(){
 point=-1;body.classList.remove('focused');$('#detail').hidden=true
}
function reset(smooth=true){
 craft?.reset()
 clearPoint();spin(false);offset=[0,0];view.style.transform=''
 if(smooth)fly(homePose())
 else {transition=null;state=homePose();paint()}
}
function focusSpot(index){
 if(!ready)return read(current)
 stopVoice()
 craft?.reset()
 spin(false)
 point=(index+current.spots.length)%current.spots.length
 const [name,pos,yaw,pitch,zoom,desc]=current.spots[point]
 $('#pointTitle').textContent=name;$('#pointCopy').textContent=desc
 $('#pointCount').textContent=(point+1)+' / '+current.spots.length
 $('#detail').hidden=false;body.classList.add('focused')
 fly({yaw,pitch,zoom,at:stage.point(pos).toArray(),focus:1})
}
tap('pointPrev',()=>focusSpot(point-1));tap('pointNext',()=>focusSpot(point+1))
for(const id of ['reset','pointClose','whole','camReset'])tap(id,()=>reset())
tap('spin',()=>{if(point>=0)reset(false);spin(!auto)})
tap('gesture',()=>help())
function flipMask(){
 if(!ready||current.id!=='08')return
 const other=Math.cos(state.yaw)>=0
 clearPoint();spin(false)
 const pose=homePose()
 if(other)pose.yaw+=Math.PI
 fly(pose)
}
tap('flipMask',flipMask)

function expand(value){
 inspecting=value
 body.classList.toggle('inspect',value)
 setButton('expand',value?'退出全屏鉴赏':'全屏鉴赏')
 $('#expand i').innerHTML=svg(value?'shrink':'expand')
 reset(false);refit()
}
tap('expand',()=>{stopVoice();expand(!inspecting)})
function pickStep(delta){select(works[(works.indexOf(current)+delta+works.length)%works.length])}
tap('prev',()=>pickStep(-1));tap('next',()=>pickStep(1))
async function select(p){
 const n=++sequence
 stopVoice();closePanel()
 craft?.destroy();craft=null
 ready=false;current=p;reset(false)
 if(!isFile&&$('#foyer').hidden)history.replaceState(null,'','?item='+p.id)
 document.title=p.label+' · 赣博寻珍'
 likeUI()
 for(const key of ['tag','seal','label','intro'])$('#'+key).textContent=p[key]
 $('#heading').textContent=p.title;$('#heading').classList.toggle('long',p.title.length>4)
 $('#story').title='阅读'+p.label+'的故事'
 const creative=p.seal==='文创'
 $('#gesture').hidden=creative||p.id==='08'
 $('#flipMask').hidden=true
 setButton('turn',p.id==='08'?'翻看另一面':'旋转模型')
 $('#palette').hidden=true
 $('#shadow').style.width=({ '08':26,'05':35,'07':41,'06':43,'02':51,'04':38,'03':39 }[p.id]||60)+'%'
 $('#shadow').style.left=(100-parseInt($('#shadow').style.width))/2+'%'
 poster.src=art(p);poster.alt=p.label;poster.hidden=false
 view.style.opacity='0'
 $('#pins').replaceChildren()
 pinButtons=p.spots.map(([label],i)=>{
    const pin=document.createElement('button');pin.className='pin'
    pin.setAttribute('aria-label','近看'+label);pin.innerHTML='<em>'+label+'</em>'
    pin.onclick=()=>focusSpot(i);pin.hidden=true
    $('#pins').append(pin);return pin
 })
 for(const el of $$('#rail .thumb')){
    const active=el.dataset.id===p.id
    el.setAttribute('aria-pressed',active)
    if(active&&mobile.matches)el.scrollIntoView({behavior:n===1||reduced?'instant':'smooth',block:'nearest',inline:'center'})
 }
 if(!reduced&&n>1)$('#copy').animate([{opacity:.1,translate:'0 8px'},{opacity:1,translate:'0 0'}],{duration:360})
 try{
   stage ||= new ExhibitStage(view)
   if(!await stage.load(p)||n!==sequence)return
   ready=true;refit()
   $('#flipMask').hidden=p.id!=='08'
   if(creative) {
     craft=window.createCraft(stage.cache.get(p.id),p.id,$('#craft'),paint)
     $('#palette').hidden=false;applyPalette(colors[p.id]||0)
   }
   poster.hidden=true
   view.style.opacity='1'
   if(!reduced&&n>1)view.animate([{opacity:.4},{opacity:1}],{duration:380})
 }catch(err){
   if(n!==sequence)return
   console.warn('3D',err)
   if(p.id==='08'){poster.src=asset(p.flat);poster.alt='双面神人青铜头像的两面对照图'}
   $('#gesture').hidden=true
   notice('当前为展品静帧，可点展品名阅读详情')
 }
}
new ResizeObserver(refit).observe(view)
const fingers=new Map()
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x)
function zoom(factor){state.zoom=cap(state.zoom*factor,.45,3.8)}
view.onpointerdown=e=>{
 if(!ready)return
 view.setPointerCapture(e.pointerId)
 fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
 spin(false);transition=null
}
view.onpointermove=e=>{
 const prev=fingers.get(e.pointerId)
 if(!prev||!ready)return
 const cur={x:e.clientX,y:e.clientY}
 const x=cur.x-prev.x,y=cur.y-prev.y
 if(fingers.size>1){
    const other=Array.from(fingers.values()).find(v=>v!==prev)
    zoom(distance(cur,other)/Math.max(1,distance(prev,other)))
    if(capturing)state.yaw+=(angle(cur,other)-angle(prev,other))*2
 }else if(capturing){
    offset=[cap(offset[0]+x,-stage.w*.49,stage.w*.49),cap(offset[1]+y,-stage.h*.48,stage.h*.48)]
    view.style.transform='translate('+offset[0]+'px,'+offset[1]+'px)'
 }else{
    state.yaw-=x*.009
    state.pitch=cap(state.pitch+y*.008,-1.44,1.44)
 }
 fingers.set(e.pointerId,cur);queue()
}
view.onpointerup=view.onpointercancel=view.onlostpointercapture=e=>fingers.delete(e.pointerId)
view.onwheel=e=>{
 if(!ready)return
 e.preventDefault();transition=null;zoom(Math.exp(-e.deltaY*.001));queue()
}
document.addEventListener('keydown',e=>{
 if(sheet.open||!$('#foyer').hidden)return
 if(e.key==='Escape'){
   if(capturing)exitCamera()
   else if(point>=0)reset()
   else if(inspecting)expand(false)
   else stopVoice()
   return
 }
 if(e.metaKey||e.ctrlKey||e.altKey||!ready)return
 if(e.key==='0')return reset()
 if(e.key==='+'||e.key==='='||e.key==='-'){zoom(e.key==='-'?.88:1.14);return queue()}
 if(!e.key.startsWith('Arrow'))return
 e.preventDefault()
 if(document.activeElement!==view&&!inspecting&&!capturing&&['ArrowLeft','ArrowRight'].includes(e.key))return pickStep(e.key==='ArrowRight'?1:-1)
 spin(false);transition=null
 if(e.key==='ArrowLeft')state.yaw+=.17
 if(e.key==='ArrowRight')state.yaw-=.17
 if(e.key==='ArrowUp')state.pitch=cap(state.pitch+.1,-1.44,1.44)
 if(e.key==='ArrowDown')state.pitch=cap(state.pitch-.1,-1.44,1.44)
 queue()
})
const voice=$('#voice'),bg=$('#ambience')
bg.volume=.25
let speaking=false,voiceTask=0
function stopVoice(){
 voiceTask++
 voice.pause();voice.onended=voice.onerror=null
 if(speaking)window.speechSynthesis?.cancel()
 speaking=false;body.classList.remove('talking')
 $('#listen span').textContent='语音讲解'
 $('#listen i').innerHTML=svg('audio')
 $('#listen').setAttribute('aria-pressed',false)
 $('#subtitle').hidden=true
 bg.volume=.25
}
tap('music',async()=>{
 if(bg.paused){
   try{await bg.play();setButton('music','暂停环境音',true)}catch{notice('请允许此页面播放音频')}
 }else{bg.pause();setButton('music','播放环境音',false)}
})
function speak(){
 if(speaking)return stopVoice()
 let id=++voiceTask
 speaking=true;body.classList.add('talking')
 $('#listen span').textContent='结束讲解'
 $('#listen i').innerHTML=svg('stop')
 $('#listen').setAttribute('aria-pressed',true)
 bg.volume=.07
 const prerecorded=current.id==='01'
 const parts=prerecorded?['伏鸟双尾青铜虎，是江西省博物馆藏商代青铜器。背上的小鸟与卷曲双尾，形成鲜明的轮廓。','通过热点，可以近看这些造型细节。']:current.story.match(/[^。！？]+[。！？]?/g)
 const unavailable=()=>{if(id===voiceTask){stopVoice();read(current,'当前设备无法朗读中文，可在这里阅读讲解。')}}
 function next(i){
   if(id!==voiceTask)return
   if(i>=parts.length)return stopVoice()
   $('#subtitle').hidden=false
   $('#subtitle').textContent=parts[i]
   if(prerecorded){
     voice.src=asset('assets/audio/segments/'+['background-1','background-2'][i]+'.mp3')
     voice.onended=()=>next(i+1)
     voice.onerror=unavailable
     voice.play().catch(unavailable)
   }else{
     if(!window.speechSynthesis)return unavailable()
     const u=new SpeechSynthesisUtterance(parts[i])
     u.lang='zh-CN';u.rate=.93;u.onend=()=>next(i+1);u.onerror=unavailable
     speechSynthesis.speak(u)
   }
 }
 next(0)
}
tap('listen',speak)
const panel=$('#panel')
function closePanel(){
 if(sheet.open)sheet.close()
 $$('.chosen').forEach(b=>b.classList.remove('chosen'))
 $('#hallNav').classList.add('chosen')
}
tap('close',closePanel)
sheet.oncancel=e=>{e.preventDefault();closePanel()}
sheet.onclick=e=>{
 const b=sheet.getBoundingClientRect()
 if(e.target===sheet&&(e.clientX<b.left||e.clientY<b.top||e.clientX>b.right||e.clientY>b.bottom))closePanel()
}
function openPanel(title,content,nav){
 stopVoice()
 panel.innerHTML='<h2 id="panelTitle">'+title+'</h2>'+content
 if(nav){
   $$('.chosen').forEach(b=>b.classList.remove('chosen'))
   $('#'+nav).classList.add('chosen')
 }
 if(!sheet.open)sheet.showModal()
 sheet.scrollTop=0
 $('#close').focus({preventScroll:true})
}
panel.addEventListener('click',e=>{
 const target=e.target.closest('[data-id],[data-spot]')
 if(target?.dataset.id)select(byId(target.dataset.id))
 else if(target?.dataset.spot!=null){closePanel();focusSpot(Number(target.dataset.spot))}
})
function enterYaji(){
 location.href=(window.YAJI_FILE?window.YAJI_FILE+'&from=':'yaji.html?from=')+(current?.id||'02')
}
tap('foyerGame',enterYaji);tap('gameNav',enterYaji)
function browse(title,list,intro,nav){
 openPanel(title,'<p>'+intro+'</p>'+(nav==='designNav'?'<button id="designGame" class="option specialGame"><img src="'+asset('yaji/crest.svg')+'" alt=""><span><strong>五器雅集 · 唤醒令</strong><small>动手唤醒五件文创，集印成册。约五分钟也可选三件。</small></span></button>':'')+'<div class="list '+(list.length<3?'two':nav==='relicNav'?'relics':'')+'">'+list.map(p=>thumb(p,true)).join('')+'</div>'+
 (list.length?'':'<button class="secondary" id="return">回到展厅</button>'),nav)
 if(nav==='designNav')tap('designGame',enterYaji)
 if(!list.length)tap('return',closePanel)
}
function read(p,message=''){
 const related=byId(p.related)
 const more=['01','08'].includes(p.id)?'商代 · 江西新干大洋洲出土':p.id==='07'?'元代 · 江西景德镇凌氏墓出土':p.tag+' · 概念设计'
 const source=p.id==='08'?'<a target="_blank" rel="noopener" href="https://www.sina.cn/news/detail/5260070855904766.html">江西省博物馆 · 双面神人青铜头像</a><br>本展采用三维展示模型，纹理与比例经过艺术处理。':p.id==='01'?'<a target="_blank" rel="noopener" href="https://img.dpm.org.cn/Uploads/pdf/1512/T00018_00.pdf">许智范《江西新干大洋洲青铜器群及有关问题》</a>':p.id==='07'?'<a target="_blank" rel="noopener" href="https://jiangxi.jxnews.com.cn/system/2024/08/01/020589949.shtml">江西新闻网《戏韵悠悠 国之瑰宝》</a>':'系列为主题设计作品，未提供购买服务。'
 const spots=ready?'<div class="tags">'+p.spots.map(([name],i)=>'<button data-spot="'+i+'">'+name+'</button>').join('')+'</div>':p.spots.map(([name,,,,,desc])=>'<h3>'+name+'</h3><p>'+desc+'</p>').join('')
 openPanel(p.label,(message?'<p class="msg">'+message+'</p>':'')+'<div class="chapter"><img src="'+art(p)+'" alt=""><div><small>'+more+'</small><p>'+p.story+'</p></div></div>'+spots+
 '<h3>'+(p.id==='08'?'从双角到虎纹':p.id==='07'?'从瓷楼到夜灯':p.id==='01'?'从青铜虎到香炉':'灵感来自'+related.label)+'</h3><p>'+p.bridge+'</p><button class="secondary" data-id="'+related.id+'">看'+related.label+'</button><small class="note">'+source+'</small>')
}
tap('story',()=>read(current))
tap('relicNav',()=>browse('馆藏文物',works.filter(p=>!p.source),'看虎背上的小鸟、瓷楼里的戏台，或转过双面神人，迎上另一双眼睛。','relicNav'))
tap('designNav',()=>browse('文创雅集',works.filter(p=>p.source),'青铜虎的卷尾、背鸟和瓷谷仓的飞檐，化成五件案头小物。选一件，试着揭盖、点灯、拨铃、收扇或转动发条。','designNav'))
tap('savedNav',()=>browse('我的收藏',works.filter(p=>liked.has(p.id)),liked.size?'已在此浏览器收藏 '+liked.size+' 件，点选任一件重新鉴赏。':'还没有收藏。点展台右侧的爱心，把喜欢的文物和文创留在这里。','savedNav'))
tap('home',()=>{select(works[0]);foyer.open()})
tap('hallNav',()=>{closePanel();reset();stopVoice()})
tap('guide',help)
function help(){
 openPanel('参观指南','<h3>在展台上近看</h3><p>拖动展品旋转，双指或滚轮缩放。点金色光点看局部，点展品名读故事。选中文创后，点展台下方的动作按钮，或切换圆点更换配色。点左上角馆名可重播入馆动画。右侧工具可收藏、自动旋转、复位或全屏鉴赏。</p><h3>把展品带到身边</h3><p>在手机浏览器中打开「AR 实景体验」。支持空间追踪的设备可在平面上摆放模型，也可选择相机合影，或扫描展品卡。卡片正面可以从另一台设备展示。</p><h3>关于赣博寻珍</h3><p>这是以江西省博物馆为主题的独立数字展，展示三件馆藏文物与五款概念文创。青铜虎、瓷谷仓模型沿用「虎鸟和鸣」项目。选中双面神人后，点「翻看另一面」可对照两张面孔。造型和尺寸均经过艺术处理。展品故事中附有文物资料来源。</p><small>网页合影在设备上合成。收藏和识卡进度保存在当前浏览器。青铜虎使用原有录音，其他展品由设备朗读。</small><div class="bar"><button id="helpCard" class="secondary">查看展品卡</button><button id="helpAr" class="primary">AR 实景体验</button></div>')
 tap('helpAr',arOptions);tap('helpCard',card)
}
const option=(id,i,title,desc)=>'<button class="option" id="'+id+'">'+icon(i)+'<span><strong>'+title+'</strong><small>'+desc+'</small></span></button>'
function qrHTML(link){
 const qr=qrcode(0,'M');qr.addData(link);qr.make()
 return qr.createSvgTag({cellSize:4,margin:16,scalable:true,alt:'手机访问二维码'})
}
function card(){
 const path='target-src/'+current.id+'.png'
 openPanel(current.short+' · 识别卡','<img class="cardPhoto" src="'+asset(path)+'" alt="识别卡正面"><p>请在另一台设备上进入「扫描展品卡」，将整张卡对准相机。也可以下载并打印这张卡。</p><div class="bar"><button class="secondary" id="morear">体验方式</button><a class="primary" href="'+asset(path)+'" download="赣博寻珍-'+current.id+'.png">保存卡片</a></div>')
 tap('morear',arOptions)
}
const onPhone=/iPhone|iPad|iPod|Android/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)
function arOptions(message=''){
 const link=siteURL()+'?item='+current.id+'&ar=1&tint='+(colors[current.id]||0)
 const qr=onPhone?'':'<div class="qrBlock">'+qrHTML(link)+'<div><h3>手机扫码体验</h3><p>用手机浏览器打开「'+current.label+'」</p><small>请用手机系统浏览器打开，并允许使用相机。</small></div></div>'
 openPanel('AR 实景体验',qr+'<div class="choices">'+
   (onPhone?option('nativeAr','ar','放到桌面上','识别平面后摆放，移动手机环绕观赏。'):'')+
   option('playYaji','card','五器雅集 · 唤醒令','识别文创小卡，完成互动，留下你的雅集印记。')+
   option('camera','cam','相机合影','手动移动、缩放展品，拍一张纪念照。')+
   option('scan','scan','扫描展品卡','让模型跟随卡片移动，集齐八张解锁纪念证书。')+
   option('showCard','card','展示识别卡','在当前屏幕上显示或下载这件展品的卡片。')+
   '</div>'+(colors[current.id]?'<small>自选配色用于展厅、相机合影和海报。空间摆放和识卡使用原版配色。</small>':'')+'<div role="status" class="msg" id="arMessage">'+message+'</div>')
 tap('playYaji',enterYaji)
 tap('camera',()=>camera())
 tap('showCard',card)
 tap('scan',()=>{
   location.href=(isFile?siteURL():'./')+'ar.html?product='+current.id
 })
 if(onPhone){
   tap('nativeAr',place)
   prepareAR()
 }
}
tap('ar',()=>arOptions())
let native,loader,arSession=false
function arMsg(s){
 const msg=$('#arMessage')
 if(msg)msg.textContent=s
}
async function prepareAR(){
 const p=current,btn=$('#nativeAr')
 btn.disabled=true
 btn.querySelector('small').textContent='正在准备空间摆放…'
 try{
   if(!window.isSecureContext||isFile)throw Error()
   loader ||= new Promise((resolve,reject)=>{
     const s=document.createElement('script');s.src='vendor/model-viewer.min.js'
     s.onload=resolve;s.onerror=reject;document.head.appendChild(s)
   })
   await loader
   if(!btn.isConnected)return
   if(!native){
     native=document.createElement('model-viewer')
     native.id='native'
     native.setAttribute('ar','')
     native.setAttribute('ar-modes','webxr quick-look')
     native.setAttribute('ar-placement','floor')
     native.setAttribute('loading','eager')
     native.setAttribute('reveal','auto')
     native.setAttribute('shadow-intensity','1')
     native.setAttribute('alt','AR 展品')
     native.addEventListener('ar-status',e=>{
       const status=e.detail.status
       if(status==='session-started'||status==='object-placed'){
         arSession=true
         closePanel()
       }else if(status==='failed'){
         arSession=false
         arOptions('当前设备未能启动空间摆放，可以选择相机合影或扫描展品卡。')
       }else if(status==='not-presenting'&&arSession){arSession=false}
     })
     body.append(native)
   }
   const scale=p.size/Math.max(...p.bounds.max.map((n,i)=>n-p.bounds.min[i]))
   native.setAttribute('scale',[scale,scale,scale].join(' '))
   if(native.getAttribute('src')!==p.model||!native.loaded){
     await new Promise((resolve,reject)=>{
        const timer=setTimeout(()=>done(false),25000)
        const loaded=()=>done(true),error=()=>done(false)
        function done(ok){
          clearTimeout(timer);native.removeEventListener('load',loaded);native.removeEventListener('error',error)
          if(ok)resolve();else reject(Error())
        }
        native.addEventListener('load',loaded);native.addEventListener('error',error)
        native.setAttribute('src',p.model)
     })
   }
   if(!btn.isConnected)return
   if(!native.canActivateAR)throw Error()
   btn.disabled=false;btn.querySelector('small').textContent='对准光线充足的平面，根据提示放置模型。'
 }catch{
   if(!btn.isConnected)return
   btn.querySelector('small').textContent='当前未能启用。可用手机 Safari 或支持 AR 的 Chrome 打开展厅。'
 }
}
async function place(){
 if(!native?.canActivateAR)return arMsg('设备不支持空间摆放，可选相机合影或识别卡。')
 try{
   closePanel()
   await native.activateAR()
 }catch{arOptions('未能打开空间摆放，可选相机合影或扫描展品卡。')}
}
let stream,video,front=false,trying=0
function stopStream(){
 stream?.getTracks().forEach(t=>t.stop());stream=null
 if(video){video.srcObject=null;video.remove();video=null}
}
async function camera(self=false){
 const attempt=++trying
 if(!ready){arMsg('请等待三维展品载入，或使用识别卡。');return}
 if(!navigator.mediaDevices?.getUserMedia)return arMsg('请在 HTTPS 页面或本机启动的展厅中打开相机。')
 const btn=$('#camera')
 if(btn)btn.disabled=true
 arMsg('请允许使用摄像头。')
 stopStream()
 try{
    const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:self?'user':'environment'},width:{ideal:1920},height:{ideal:1080}}})
    if(attempt!==trying||(!capturing&&(!sheet.open||!btn?.isConnected))){media.getTracks().forEach(t=>t.stop());return}
    stream=media
    front=stream.getVideoTracks()[0].getSettings().facingMode==='user'||self
    video=document.createElement('video');video.id='camFeed';video.muted=true;video.playsInline=true;video.autoplay=true
    video.classList.toggle('front',front)
    video.srcObject=media;$('#hall').prepend(video);await video.play()
    if(attempt!==trying)return
    if(!capturing&&(!sheet.open||!btn?.isConnected))return stopStream()
    closePanel()
    capturing=true
    body.classList.add('camera')
    $('#camTitle').textContent=current.short
    $('#capture').hidden=false
    reset(false);refit()
 }catch(e){
   if(attempt!==trying)return
   stopStream()
   const msg=e.name==='NotAllowedError'?'相机权限未开启。请在浏览器的站点设置中允许相机访问。':'未能打开相机，请检查设备是否有可用摄像头，或关闭正在使用相机的应用。'
   if(capturing){exitCamera();arOptions(msg)}
   else arMsg(msg)
 }finally{if(btn)btn.disabled=false}
}
function exitCamera(){
 trying++;stopStream()
 capturing=false;body.classList.remove('camera');$('#capture').hidden=true
 reset(false);refit()
}
tap('exitCamera',exitCamera)
tap('flip',()=>camera(!front))
tap('turn',()=>{if(current.id==='08')return flipMask();state.yaw-=Math.PI/6;paint()})
tap('shutter',()=>{
 if(!video?.videoWidth||!ready)return
 const c=document.createElement('canvas'),ctx=c.getContext('2d')
 const w=stage.w,h=stage.h,ratio=Math.min(2.6,2400/Math.max(w,h))
 c.width=w*ratio;c.height=h*ratio;ctx.scale(ratio,ratio)
 const vw=video.videoWidth,vh=video.videoHeight,k=Math.max(w/vw,h/vh)
 ctx.save()
 if(front){ctx.translate(w,0);ctx.scale(-1,1)}
 ctx.drawImage(video,(w-vw*k)/2,(h-vh*k)/2,vw*k,vh*k)
 ctx.restore()
 paint();ctx.drawImage(view,offset[0],offset[1],w,h)
 const gradient=ctx.createLinearGradient(0,h-115,0,h)
 gradient.addColorStop(0,'#07191100');gradient.addColorStop(1,'#06140de8')
 ctx.fillStyle=gradient;ctx.fillRect(0,h-115,w,115)
 ctx.fillStyle='#fff2d3';ctx.font='27px Brush,serif';ctx.fillText(current.title,24,h-49)
 ctx.font='14px sans-serif';ctx.fillText('赣博寻珍   /   '+current.label,24,h-21)
 const url=c.toDataURL('image/jpeg',.945)
 openPanel('展厅留影','<img class="captured" alt="相机合影" src="'+url+'"><div class="bar"><button id="again" class="secondary">重拍</button><a class="primary" href="'+url+'" download="'+current.short+'-留影.jpg">保存照片</a></div><small>也可长按照片保存到手机。</small>')
 tap('again',closePanel)
})
window.addEventListener('pagehide',()=>{trying++;stopStream();stopVoice();bg.pause()})
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden)return
 stopVoice()
 if(!bg.paused){bg.pause();setButton('music','播放环境音',false)}
 if(capturing)exitCamera()
})
// Three palette variants for the modern designs, applied to matching GLB materials.
const jade=['青瓷绿','#287e72','#10443f','#e8b660','#80cfa5']
const red=['朱砂红','#ac3f31','#592519','#e0ab53','#f4ae80']
const blue=['青花蓝','#23599a','#102b5e','#ddbb7e','#9bd9ec']
const tints=id=>id==='03'?[red,jade,blue]:id==='06'?[blue,red,jade]:[jade,red,blue]
let colors={}
try{const prefs=JSON.parse(localStorage.getItem('gan-colors-v2')||'{}')
 for(const p of works.filter(p=>p.source))if([0,1,2].includes(prefs[p.id]))colors[p.id]=prefs[p.id]
}catch{}
const initial=byId(params.get('item'))||works[0]
if(initial.seal==='文创'&&params.has('tint')&&['0','1','2'].includes(params.get('tint')))colors[initial.id]=Number(params.get('tint'))
function applyPalette(i){
 if(!ready||current.seal!=='文创')return
 const palettes=tints(current.id),theme=palettes[i]
 const visited=new Set()
 stage.unit.traverse(o=>{
   const m=o.material
   if(!o.isMesh||!m?.color||m.name==='Silk'||visited.has(m))return
   visited.add(m)
   const tone=m.name.split(' |')[0]
   if(!m.baseTint)m.baseTint=m.color.clone()
   m.color.copy(m.baseTint)
   if(!i)return
   const part={Enamel:1,Ridge:2,Gilt:3,Inlay:4,Wood:2,Onyx:2,Cord:1,Lacquer:1}[tone]
   if(part)m.color.set(theme[part])
 })
 paint()
 const bar=$('#palette')
 bar.innerHTML='<span>'+theme[0]+'</span>'+palettes.map(([name,color],n)=>'<button aria-pressed="'+(n===i)+'" title="'+name+'" aria-label="'+name+'" style="--tint:'+color+'"></button>').join('')
 Array.from(bar.querySelectorAll('button')).forEach((btn,n)=>btn.onclick=()=>{
   colors[current.id]=n;applyPalette(n)
   try{localStorage.setItem('gan-colors-v2',JSON.stringify(colors))}catch{}
 })
}
function loadImage(src){
 return new Promise((res,rej)=>{
   const img=new Image()
   img.onload=()=>res(img);img.onerror=rej;img.src=asset(src)
 })
}
async function postcard(){
 if(!ready)return notice('请等待三维展品载入')
 const p=current
 try{
  const [land,logo]=await Promise.all([loadImage('landscape.png'),loadImage('mark.svg'),document.fonts.ready])
  if(p!==current||!ready)return
  const cvs=document.createElement('canvas')
  cvs.width=1080;cvs.height=1440
  const g=cvs.getContext('2d')
  g.drawImage(land,-1000,0,2310,1300)
  const fade=g.createLinearGradient(0,0,0,1440)
  for(const [k,c] of [[0,'#04130edd'],[.34,'#07211733'],[.54,'#0b1c1300'],[.71,'#031611dd'],[.9,'#041912'],[1,'#041912']])fade.addColorStop(k,c)
  g.fillStyle=fade;g.fillRect(0,0,1080,1440)
  g.strokeStyle='#dfc387b3';g.lineWidth=2;g.strokeRect(38,38,1004,1364)
  g.fillStyle='#f3d699';g.textAlign='center'
  g.drawImage(logo,501,79,78,76)
  g.font='38px Brush,serif';g.fillText('江西省博物馆',540,202)
  g.fillStyle='#f5eac7';g.font='136px Brush,serif';g.fillText(p.title,540,380)
  g.save()
  g.translate(540,856);g.scale(1,.103)
  const sh=g.createRadialGradient(0,0,0,0,0,380)
  sh.addColorStop(0,'#020d0bc9');sh.addColorStop(1,'#020d0b00')
  g.fillStyle=sh;g.fillRect(-390,-390,780,780)
  g.restore()
  try{
    stage.fit(960,540,.89,.86,.91,false,1.5)
    stage.render(homePose())
    g.drawImage(view,60,390,960,540)
  }finally{refit()}
  g.fillStyle='#f5d896';g.font='52px "Songti SC",SimSun,serif'
  g.fillText(p.label,540,1040)
  g.font='32px sans-serif'
  g.fillText(p.seal==='文创'?p.tag+'   ·   '+tints(p.id)[colors[p.id]||0][0]:p.seal+'   ·   '+p.material,540,1114)
  g.fillStyle='#e1e6db';g.font='30px sans-serif'
  let lines=['']
  for(const ch of p.intro){
    if(g.measureText(lines.at(-1)+ch).width>790&&!/[。？！，、]/.test(ch))lines.push('')
    lines[lines.length-1]+=ch
  }
  lines.forEach((l,i)=>g.fillText(l,540,1200+i*50))
  g.font='24px serif';g.fillStyle='#e1c284'
  g.fillText('赣 博 寻 珍     ·     A R  主 题 展',540,1354)
  const out=cvs.toDataURL('image/jpeg',.955)
  openPanel('纪念海报','<img class="captured" alt="'+p.title+'纪念海报" src="'+out+'"><div class="bar"><a download="赣博寻珍-'+p.title+'.jpg" class="primary" href="'+out+'">保存海报</a></div><small>也可在手机上长按图片保存。</small>')
 }catch(err){console.warn(err);notice('海报生成失败，请重新打开展品后再试')}
}
tap('souvenir',postcard)
const foyer=createFoyer({getTiger:()=>stage?.cache.get('01'),reduced,onArrive:()=>{
  if(!isFile)history.replaceState(null,'','?item='+current.id)
  document.title=current.label+' · 赣博寻珍'
  if(!reduced)$('#copy').animate([{opacity:0,translate:'0 20px'},{opacity:1,translate:'0 0'}],{duration:790})
}})
select(initial)
if(!$('#foyer').hidden)foyer.open()
if(params.get('ar')==='1')arOptions()
