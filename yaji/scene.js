/* 共用展厅的灯光、模型、部件与识别库。所有取景和合成都留在本机。 */
(() => {
'use strict'
const Y=window.Yaji,{S,asset,picture,product,cap}=Y
const reduce=()=>matchMedia('(prefers-reduced-motion:reduce)').matches||S.lightweight
const delay=ms=>new Promise(ok=>setTimeout(ok,ms))
let mind,db,video,stream,tracker,camId=0,card=null,matchId='',onStatus,front=false
const stopTracks=s=>s?.getTracks().forEach(t=>t.stop())
function stop(){
 camId++
 tracker?.dispose();tracker?.worker?.terminate?.();tracker=null
 stopTracks(stream);stream=null
 if(video){video.srcObject=null;video.remove();video=null}
 card=null;matchId='';onStatus=null
}
async function camera(box,self=false){
 stop()
 const ticket=camId
 if(!navigator.mediaDevices?.getUserMedia)throw Error('请用手机浏览器打开 HTTPS 展厅，或试试电子卡。')
 try{
  const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:self?'user':'environment'},width:{ideal:1280},height:{ideal:960}}})
  if(ticket!==camId){stopTracks(media);return}
  stream=media
  const v=video=document.createElement('video')
  front=(media.getVideoTracks()[0].getSettings?.().facingMode|| (self?'user':'environment'))==='user'
  v.className=front?'mirror':'';v.playsInline=true;v.muted=true;v.autoplay=true;v.srcObject=media
  box.prepend(v);await v.play()
  if(ticket===camId)return v
 }catch(e){
  if(ticket!==camId)return
  stop()
  throw Error(e.name==='NotAllowedError'?'相机权限未打开，可在浏览器设置里允许访问。':'没有可用的相机。请检查设备，或关闭其他相机应用。')
 }
}
function mindLib(){
 if(window.MINDAR?.IMAGE?.Controller)return Promise.resolve()
 if(!mind)mind=new Promise((ok,no)=>{
   const src=document.createElement('script')
   src.src=asset('vendor/mindar-image-aframe.prod.js')
   src.onload=ok;src.onerror=()=>{mind=null;no(Error('识别组件未载入，请重试。'))}
   document.head.append(src)
 })
 return mind
}
async function database(){
 if(!db)db=fetch(asset('assets/targets.mind')).then(r=>{
  if(!r.ok)throw Error('识别库正在加载，请稍候重试。')
  return r.arrayBuffer()
 }).catch(e=>{db=null;throw e})
 return db
}
async function scan(box,notice,found){
 const v=await camera(box)
 if(!v)return
 const ticket=camId
 try{
   notice('正在准备文创识别库…')
   const [buffer]=await Promise.all([database(),mindLib()])
   if(ticket!==camId)return
   // MindAR 的像素读取器使用 HTML 宽高，CSS 布局尺寸不会自动同步到这两个属性。
   v.width=v.videoWidth;v.height=v.videoHeight
   const ctrl=tracker=new MINDAR.IMAGE.Controller({
    inputWidth:v.videoWidth,inputHeight:v.videoHeight,maxTrack:1,filterMinCF:.001,filterBeta:.01,missTolerance:5,warmupTolerance:4,
    onUpdate:({type,targetIndex,worldMatrix})=>{
      if(type!=='updateMatrix'||ticket!==camId)return
      const id=String(targetIndex+1).padStart(2,'0')
      if(!Y.ids.includes(id)){
       if(!matchId)notice(worldMatrix?'这是文物卡，请换一张 02 至 06 的文创小卡。':'把一张文创卡完整放进框里')
       return
      }
      if(matchId&&matchId!==id)return
      if(!worldMatrix){card=null;onStatus?.(false);return}
      const [w,h]=ctrl.markerDimensions[targetIndex]
      const pose=new THREE.Matrix4().fromArray(worldMatrix)
      pose.multiply(new THREE.Matrix4().makeTranslation(w/2,h/2,0))
      pose.scale(new THREE.Vector3(w,w,w))
      card={pose,projection:ctrl.getProjectionMatrix()}
      if(!matchId){
        matchId=id
        found(id)
      }else onStatus?.(true)
    }
   })
   ctrl.addImageTargetsFromBuffer(buffer.slice(0))
   await ctrl.dummyRun(v)
   if(ticket!==camId)return
   notice('站稳，把一张文创卡完整放进框里')
   ctrl.processVideo(v)
 }catch(e){
   if(ticket!==camId)return
   stop();throw Error('识别库未能启动。可重试或换用电子小卡。')
 }
}
// 电子卡也通过比对卡面发现器物，不按按钮序号发放进度。
let templates
function samples(img){
 const c=document.createElement('canvas');c.width=48;c.height=64
 const g=c.getContext('2d',{willReadFrequently:true})
 g.drawImage(img,0,0,48,64)
 return g.getImageData(0,0,48,64).data
}
async function identify(img){
 if(!templates)templates=Promise.all(Y.ids.map(id=>picture('target-src/'+id+'.png').then(samples))).catch(e=>{templates=null;throw e})
 const [all]=await Promise.all([templates,delay(reduce()?80:820),img.decode()])
 const a=samples(img)
 const scores=all.map(b=>{
  let sum=0
  for(let i=0;i<a.length;i+=4)sum+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])
  return sum/(a.length*.75)
 })
 const best=Math.min(...scores)
 if(best>9)throw Error('请完整显示一张文创小卡。')
 return Y.ids[scores.indexOf(best)]
}
Y.camera={stop,camera,scan,identify,get live(){return !!(video?.videoWidth&&stream?.active)},get video(){return video},get front(){return front},get marking(){return !!tracker},get tracked(){return !!card},
 mount(box,fn){if(video){box.prepend(video);video.play().catch(()=>{});onStatus=fn;fn(!!card)}}}

function snowfield(root){
 const T=THREE,N=210,buff=new T.BufferGeometry(),coords=new Float32Array(N*3)
 const dot=document.createElement('canvas');dot.width=dot.height=32
 const g=dot.getContext('2d')
 const gradient=g.createRadialGradient(16,16,0,16,16,16)
 gradient.addColorStop(0,'white');gradient.addColorStop(.48,'#ffffffee');gradient.addColorStop(1,'#ffffff00')
 g.fillStyle=gradient;g.fillRect(0,0,32,32)
 const sprite=new T.CanvasTexture(dot)
 const snow=new T.Points(buff,new T.PointsMaterial({map:sprite,color:0xfff9e5,size:.027,transparent:true,depthWrite:false}))
 const data=Array.from({length:N},()=>[Math.random()*6.28,.29+.68*Math.random(),Math.random(),.09+.12*Math.random()])
 const attr=new T.BufferAttribute(coords,3);buff.setAttribute('position',attr)
 snow.frustumCulled=false;snow.renderOrder=4;root.add(snow)
 const flakes=[0,1,2].map(i=>root.getObjectByName('Flakes'+i))
 flakes.forEach(m=>m.visible=false)
 const glass=root.getObjectByName('Dome'),tints=new Map()
 glass.traverse(o=>{if(o.material?.name==='Glass')tints.set(o.material,o.material.color.clone())})
 return {
  update(d,t){
    const night=d.snow===2
    snow.visible=d.turn===3
    tints.forEach((c,m)=>{m.color.copy(c);if(night)m.color.set(0x1c4392);m.opacity=night?.36:.115})
    if(!snow.visible)return
    const n=[82,N,149][d.snow]||100
    buff.setDrawRange(0,n)
    snow.material.size=night?.044:.036
    for(let j=0;j<n;j++){
      const [az,r,seed,v]=data[j],a=az+t*(.12+.08*r)
      const y=.96-((seed+t*v*(d.snow===1?1.38:1))%1)*1.66
      const radius=Math.sqrt(1-y*y)*r
      attr.setXYZ(j,Math.sin(a)*radius,y+1.241,Math.cos(a)*radius)
    }
    attr.needsUpdate=true
  },
  dispose(){
   tints.forEach((c,m)=>{m.color.copy(c);m.opacity=.115});flakes.forEach(m=>m.visible=true)
   root.remove(snow);buff.dispose();sprite.dispose();snow.material.dispose()
  }
 }
}
function instrument(root,id,d){
 const device=window.createYajiDevice(root,id),snow=id==='06'?snowfield(root):null
 let now=performance.now(),last=now,impulse=-1e4,glow=-1e4,bell=-1,pose=-1
 const papers=new Set(),bellMats=[]
 if(id==='05')root.traverse(m=>{if(m.material?.name==='Paper'&&m.material.map)papers.add(m.material.map)})
 if(id==='04')for(let i=0;i<3;i++){
   root.getObjectByName('Chime'+i).traverse(m=>{
     if(!m.material?.emissive)return
     const original=m.material;m.material=original.clone()
     bellMats.push({m,original,i})
   })
 }
 const target=()=>({'02':d.lid/100,'03':1-(d.on?d.light/56:0),'04':0,'05':1-d.opening/100,'06':d.turn})[id]
 let p=target()
 return {
  strike(which){if(which==null)impulse=performance.now();else {bell=which;glow=performance.now()}},
  tick(ts){
    const t=(ts-now)/1000,dt=cap((ts-last)/1000,0,.14)
    last=ts
    p+= (target()-p)*(reduce()?1:1-Math.exp(-dt*(id==='05'?7:11)))
    if(Math.abs(p-target())<.001)p=target()
    if(id==='02')device.update(p,reduce()?1.9:t,d.lid===100?p:0)
    if(id==='03')device.update(p,t)
    if(id==='04'){
      const q=(ts-impulse)/1000,g=(ts-glow)/1000
      device.update(reduce()?1:Math.min(1,q/4.5),q)
      if(g<1.35&&!reduce())root.getObjectByName('Chime'+bell).rotation.z+=.24*Math.sin(g*8)*Math.exp(-2.75*g)
      bellMats.forEach(({m,i})=>{m.material.emissive.setHex(i===bell&&g<.76?0xf49418:0x000000)})
    }
    if(id==='05'){
      if(p!==pose){device.update(p,t);pose=p}
      const w=[.76,.56,.94][d.layout]||1
      papers.forEach(tex=>{tex.repeat.x=1/w;tex.offset.x=-(1-w)*(.5+d.offset/200)/w})
    }
    if(id==='06'){
      root.getObjectByName('Winder').rotation.x=p*Math.PI/2
      root.getObjectByName('Island').rotation.y=d.turn===3&&!reduce()?Math.sin(.61*t)*.6:0
      snow.update(d,reduce()?2:t)
    }
    return p!==target()||(!reduce()&&((id==='02'&&p>0)||(id==='04'&&ts-Math.max(glow,impulse)<4600)||(id==='06'&&d.turn===3)))
  },
  dispose(){
    device.update(0,0);device.dispose?.();snow?.dispose()
    papers.forEach(tex=>{tex.repeat.x=1;tex.offset.x=0})
    bellMats.forEach(({m,original})=>{m.material.dispose();m.material=original})
  }
 }
}

let stage,canvas,rig,host,active,frame,gen=0,resize,shown=false,loaded=false
const pose={yaw:0,pitch:0,zoom:1,x:0,y:0}
function center(){
 if(!active)return
 const [yaw,pitch]=product(active.id).angle
 Object.assign(pose,{yaw:active.id==='04'?0:yaw,pitch,zoom:1,x:0,y:0})
}
function clear(){
 ++gen;cancelAnimationFrame(frame);frame=0;resize?.disconnect()
 rig?.dispose();rig=null
 if(stage){stage.serial++;stage.unit.matrixAutoUpdate=true;stage.unit.rotation.set(0,0,0)}
 canvas?.remove();host=null;active=null;shown=loaded=false
}
function fallback(){
 if(!active)return
 const {id,d}=active,g=host.querySelector('.still')
 g.hidden=false
 g.style.filter=id==='03'?'brightness('+(d.on?.5+d.light/100:.33)+')':''
 g.style.transform=id==='05'?'scaleX('+(.09+.91*d.opening/100)+')':''
 const hint=host.querySelector('.fallback')
 hint.hidden=false
 hint.textContent=({'02':d.lid===100?'炉盖已提起 · 烟线向上轻绕':'炉盖尚未提起','03':d.on?'窗光 '+d.light:'夜灯未亮','04':d.struck?'看下方三铃次序':'三铃静候轻拨','05':d.closed?'开度 '+d.opening+'% · 偏移 '+d.offset:'扇面已展开','06':d.turn===3?(Y.weather[d.snow]||'雪粒飘落'):'上弦 '+d.turn+'／3'})[id]
}
function refit(){
 if(!shown||!host||!stage)return
 const {photo,id}=active
 const w=host.clientWidth,h=host.clientHeight
 if(!w||!h)return
 stage.fit(w,h,photo?.66:.89,photo?.66:id==='02'?.67:.84,.85,true,Math.min(S.lightweight?1:2,devicePixelRatio||1,1600/Math.max(w,h)))
 request()
}
function render(t){
 if(!host||!active)return
 if(!shown){if(loaded)fallback();return}
 const {photo,id}=active
 const moving=rig.tick(t)
 const ar=card&&matchId===id&&!photo
 if(ar){
   const T=THREE
   const wh=video.videoWidth/video.videoHeight,k=stage.w/stage.h
   const camera=stage.markerCamera ||= new T.Camera()
   camera.projectionMatrix.fromArray(card.projection)
   camera.projectionMatrix.elements[0]*=Math.max(1,wh/k)
   camera.projectionMatrix.elements[5]*=Math.max(1,k/wh)
   camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
   const a=stage.unit
   a.matrixAutoUpdate=false
   a.matrix.copy(card.pose)
   a.matrix.multiply(new T.Matrix4().makeTranslation(0,0,.24))
   a.matrix.multiply(new T.Matrix4().makeRotationX(pose.pitch))
   a.matrix.multiply(new T.Matrix4().makeRotationY(-pose.yaw))
   const s=stage.scale*pose.zoom*.9
   a.matrix.scale(new T.Vector3(s,s,s))
   a.matrix.multiply(new T.Matrix4().makeTranslation(...stage.origin.map(n=>-n)))
   a.matrixWorldNeedsUpdate=true
   stage.draw.render(stage.scene,camera)
 }else{
   stage.unit.matrixAutoUpdate=true
   stage.unit.updateMatrix()
   stage.render({...pose,zoom:pose.zoom*(photo?1:id==='02'?.95:1)})
 }
 if(moving||ar)request()
}
let last=0
function request(){
 if(!frame&&host&&!document.hidden)frame=requestAnimationFrame(t=>{
  frame=0
  if(t-last<(S.lightweight?62:30)){request();return}
  last=t;render(t)
 })
}
async function show(box,id,d,photo=false){
 clear();host=box;active={id,d,photo}
 const ticket=gen
 center()
 box.querySelector('.still').src=asset('art/'+id+'.webp')
 box.querySelector('.still').hidden=false
 box.querySelector('.fallback').hidden=true
 try{
   if(!stage){
    canvas=document.createElement('canvas');canvas.className='object3d'
    stage=new ExhibitStage(canvas)
    canvas.addEventListener('webglcontextlost',e=>{
     e.preventDefault();shown=false;stage=null;fallback()
     Y.notice?.('已转为轻量图示，进度还在。')
    })
   }
   if(!await stage.load(product(id))||gen!==ticket)return false
   rig=instrument(stage.cache.get(id),id,d)
   canvas.style.translate='';box.append(canvas)
   box.querySelector('.still').hidden=true
   shown=loaded=true
   resize=new ResizeObserver(refit);resize.observe(box)
   refit();render(performance.now())
 }catch(e){
   if(ticket!==gen)return false
   console.warn('当前设备使用图示',e)
   loaded=true;shown=false;canvas?.remove();fallback()
   Y.notice?.('已用轻量图示，仍可完成互动。')
 }
 return true
}
function update(){
 if(!host)return
 if(active.photo){
   const v=shown?canvas:host.querySelector('.still')
   v.style.translate=pose.x*100+'% '+pose.y*100+'%'
   if(!shown)v.style.scale=pose.zoom
 }
 request()
}
Y.scene={show,clear,request,refit,update,pose,center,reduce,
 strike(i){rig?.strike(i);request()},
 get ready(){return loaded},
 get model(){return shown},
 get view(){if(shown)render(performance.now());return shown?canvas:host.querySelector('.still')}
}
})()
