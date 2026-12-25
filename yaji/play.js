/* 《五器雅集·唤醒令》 展厅内的个人互动 */
(() => {
'use strict'
const Y=window.Yaji
const {S,ids,asset,product,short,cap,seals,praise,guide,layouts,weather,stickers,bells,quick,ready,earned,count,available,selection,save,camera,scene}=Y
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s))
const main=$('#play'),dialog=$('#sheet'),inside=$('#inside')
const img=(id,cl='seal')=>`<img class="${cl}" draggable="false" alt="" src="${asset('yaji/'+id+'.svg')}">`
const art=id=>`<img draggable="false" src="${asset('art/'+id+'.webp')}" alt="">`
const btn=(action,label,cl='',arg='',extra='')=>`<button class="${cl}" data-act="${action}" data-n="${arg}" ${extra}>${label}</button>`
const scanIcon='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5M2 12h20M7 7h10v10H7Z"/></svg>'
const paperIcon='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M5 4h14v16H5zM8 7h8v7H8zM9 17h6"/></svg>'
const mode=()=>quick()?'快速':'完整'
const bookLabel=()=>quick()?'三器留念':'我的五器雅集册'
const bookButton=()=>btn('book',quick()?(count()>3?'选三器成卡':'生成三器纪念卡'):'翻开五器雅集册','primary')
let page='',ticket=0,current='',d,chosenMode='full',demo=false,blocked=false,pending='',toastTime,slip='',pick=[],introScan=''
const timers=new Set()
function later(ms,fn){
 const n=setTimeout(()=>{timers.delete(n);fn()},ms);timers.add(n);return n
}
function notice(msg){
 clearTimeout(toastTime)
 const t=$('#toast');t.textContent=msg;t.hidden=false;toastTime=setTimeout(()=>t.hidden=true,2600)
}
Y.notice=notice
function status(){
 $('#progress span').textContent='雅集印记 '+count()+'／5'
 $('#progress').setAttribute('aria-label',`雅集印记 ${count()}／5，查看印记与切换模式`)
 $('#progress').classList.toggle('met',ready())
 $('#progress').disabled=!S.mode
}
function close(){
 if(dialog.open)dialog.close()
 if(page==='level'&&scene.ready&&S.draft[current])Y.resume(current)
}
function sheet(title,content){
 Y.pause();inside.innerHTML='<h2>'+title+'</h2>'+content
 if(!dialog.open)dialog.showModal()
 dialog.scrollTop=0
}
dialog.oncancel=e=>{e.preventDefault();close()}
dialog.onclick=e=>{if(e.target===dialog){let r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()}}
function leave(next,keep=false){
 close();Y.pause();if(S.mode)save()
 timers.forEach(clearTimeout);timers.clear();++ticket
 if(!keep)camera.stop()
 scene.clear()
 current='';d=null;page=next;blocked=demo=false;pending=''
 main.className=next;$('#toast').hidden=true
 document.body.dataset.page=next
 status();window.scrollTo(0,0);return ticket
}
function gallery(home){
 const order=['04','02','05','06','03']
 return `<div class="vignette"><div class="moon"></div><div class="treasures">${order.map(id=>{
   const acquired=!!S.done[id]
   const a=home?'info':'choose'
   return btn(a,`<div class="pedestal"><i></i>${art(id)}</div>
   <b>${product(id).name}</b>${home?'':`<small>${S.draft[id]?'接着玩':acquired?'已唤醒':'小卡 '+id}</small>${acquired?img(id):''}`}`,'treasure t'+id,id)
 }).join('')}</div></div>`
}
function modes(chosen){
 return `<div class="modes">${['full','quick'].map((m,i)=>btn('mode',`<i></i><span>个人${i?'快速':'完整'}模式<small>${i?'任选三器 · 约 5 分钟':'五印成册 · 8–12 分钟'}</small></span>`,'',m,`aria-pressed="${m===chosen}"`)).join('')}</div>`
}
function start(){
 leave('welcome')
 main.innerHTML=`<section class="invitation"><div class="kicker">江西省博物馆 · 文创雅集</div><h1>五器雅集<span>·</span>唤醒令</h1>
 <p>五件文创里的记忆睡着了。<br class="narrow">一器一印，唤醒你的案上山河。</p></section>
 ${gallery(true)}
 <section class="launch">${modes(chosenMode)}
 ${btn('begin',img('crest')+'领取唤醒令','primary large')}
 <p class="small">${introScan?'已识别'+product(introScan).name+'，领令后继续互动。':'扫现场小卡或选用电子卡 · 进度保存在本机'}<button class="onDesk" data-act="paper">手机入口与打印卡</button></p></section>`
}
function hub(){
 leave('hub')
 const n=(quick()?3:5)-count()
 main.innerHTML=`<section class="invitation">
 <div class="kicker">${mode()}模式 · ${quick()?'任选三器':'五器成册'}</div>
 <h1>${ready()?(quick()?'三器留念':'五器雅集'):'唤醒哪一器'}</h1>
 <p>${ready()?'印记已齐，选一器留下纪念。':'随意选，动手收印。还差 '+n+' 枚。'}</p></section>
 ${gallery(false)}
 <section class="launch">
 <div class="actions">${ready()?bookButton():btn('scan',scanIcon+'扫描文创小卡','primary')}
 ${ready()?btn('scan',scanIcon+'继续扫码','secondary'):btn('choose',paperIcon+'用电子小卡','secondary')}</div>
 ${S.last&&S.draft[S.last]?btn('level','继续上次的'+product(S.last).name,'resume',S.last):''}
 <div class="under">${btn('journal','我的印记') }<i></i>${btn('modes','切换模式')}<i></i>${btn('help','怎么玩')}</div>
 </section>`
}
function selectMode(m){
 chosenMode=m
 $$('.modes button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.n===m))
}
function switchSheet(){
 chosenMode=S.mode
 sheet('切换模式',`<p>已经收下 ${count()} 枚印记。草稿、印记和已确认的作品都会保留。</p>${modes(chosenMode)}${btn('change','确认切换','primary wide')}`)
}
function journal(){
 if(!S.mode)return
 sheet('雅集印记 '+count()+'／5',`<p>${mode()}模式 · ${quick()?'快速 '+Math.min(3,count())+'／3':'收齐五印，留下你的雅集册。'}</p>
 <div class="logs">${ids.map((id,i)=>btn('choose',img(id)+`<span>${product(id).name}<small>${S.done[id]?seals[i]+' · '+Y.style(id):guide[i]}</small></span><em>${S.draft[id]?'接着玩':S.done[id]?'已唤醒':'待发现'}</em>`,S.done[id]?'earned':'',id)).join('')}</div>
 ${ready()?bookButton():btn('scan',scanIcon+' 扫描文创小卡','primary wide')}
 <div class="under">${btn('modes','切换模式')}<i></i>${btn('help','体验设置')}<i></i>${btn('feedback','留下反馈')}</div>
 <p class="small">本机纪念编号　${S.serial}</p>`)
}
function help(){
 sheet('怎样唤醒一器',`<p>任选 02 至 06 的小卡，站稳后把四角拍全。没有实卡时，在屏幕上选一张电子卡识别。</p>
 <p>按提示动一动文创，印记亮起才算完成。顺序自由，离卡保留进度。可以反复尝试，每一器只收一印。</p>
 <p>点右上角印记数查看草稿或切换节奏。清除浏览器数据或换设备后，进度可能无法恢复。</p>
 <p class="small">本场为独立文创设计体验。烟、光、铃动与雪景均为艺术演绎，印记仅供个人纪念。</p>
 ${btn('light',S.lightweight?'恢复流畅动画':'开启轻量画面','secondary wide')}
 <div class="under">${btn('paper','打印小卡')}<i></i>${btn('feedback','本次记录')}<i></i>${btn('clear','清空本次进度','danger')}</div>`)
}
function paper(){
 sheet('用手机玩',`<img class="entryCode" alt="五器雅集游戏入口二维码" src="${asset('yaji/entry.png')}"><p>用手机相机扫上面的入口码。领令后，点「扫描文创小卡」，对准纸卡或另一块屏幕上的卡面。</p>
 <p class="small">进度仅在当前浏览器保存，换设备会开启新的一程。</p>
 ${btn('pdf','下载两页 A4 识别卡','primary wide')}${S.mode?btn('choose','在此屏幕展示小卡','secondary wide'):''}`)
}
function chooser(id){
 if(id&&available(id))return level(id)
 const fresh=ids.filter(i=>!available(i))
 if(!fresh.length&&!id)return journal()
 slip=id||fresh[0]
 sheet('文创小卡',`<div class="cardList">${ids.map(i=>btn('slip',art(i)+short(i),'',i)).join('')}</div>
 <div class="cardView"><img id="slip" alt="文创小卡正面"><span></span></div>
 <p class="small" id="slipHint"></p><div class="actions" id="slipActs"></div>
 <div class="under">${btn('paper','手机入口与打印卡')}</div>`)
 displayCard(slip)
}
function displayCard(id){
 if(blocked||!ids.includes(id))return
 slip=id
 $$('.cardList button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.n===id))
 $('#slip').src=asset('target-src/'+id+'.png')
 $('#slipHint').textContent=guide[ids.indexOf(id)]
 $('#slipActs').innerHTML=btn('scan','扫实卡','secondary')+(available(id)?btn('level',S.draft[id]?'继续互动':'查看作品','primary',id):btn('read',scanIcon+'识别电子卡','primary'))
}
async function readCard(){
 if(blocked)return
 const card=$('#slip'),time=performance.now(),run=ticket
 blocked=true;card.parentNode.classList.add('reading')
 $('#slipHint').textContent='正在识别卡面…'
 try{
   const id=await camera.identify(card)
   if(run!==ticket||!card.isConnected||!dialog.open)return
   Y.discover(id,performance.now()-time);level(id)
 }catch{if(card.isConnected&&$('#slipHint'))$('#slipHint').textContent='识别未完成，请稍候再试。'}
 finally{blocked=false;card.parentNode?.classList.remove('reading')}
}
async function scan(){
 const run=leave('scan'),start=performance.now()
 main.innerHTML=`<section id="scanner"><div class="finder"><span></span></div>
 <div class="scanNote"><strong id="scanStatus" role="status">请允许使用相机</strong><p>只识别 02 至 06 的文创卡，画面留在本机。</p></div>
 <div class="actions">${btn('hub','收起相机','secondary')}${btn('scan','重试','secondary','', 'id="retryCam" hidden')}${btn('choose','用电子小卡','primary')}</div></section>`
 const info=s=>{if(run===ticket)$('#scanStatus').textContent=s}
 later(8500,()=>{if(run===ticket&&camera.live){info('拍全四个角，避开反光。也可换一张电子卡。');$('#retryCam').hidden=false}})
 try{
   await camera.scan($('#scanner'),info,id=>{
     if(run!==ticket)return
     Y.discover(id,performance.now()-start);level(id,true)
   })
 }catch(e){if(run===ticket){info(e.message);$('#retryCam').hidden=false;$('#scanner').classList.add('error')}}
}

const surface=()=>'<img alt="" class="still" draggable="false"><div class="fallback" hidden></div>'
function tracked(yes){
 const h=$('#model')
 if(!h||!$('#tracking')||($('#tracking').textContent&&h.classList.contains('tracked')===yes))return
 h.classList.toggle('tracked',yes)
 $('#tracking').textContent=yes?'已跟随小卡':'小卡暂时离开，进度还在'
 scene.request()
}
async function level(id,ar=false){
 if(!available(id))return
 const run=leave('level',ar===true)
 current=id;d=S.draft[id]||S.done[id]
 S.last=S.draft[id]?id:'';save()
 const i=ids.indexOf(id)
 main.innerHTML=`<div class="levelBar">${btn('hub','换一器','secondary compact')}
 <div class="centerTitle"><span>${id}　${product(id).kind}</span><h2>${product(id).name}</h2></div>
 ${btn('levelHelp','提示','secondary compact')}</div>
 <section class="levelBody"><div class="display">
 <div id="model" class="surface"><div class="orb"></div><div class="base"></div>${surface()}<div id="sticker"></div></div>
 <div class="viewTools">${ar?'<span id="tracking"></span>'+btn('table','桌面继续'):btn('scan','相机识卡')}<i></i>${btn('center','复位视角')}</div>
 </div>
 <section class="desk">
 <div class="deskTop">${img(id)}<span>${seals[i]}</span><small id="step">${quick()?'快速 '+Math.min(count(),3)+'／3':'完整模式'}</small>
 ${btn('restart','重来')}</div>
 <div id="controls"><p>正在准备${short(id)}…</p></div>
 </section></section>`
 if(ar)camera.mount($('#model'),tracked)
 gestures($('#model'),false)
 const late=later(5200,()=>{if(!scene.ready)$('#controls').innerHTML=`<p>${guide[i]}模型还在准备。</p>${btn('restartLoad','重新加载','secondary')} ${btn('hub','先玩别件','secondary')}`})
 if(!await scene.show($('#model'),id,d)||run!==ticket)return
 clearTimeout(late)
 if(S.draft[id]&&!dialog.open)Y.resume(id)
 controls()
 if(S.draft[id]&&id==='04'&&d.struck&&d.index<3)playOrder()
 if(!S.done[id]&&S.stats[id]?.stage===1){
   const tag=$('.centerTitle span')
   tag.textContent='已发现 · '+product(id).kind
   later(2250,()=>{tag.textContent=id+'　'+product(id).kind})
 }
}
function levelHelp(){
 const hints=[
 '按「提起炉盖」，看看烟往哪里走。找出向上回旋的那一条线，选错也可以再看。',
 '先点灯。慢慢调亮，让窗格清楚，再往回调到屋檐也看得见。建议在 45 到 65 之间试试。',
 '先轻拨，三只铃会依次亮起。点「再看一次」可重播。按横排提示点下方的铃，点对的步骤会保留。',
 '先收扇，选一幅山水。开扇到六成以上，再挪一挪山。也可以移回正中，留白由你定。',
 '按三次「拧一下」或顺时针划动。等雪落下，再选一场雪和一枚小贴纸。'
 ]
 sheet(product(current).name,`<p>${hints[ids.indexOf(current)]}</p><p>单指左右拖动可转动模型，双指可缩放。每一步也能用下方按钮完成。</p>${btn('close','我来试试','primary wide')}<div class="under">${btn('light',S.lightweight?'恢复流畅动画':'开启轻量画面')}<i></i>${btn('modes','切换模式')}</div>`)
}
const grouped=(key,values,value)=>`<div class="grouped">${values.map((s,n)=>btn(key,s,'',n,'aria-pressed="'+(n===value)+'"')).join('')}</div>`
const slider=(key,label,min,max,step=5)=>`<div class="slider"><div><label for="${key}">${label}</label><output id="num-${key}">${d[key]}${key==='offset'?'':'%'}</output></div>${btn('adjust','−','',key+'-'+step,'aria-label="减少'+label+'"')}<input type="range" aria-label="${label}" id="${key}" value="${d[key]}" min="${min}" max="${max}" step="1">${btn('adjust','＋','',key+'+'+step,'aria-label="增加'+label+'"')}</div>`
const stickerShape=[
 '<path d="M9 41L39 8M27 21L23 6M28 21L43 24M17 32L12 15M17 32L33 35M35 13L33 6M35 14L46 15"/>',
 '<path d="M36 5A20 20 0 1 0 43 35A20 20 0 0 1 36 5Z"/>',
 '<path d="M12 15L24 8L36 15ZM16 16V35H32V16M20 36V41M28 36V41M24 21V30M20 25H28M24 3V8"/>'
]
Y.stickerPaths=stickerShape.map(s=>s.match(/d="([^"]+)"/)[1])
const stickerIcon=n=>`<svg viewBox="0 0 48 48" aria-hidden="true">${stickerShape[n]}</svg>`
function mainAct(act,s){return btn(act,s,'primary wide')}
function controls(){
 if(page!=='level'||!scene.ready)return
 const id=current,i=ids.indexOf(id),done=!S.draft[id]
 $('.deskTop').classList.toggle('earned',!!S.done[id])
 $('[data-act="restart"]').hidden=done
 const tip=`<div class="direct" role="status" id="hint"></div>`
 let html=''
 if(done){
   html=`<div class="success">${img(id)}<div><h3>${praise[i]}</h3><p>${seals[i]}已点亮 · ${Y.style(id)}</p></div></div>
    <div class="actions">${btn('replay','再玩一次','secondary')}${ready()?bookButton():btn('hub','去找下一器','primary')}</div>`
 }else if(pending==='replace'||(S.done[id]&&Y.passes(id,d)&&['02','04'].includes(id))){
   html=`<h3>换成这次的样式？</h3><p>旧印记一直都在，只更新作品。</p><div class="actions">${btn('keep','保留原作','secondary')}${btn('accept','用这一次','primary')}</div>`
 }else if(id==='02'){
   if(d.lid<100)html='<h3>沿着虎钮，轻提炉盖</h3><p>往上拖动，或按下方按钮，让烟丝升起来。</p>'+mainAct('lid','提起炉盖')+tip
   else{
     let paths=['M10 39H52V30H26V19H53V9H9','M4 25Q11 12 19 25T34 25T49 25T64 25']
     paths.splice(d.smoke,0,'M30 44C55 29 8 28 29 16C39 11 36 8 31 4M40 39C50 27 27 27 42 19')
     html='<h3>哪一道线，像刚才的轻烟？</h3><div class="symbols">'+paths.map((p,n)=>btn('smoke',`<svg viewBox="0 0 68 48"><path d="${p}"/></svg>`,'',n,`aria-label="图案${n+1}，${n===d.smoke?'向上轻绕':p.includes('H')?'方折':'横向起伏'}"`)).join('')+'</div>'+tip
   }
 }else if(id==='03'){
   html=d.on?'<h3>找到一窗暖光</h3>'+slider('light','灯火亮度',0,100)+'<div class="targets"></div>'+tip+mainAct('finish','留住这束光'):'<h3>月窗还暗着</h3><p>点亮灯芯，留意窗里的格子和檐角的线。</p>'+mainAct('lightOn','点亮夜灯')
 }else if(id==='04'){
   if(!d.struck)html='<h3>让三只铃错落相过</h3><p>横向轻拨，看看哪一只铃先亮。</p>'+mainAct('chime','轻拨风铃')
   else html=`<div class="bellHead"><h3>跟着光，依次点铃</h3>${btn('order','再看一次')}</div><div class="order">${d.order.split('').map((v,n)=>`<span class="${n<d.index?'yes':''}">${n<d.index?'✓ ':''}${bells[v]}</span>`).join('<i></i>')}</div>${grouped('bell',bells.map(n=>n+'铃'),-1)}${tip}`
 }else if(id==='05'){
   if(!d.closed)html='<h3>先收拢，再展开青山</h3><p>合起扇骨，再为这幅山水找个位置。</p>'+mainAct('fold','收拢折扇')
   else html='<h3>你想怎样留白？</h3>'+grouped('layout',layouts,d.layout)+(d.layout<0?'<p>选一种构图，再亲手调整开度和位置。</p>':slider('opening','展开度',0,100,10)+slider('offset','山的位置',-100,100,10)+tip+mainAct('finish','留作扇面'))
 }else if(id==='06'){
   if(d.turn<3)html=`<h3>给小楼上弦　${d.turn}／3</h3><div class="turns">${[0,1,2].map(n=>'<i class="'+(n<d.turn?'lit':'')+'"></i>').join('')}</div><p>顺时针划动，或再拧 ${3-d.turn} 下。</p>${mainAct('wind','拧一下')}`
   else html='<h3>选一场雪，贴一枚纪念</h3>'+grouped('snow',weather,d.snow)+grouped('sticker',stickers.map((s,n)=>stickerIcon(n)+s),d.sticker)+tip+mainAct('finish','收藏雪景')
 }
 $('#controls').innerHTML=html
 update()
}
function hint(s){
 if($('#hint'))$('#hint').textContent=s
}
function update(){
 const id=current
 scene.update()
 if(page!=='level')return
 const m=$('#model')
 m.classList.toggle('night',id==='06'&&d.snow===2)
 m.classList.toggle('mist',id==='02'&&d.lid===100&&!scene.model)
 m.style.setProperty('--warm',id==='03'&&d.on?(d.light/100)**2:0)
 $('#sticker').innerHTML=id==='06'&&d.sticker>=0?stickerIcon(d.sticker):''
 if($('#light')){
   $('.targets').innerHTML=['窗格清楚','檐角分明','亮处柔和'].map((s,n)=>`<span class="${[d.light>=45,d.light<=70,d.light<=65][n]?'yes':''}">${s}</span>`).join('')
   hint(d.light<45?'再亮一点，找找窗心。':d.light>65?'稍稍调暗，留住檐角的线。':'窗格清楚，檐影也刚刚好。')
 }
 if($('#opening'))hint(d.opening<60?'展开到六成，让山水露出来。':!d.moved?'再挪一挪山峰，也可以调回正中。':'山的位置，由你定。')
 if(id==='06'&&d.turn===3)hint(d.snow<0?'选一场喜欢的雪。':d.sticker<0?'给雪景添一枚小贴纸。':'可以收藏这场雪了。')
 const confirm=$('[data-act="finish"]')
 if(confirm)confirm.disabled=!Y.passes(id,d)
}
function changeField(key,value){
 const el=$('#'+key)
 if(!el||!S.draft[current]||d[key]===cap(Math.round(value),+el.min,+el.max))return
 d[key]=cap(Math.round(value),+el.min,+el.max)
 el.value=d[key]
 $('#num-'+key).textContent=d[key]+(key==='offset'?'':'%')
 d[{light:'tuned',opening:'spread',offset:'moved'}[key]]=true
 Y.action(current,Y.passes(current,d)?4:3);update()
}
main.oninput=e=>{if(e.target.matches('.slider input'))changeField(e.target.id,Number(e.target.value))}

function finish(accept=false){
 if(!S.draft[current]||!Y.passes(current,d))return
 if(!accept&&S.done[current]){pending='replace';controls();return}
 const isNew=!S.done[current]
 if(!Y.complete(current,accept))return
 pending='';status();controls()
 if(isNew&&!scene.reduce())$('#progress').animate([{scale:1},{scale:1.08},{scale:1}],{duration:750})
}
function lift(){
 if(d.lid===100)return
 d.lid=100;Y.action(current);update()
 $('#controls').innerHTML='<h3>烟丝绕过虎钮…</h3><p>看看这缕烟往哪里走。</p>'
 later(scene.reduce()?90:1150,controls)
}
function playOrder(){
 if(demo||!S.draft[current]||!d.struck||!$('.order'))return
 demo=true;scene.strike()
 const ticks=scene.reduce()?610:850
 const bs=$$('[data-act="bell"]'),chips=$$('.order span')
 bs.forEach(b=>b.disabled=true);$('[data-act="order"]').disabled=true
 hint('先看三铃交错，再记住亮起的顺序。')
 d.order.split('').forEach((i,n)=>later(640+n*ticks,()=>{
   bs.forEach((b,k)=>b.classList.toggle('glowing',k===+i))
   chips.forEach((el,k)=>el.classList.toggle('glowing',k===n))
   scene.strike(+i);hint(bells[i]+'铃')
 }))
 later(640+3*ticks,()=>{demo=false;controls();hint('按上面的次序，从第 '+(d.index+1)+' 格接着点。')})
}
function step(act,n){
 if(page!=='level'||!S.draft[current]||!scene.ready||pending)return
 if(act==='adjust'){
   const [,key,delta]=n.match(/^([a-z]+)([+-]\d+)$/)||[]
   if(key)changeField(key,d[key]+Number(delta))
   return
 }
 if(act==='finish')return finish()
 n=Number(n)
 if(current==='02'){
  if(act==='lid')return lift()
  if(act==='smoke'&&d.lid===100){
   if(n!==d.smoke){Y.action(current,3,true);hint('看看烟往哪里走，再试一次。');return}
   d.choice=n;return finish()
  }
 }
 if(current==='03'&&act==='lightOn'){d.on=true;Y.action(current);controls()}
 if(current==='04'){
  if(act==='chime'&&!d.struck){
    d.struck=true;Y.action(current);controls();playOrder()
  }
  if(act==='order')playOrder()
  if(act==='bell'&&d.struck&&!demo){
    scene.strike(n)
    if(n!==+d.order[d.index]){Y.action(current,3,true);hint('上一步还在，再看看第 '+(d.index+1)+' 格。');return}
    d.index++
    if(d.index===3)finish()
    else{Y.action(current,3);controls();hint('对了，下一只呢？')}
  }
 }
 if(current==='05'){
   if(act==='fold'&&!d.closed){
     d.closed=true;d.opening=0;Y.action(current);controls()
   }
   if(act==='layout'&&d.closed&&n!==d.layout){
     d.layout=n;d.offset=0;d.moved=false;Y.action(current,3);controls()
   }
 }
 if(current==='06'){
   if(act==='wind'&&d.turn<3){
     d.turn++;Y.action(current);controls()
   }else if(d.turn===3&&['snow','sticker'].includes(act)){
     d[act]=n;Y.action(current,Y.passes(current,d)?4:3);controls()
   }
 }
}
function gestures(el,photo){
 const active=new Map()
 let start
 const p=scene.pose
 el.onpointerdown=e=>{
   if(!scene.ready)return
   el.setPointerCapture(e.pointerId)
   start={x:e.clientX,y:e.clientY,top:d?.lid||0,angle:0,multi:active.size>0}
   active.set(e.pointerId,[e.clientX,e.clientY])
 }
 el.onpointermove=e=>{
   if(!active.has(e.pointerId))return
   const [x,y]=active.get(e.pointerId),dx=e.clientX-x,dy=e.clientY-y
   const can=!photo&&!!S.draft[current]
   if(active.size>=2){
    const [xx,yy]=Array.from(active.values()).find(a=>a!==active.get(e.pointerId))
    const k=Math.hypot(xx-e.clientX,yy-e.clientY)/Math.max(1,Math.hypot(xx-x,yy-y))
    p.zoom=cap(p.zoom*k,.52,photo?1.5:2)
   }else if(photo){
    p.x=cap(p.x+dx/el.clientWidth,-.37,.37);p.y=cap(p.y+dy/el.clientHeight,-.38,.38)
   }else if(can&&current==='02'&&d.lid<100&&Math.abs(e.clientY-start.y)>Math.abs(e.clientX-start.x)){
    d.lid=cap(Math.round(start.top+(start.y-e.clientY)/Math.min(1.5,el.clientHeight*.0035)),0,99)
    if(d.lid>=80)lift()
   }else if(can&&current==='04'&&!d.struck&&Math.abs(e.clientX-start.x)>30)step('chime')
   else if(can&&current==='06'&&d.turn<3){
    const r=el.getBoundingClientRect(),cx=r.x+r.width/2,cy=r.y+r.height/2
    const a=Math.atan2(e.clientY-cy,e.clientX-cx)-Math.atan2(y-cy,x-cx)
    if(Math.hypot(x-cx,y-cy)>28)start.angle=Math.max(0,start.angle+Math.atan2(Math.sin(a),Math.cos(a)))
    if(start.angle>=Math.PI/2){start.angle-=Math.PI/2;step('wind')}
   }else if(current!=='04'||photo){
    p.yaw-=dx*.009;p.pitch=cap(p.pitch+dy*.006,-.65,1.1)
   }
   active.set(e.pointerId,[e.clientX,e.clientY]);scene.update()
 }
 el.onpointerup=e=>{
   active.delete(e.pointerId)
   if(photo||!start||!S.draft[current]||start.multi)return
   if(current==='02')save()
   if(Math.hypot(start.x-e.clientX,start.y-e.clientY)>12)return
   if(current==='03'&&!d.on)step('lightOn')
   if(current==='04'&&d.struck&&!demo){
     const r=el.getBoundingClientRect(),w=Math.min(r.width*.89,r.height*.68)*p.zoom
     const loc=(e.clientX-r.x-r.width/2)/w
     step('bell',loc<-.125?0:loc>.125?2:1)
   }
 }
 el.onpointercancel=el.onlostpointercapture=e=>active.delete(e.pointerId)
 el.onwheel=e=>{e.preventDefault();p.zoom=cap(p.zoom*Math.exp(-e.deltaY*.001),.52,photo?1.5:2);scene.update()}
}
function replay(){
 const id=current
 if(!id)return
 S.draft[id]=Y.fresh(id);save();level(id,camera.marking)
}
function pickThree(){
 pick=selection().slice()
 sheet('哪三器入卡？',`<p>请勾选三件。其余印记照常保留。</p><div class="logs">${earned().map(id=>btn('pick',img(id)+product(id).name+'<em></em>','',id)).join('')}</div>${btn('confirmPick','生成三器纪念卡','primary wide')}`)
 showPick()
}
function showPick(){
 $$('[data-act="pick"]').forEach(b=>{
  const yes=pick.includes(b.dataset.n)
  b.setAttribute('aria-pressed',yes)
  b.querySelector('em').textContent=yes?'✓ 入卡':'未选'
 })
 const b=$('[data-act="confirmPick"]')
 b.disabled=pick.length!==3;b.textContent='确认入卡 '+pick.length+'／3'
}
let mainId='',exported='',taking=false
async function book(repick=false){
 if(!ready())return hub()
 if(quick()&&count()>3&&(repick||selection().length!==3))return pickThree()
 const run=leave('book')
 const ids=selection()
 if(!ids.includes(mainId))mainId=ids.includes('05')?'05':ids[0]
 main.innerHTML=`<section class="results">
 <div id="print"><span>正在装订纪念作品…</span></div>
 <div class="resultText"><div class="kicker">${mode()}模式 · ${quick()?'三印成卡':'五印成册'}</div>
 <h2>${bookLabel()}</h2><p>${Y.verse(ids)}</p>
 <div class="actions">${btn('photo','拍 AR 合影','primary')}${btn('download','保存到本机','secondary','','disabled')}</div>
 <div class="under">${btn('hub','回到雅集')}<i></i>${btn('feedback','留下反馈')}${quick()&&count()>3?'<i></i>'+btn('pickThree','重选三器'):''}</div>
 <small>长按图片也可保存 · 仅作个人纪念</small></div></section>`
 try{
   let url=await Y.makePrint(ids)
   if(run!==ticket)return
   exported=url
   $('#print').innerHTML=`<img src="${url}" alt="${bookLabel()}，${ids.map(id=>short(id)+Y.style(id)).join('，')}">`
   $('[data-act="download"]').disabled=false
 }catch(e){if(run===ticket)$('#print').innerHTML=btn('book','再生成一次','secondary')}
}
async function photo(id=mainId){
 if(!selection().includes(id))return
 const stillLive=page==='photo'&&camera.live
 const run=leave('photo',stillLive)
 mainId=id;taking=false
 const others=selection().filter(i=>i!==id)
 main.innerHTML=`<section class="results">
 <div id="frame" class="surface" data-total="${selection().length}">${surface()}${others.map(n=>img(n,'orbit')).join('')}<div class="snapText">${id==='06'?stickerIcon(S.done[id].sticker):''}${short(id)}　·　${Y.style(id)}</div></div>
 <div class="resultText">
 <h2>选一器，入画</h2>
 <div class="subjects">${selection().map(n=>btn('subject',art(n)+short(n),'',n,'aria-pressed="'+(n===id)+'"')).join('')}</div>
 <p id="capHint">拖动摆放，双指缩放。请站稳，避开旁人。</p>
 <div class="refine">${btn('smaller','−','','','aria-label="缩小"')}${btn('larger','＋','','','aria-label="放大"')}${btn('rotate','转一转')}${btn('center','复位')}${btn('flip','换镜头','','','hidden')}</div>
 <div class="actions" id="cameraBar"><small>准备模型中…</small></div><div class="under">${btn('bookBack','回到作品')}<i></i>${btn('illustration','只留插画卡')}</div>
 </div></section>`
 const box=$('#frame')
 if(stillLive)camera.mount(box,()=>{})
 gestures(box,true)
 if(!await scene.show(box,id,S.done[id],true)||ticket!==run)return
 cameraButtons()
}
function cameraButtons(){
 if(!$('#cameraBar'))return
 $('#cameraBar').innerHTML=camera.live?btn('snap','拍一张','primary')+btn('camOff','关闭相机','secondary'):btn('camOn','打开相机合影','primary')
 $('[data-act="flip"]').hidden=!camera.live
}
async function camOn(front=false){
 const run=ticket
 $('#capHint').textContent='相机画面只用于本机合影。'
 try{
  await camera.camera($('#frame'),front)
  if(run===ticket)$('#capHint').textContent='拖动模型，给自己留个位置。站稳后拍一张。'
 }catch(e){if(run===ticket)$('#capHint').textContent='未能开启相机，请检查权限，或选「只留插画卡」。'}
 if(run===ticket)cameraButtons()
}
async function snap(live){
 if(taking||!scene.ready||page!=='photo')return
 if(live&&!camera.live){cameraButtons();return}
 const run=ticket
 taking=true
 try{
   const url=await Y.makePrint(selection(),mainId,live)
   if(ticket!==run)return
   camera.stop();cameraButtons()
   exported=url
   sheet(live?'我的 AR 合影':'我的插画纪念卡',`<img class="preview" src="${url}" alt="纪念卡预览"><div class="actions">${btn(live?'retake':'close',live?'重拍':'再调整','secondary')}${btn('download','保存到本机','primary')}</div><p class="small">也可长按图片保存。照片不会自动上传。</p>`)
 }catch{notice('没有生成图片，请稍候再试。')}
 finally{taking=false}
}

function feedback(){
 const s=S.feedback
 const issues=['很顺畅','识别小卡','动手操作','找到提示','调整画面','保存作品']
 const progress=['未开始','已发现','首次操作','调整或选择','待确认','已完成']
 const list=ids.filter(id=>S.stats[id])
 sheet('这一程，最想再玩哪一件？',`<div class="cardList">${ids.map(id=>btn('best',art(id)+short(id),'',id,`aria-pressed="${s?.best===id}"`)).join('')}</div>
 <p>哪一步让你停了一下？</p><div class="issues">${issues.map((v,i)=>btn('issue',v,'',i,`aria-pressed="${s?.issue===i}"`)).join('')}</div>
 ${btn('saveFeedback','记在本机','primary wide')}
 <p class="small">自愿填写，不作评分。愿意分享时，可以把本页出示给现场工作人员。</p>
 <details><summary>查看本次体验记录</summary><p class="small">${mode()}模式 · 切换 ${S.switches} 次 · ${count()} 枚印记</p>
 ${list.map(id=>{const r=S.stats[id];return `<p class="small">${short(id)}　${progress[r.stage]||'待续'} · 识别 ${(r.discovery/1000).toFixed(1)} 秒 · 互动 ${Math.round(r.ms/1000)} 秒 · 再试 ${r.retry} 次</p>`}).join('')||'<p>尚未发现小卡。</p>'}</details>`)
}
const handlers={
 paper,pdf(){
   const a=document.createElement('a')
   a.href=asset('yaji/cards.pdf');a.download='五器雅集-游戏入口与识别卡.pdf'
   document.body.appendChild(a);a.click();a.remove()
 },
 mode:selectMode,
 begin(){
  Y.begin(chosenMode)
  if(introScan){Y.discover(introScan);level(introScan);introScan=''}
  else hub()
  if(!Y.stored())notice('浏览器未能存档，进度仅本次有效。')
 },
 info(id){sheet(product(id).name+' · '+product(id).kind,`<div class="about">${art(id)}</div><p>${guide[ids.indexOf(id)]} 完成互动可收下${seals[ids.indexOf(id)]}。</p>${btn('close','回到唤醒令','primary wide')}`)},
 hub,scan,close,help,journal,levelHelp,choose:chooser,slip:displayCard,read:readCard,level:id=>level(id),
 modes:switchSheet,
 change(){
   Y.begin(chosenMode);close();status()
   if(page==='level'){if($('#step'))$('#step').textContent=quick()?'快速 '+Math.min(count(),3)+'／3':'完整模式';if(!S.draft[current])controls()}
   else if(page!=='scan')hub()
   if(ready()&&quick())return count()>3?pickThree():book()
   notice('已切换为'+mode()+'模式，印记都在。')
 },
 table(){
   camera.stop();tracked(false);scene.refit()
   $('.viewTools').innerHTML=btn('scan','相机识卡')+'<i></i>'+btn('center','复位视角')
 },
 light(){S.lightweight=!S.lightweight;save();close();scene.refit();notice(S.lightweight?'已开启轻量画面':'已恢复动画设置')},
 clear(){sheet('清空这张唤醒令？',`<p>将删除本次印记、作品选择和体验记录。已下载的作品和展厅收藏不受影响。</p><div class="actions">${btn('close','取消','secondary')}${btn('erase','确认清空','secondary danger')}</div>`)},
 erase(){Y.reset();chosenMode='full';start()},
 replay,restartLoad:()=>level(current,camera.marking),
 restart(){sheet('只重来这一器？',`<p>将清除本轮草稿，已得到的印记与原作保留。</p><div class="actions">${btn('close','取消','secondary')}${btn('replay','重新开始','primary')}</div>`)},
 accept:()=>finish(true),
 keep(){delete S.draft[current];save();level(current,camera.marking)},
 book:()=>book(true),bookBack:()=>book(),pickThree,
 pick(id){
  if(pick.includes(id))pick=pick.filter(n=>n!==id)
  else if(pick.length<3)pick.push(id)
  else {inside.querySelector('p').textContent='先取消一件，再选入这一件。';return}
  showPick()
 },
 confirmPick(){if(pick.length===3){S.selected=pick;save();book()}},
 download(){
   if(!exported)return
   const a=document.createElement('a')
   a.href=exported;a.download=`五器雅集-${page==='photo'?short(mainId):bookLabel()}-${Y.date('')}.jpg`
   document.body.appendChild(a);a.click();a.remove()
 },
 photo:()=>photo(),subject:id=>photo(id),camOn:()=>camOn(),flip:()=>camOn(!camera.front),
 camOff(){camera.stop();cameraButtons();$('#capHint').textContent='相机已关闭，仍可生成插画纪念卡。'},
 center(){scene.center();scene.update()},
 smaller(){scene.pose.zoom=Math.max(.52,scene.pose.zoom-.1);scene.update()},
 larger(){scene.pose.zoom=Math.min(1.5,scene.pose.zoom+.1);scene.update()},
 rotate(){scene.pose.yaw+=.47;scene.update()},
 snap:()=>snap(true),illustration:()=>snap(false),retake(){const front=camera.front;close();camOn(front)},
 feedback,
 best:id=>check('best',id),issue:i=>check('issue',i),
 saveFeedback(){
  const best=$('[data-act="best"][aria-pressed="true"]')?.dataset.n
  const issue=$('[data-act="issue"][aria-pressed="true"]')?.dataset.n
  if(!best||issue==null){inside.querySelector('.small').textContent='请各选一项。';return}
  S.feedback={best,issue:+issue};save();close();notice('谢谢你，已记下这次感受。')
 }
}
function check(key,v){
 $$('[data-act="'+key+'"]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.n===v))
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-act]')
 if(!b||b.disabled)return
 const {act,n}=b.dataset
 if(handlers[act])handlers[act](n)
 else step(act,n)
})
function sleep(){
 Y.pause();if(S.mode)save()
 if(camera.marking&&page==='level')handlers.table()
 else camera.stop()
 if(page==='photo')cameraButtons()
 if(page==='scan'){if($('#retryCam'))$('#retryCam').hidden=false;$('#scanStatus').textContent='取景已暂停，点重试继续。'}
}
addEventListener('pagehide',sleep)
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)sleep()
 else{if(scene.ready&&!dialog.open&&S.draft[current])Y.resume(current);scene.request()}
})
const from=new URLSearchParams(location.search).get('from')
$('#back').href=(window.HALL_FILE||'gallery.html')+'?item='+(/^0[1-8]$/.test(from)?from:'02')
$('#fireflies').innerHTML=Array.from({length:31},(_,i)=>`<i style="left:${(i*41)%100}%;top:${25+(i*27)%57}%;animation-delay:-${i%9}s;animation-duration:${5+i%6}s"></i>`).join('')
try{
 const found=JSON.parse(sessionStorage.getItem('yaji-found'))
 sessionStorage.removeItem('yaji-found')
 if(ids.includes(found?.id)&&Date.now()-found.time<60000)introScan=found.id
}catch{}
if(!S.mode)start()
else if(introScan){Y.discover(introScan);level(introScan);introScan=''}
else hub()
})()
