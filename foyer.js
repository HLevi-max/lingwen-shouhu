// 赣博寻珍 | 序厅。场景以地面为镜面，镜像通道只在镜头移动时更新。
window.createFoyer = function ({onArrive,getTiger,reduced}){
 const el=document.getElementById('foyer'), canvas=el.querySelector('canvas')
 const btn=document.getElementById('enterHall'),skip=document.getElementById('skipIntro')
 const controls=document.getElementById('walking'),range=document.getElementById('journey'),play=document.getElementById('walkControl')
 const T=window.THREE,{sin,cos,PI}=Math,TAU=PI*2
 let scene,camera,device,building,mirror,floor,sky,gate=[],fire=[],dust,hero,root
 let active=false,auto=false,progress=0,goal=0,x=0,y=0,mx=0,my=0,last=0
 let raf=0,drag=null,floorDirty=true,ready=false,ticket=0,aspect=1,portrait=false,frustum=1
 const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n))
 const mix=(a,b,t)=>a+(b-a)*t
 const ease=t=>t*t*(3-2*t)
 const phase=(t,a,b)=>ease(clamp((t-a)/(b-a)))
 function build(){
   device=new T.WebGLRenderer({canvas,alpha:false,antialias:true,powerPreference:'high-performance'})
   device.setClearColor(0x061714)
   scene=new T.Scene()
   scene.fog=new T.FogExp2(0x0a2420,.024)
   camera=new T.PerspectiveCamera(46,1,.05,65)
   building=new T.Group()
   scene.add(building)
   root=new T.Group()
   building.add(root)
   mirror=new T.WebGLRenderTarget(512,320,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true})
   const loader=new T.TextureLoader()
   function texture(name){
     const map=loader.load(window.PACK?.[name]||name,()=>{floorDirty=true})
     map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map
   }
   const land=texture('landscape.png'),bronze=texture('bronze.png')
   const V=(x,y,z)=>new T.Vector3(x,y,z)
   const materialMap=new Map()
   function metal(color){
     if(typeof color==='object')return color
     if(!materialMap.has(color))materialMap.set(color,new T.MeshStandardMaterial({color,metalness:.27,roughness:.57}))
     return materialMap.get(color)
   }
   function fixed(color){return new T.MeshBasicMaterial({color})}
   function obj(parent,geo,mat,a=0,b=0,c=0){
      const o=new T.Mesh(geo,metal(mat));o.position.set(a,b,c);parent.add(o);return o
   }
   function box(parent,m,x,y,z,w,h,d){return obj(parent,new T.BoxGeometry(w,h,d),m,x,y,z)}
   function cyl(parent,m,x,y,z,r,h,t=r,edges=36){
     return obj(parent,new T.CylinderGeometry(t,r,h,edges,1),m,x,y,z)
   }
   function hoop(parent,m,x,y,z,r,w,flat=false){
      const o=obj(parent,new T.TorusGeometry(r,w,7,96),m,x,y,z);if(flat)o.rotation.x=PI/2;return o
   }
   function strip(parent,m,points,r){
      const path=new T.CatmullRomCurve3(points.map(p=>V(...p)))
      return obj(parent,new T.TubeGeometry(path,points.length*2,r,5,false),m)
   }
   const lightGold=fixed(0xffdc8e),amber=fixed(0xd69448),reed=fixed(0x926335)
   const bright=fixed(0xffefc6),black=0x0c1b1a,lacquer=0x1c3431,brass=0xb77d43,stone=0x364941
   const haze=document.createElement('canvas');haze.width=haze.height=128
   const cg=haze.getContext('2d'),g=cg.createRadialGradient(64,64,0,64,64,64)
   for(const[a,b]of[[0,1],[.09,.81],[.22,.46],[.52,.12],[1,0]])g.addColorStop(a,'rgba(255,255,255,'+b+')')
   cg.fillStyle=g;cg.fillRect(0,0,128,128)
   const pointTex=new T.CanvasTexture(haze)
   function glow(parent,color,opacity,x,y,z,w,h){
     const s=new T.Sprite(new T.SpriteMaterial({color,opacity,map:pointTex,transparent:true,depthWrite:false,blending:T.AdditiveBlending}))
     s.position.set(x,y,z);s.scale.set(w,h,1);parent.add(s);return s
   }
   const amb=new T.HemisphereLight(0xffead2,0x6a9993,1.04)
   scene.add(amb)
   for(const [a,b,c,i,col] of [[3,7,4,2.05,0xffe5bf],[-4,2,2,1.4,0x94deea],[1,5,-4,3.82,0xffc267]]){
      const l=new T.DirectionalLight(col,i);l.position.set(a,b,c);scene.add(l)
   }
   const overhead=new T.PointLight(0xffc680,12,16,1.7);overhead.position.set(0,5.4,1.8);scene.add(overhead)
   // 铜门的门板和拉环属于两个以侧边为枢轴的独立门扇。
   for(const sign of [-1,1]){
      const hinge=new T.Group();building.add(hinge)
      const leaf=new T.Group();hinge.add(leaf);gate.push({sign,hinge,leaf})
      const panelMat=new T.MeshBasicMaterial({map:bronze,color:0xdbbd95})
      box(leaf,black,0,0,-.075,2,6.16,.19)
      obj(leaf,new T.PlaneGeometry(1.82,6.04),panelMat,0,0,.026)
      for(const side of [-1,1]){
         box(leaf,brass,side*.952,0,.035,.095,6.18,.113)
         box(leaf,lightGold,side*.951,0,.098,.013,6.18,.021)
         box(leaf,reed,side*.927,0,.091,.025,6.18,.015)
         for(let j=-4;j<=4;j++){
           obj(leaf,new T.SphereGeometry(.033,9,6),brass,side*.95,j*.59,.111)
         }
      }
      const xpos=-sign*.62
      const back=cyl(leaf,brass,xpos,-.38,.052,.182,.12,.186,8);back.rotation.x=PI/2
      hoop(leaf,amber,xpos,-.38,.142,.14,.012)
      obj(leaf,new T.SphereGeometry(.086,16,9),brass,xpos,-.43,.163)
      hoop(leaf,0xc69350,xpos,-.63,.204,.206,.039)
      hoop(leaf,amber,xpos,-.63,.231,.21,.009)
      box(leaf,bright,-sign*.99,0,.017,.012,6.12,.012)
      glow(leaf,0xffaf49,.165,-sign*.99,-.24,.24,.39,6.2)
   }
   box(root,black,0,9.1,-.5,34,.6,24)
   box(root,black,0,6,-6.82,33,15,.42)
   for(const s of [-1,1])box(root,lacquer,s*8.44,4,1,.4,10,26)
   // 天井、藻井层板、柱列
   for(let k=0;k<5;k++){
     const z=7.3-3.42*k
     box(root,black,0,6.61,z,16,.4,.44)
     box(root,brass,0,6.394,z,15.6,.043,.15)
     for(const s of [-1,1]){
       const x=s*4.27
       cyl(root,0x112e2c,x,3.52,z,.365,6.56,.324)
       cyl(root,stone,x,.19,z,.58,.38,.58,8)
       cyl(root,black,x,.521,z,.532,.31,.403,16)
       for(const [height,radius,wide]of[[.25,.628,.057],[.42,.53,.06],[.68,.442,.06],[.78,.395,.097],[1.02,.38,.021],[5.59,.366,.068],[5.76,.385,.067],[6.02,.451,.129]]){
         cyl(root,brass,x,height,z,radius,wide)
       }
       for(const a of [-1,1]){
         box(root,reed,x+a*.147,3.36,z+.305,.018,4.82,.025)
       }
       for(let b=0;b<3;b++){
          box(root,b===1?brass:0x233c31,x,6.074+b*.166,z,1.15+b*.68,.146,.84+b*.2)
       }
       // 侧廊格扇与方形窗
       for(let m=0;m<11;m++)box(root,m%4===0?brass:inkColor(),s*6.48,3.42,z-m*.305,.12,6.72,.105)
       for(const h of [.71,.85,4.9,5.24])box(root,brass,s*6.33,h,z-1.51,.14,.065,3.2)
     }
   }
   function inkColor(){return 0x354d40}


   // 灯笼、流苏与地灯
   function lantern(x,h,z,r,high){
     const shade=new T.MeshBasicMaterial({color:0xffcc78})
     cyl(root,brass,x,h+1.96,z,.013,3.94,.013,6)
     cyl(root,shade,x,h,z,r,high,r,12)
     for(const dir of [-1,1]){
       const y=h+dir*high/2
       cyl(root,black,x,y,z,r*1.17,.068,r*1.17,12)
       cyl(root,amber,x,y+dir*.037,z,r*1.1,.021,r*1.1,12)
       cyl(root,brass,x,y+dir*.095,z,r*.59,.091,r*.6,12)
       cyl(root,amber,x,h+dir*high*.368,z,r*1.012,.023,r*1.012,12)
     }
     for(let j=0;j<6;j++)cyl(root,0x80482a,x+r*cos(TAU*j/6),h,z+r*sin(TAU*j/6),r*.047,high,r*.047,5)
     cyl(root,0x983926,x,h-high/2-.376,z,.035,.47,.021,7)
     cyl(root,lightGold,x,h-high/2-.244,z,.037,.066,.037,8)
     const halo=glow(root,0xff8c2a,.56,x,h,z+r*.994,r*9,high*2.65)
     fire.push(halo)
   }
   for(const s of [-1,1]){
     lantern(s*3.29,4.45,5.4,.193,.96)
     lantern(s*3.52,4.36,1.8,.174,.83)
     lantern(s*3.98,4.5,-2,.21,.98)
     lantern(s*3.17,4.86,-1.1,.169,.89)
     for(let j=0;j<6;j++){
       const z=7.5-1.84*j
       const x=s*(2.48+Math.max(0,j-2)*.41)
       box(root,black,x,.072,z,.44,.144,.44)
       cyl(root,brass,x,.19,z,.155,.158,.172,8)
       cyl(root,lightGold,x,.4,z,.134,.284,.134,8)
       cyl(root,brass,x,.563,z,.189,.085,.114,8)
       cyl(root,black,x,.659,z,.092,.113,.035,8)
       for(let k=0;k<4;k++)cyl(root,brass,x+.135*cos(PI*k/2),.413,z+.135*sin(PI*k/2),.013,.287,.013,6)
       fire.push(glow(root,0xff932f,.7,x,.41,z+.142,1.18,1.38))
       glow(root,0xff9f37,.29,x,.033,z+.085,1.28,.19)
     }
   }
   for(const s of [-1,1]){
     const x=s*1.86
     for(const offset of [-.12,0,.12])box(root,offset===0?amber:brass,x+offset,.012,6,.014,.015,7.43)
     for(let j=0;j<7;j++){
       const z=3.05+.8*j
       const tile=box(root,lightGold,x,.02,z,.117,.01,.117);tile.rotation.y=PI/4
       glow(root,0xffcb7c,.48,x,.04,z,.7,.18)
     }
   }
   // 远墙嵌山水，贯穿三道金环。金环的真实间距在前行时形成视差。
   const back=new T.MeshBasicMaterial({map:land,color:0xb9ced1,fog:false})
   const mural=obj(root,new T.PlaneGeometry(28,15.76),back,-3.3,1.9,-6.45)
   const haloMat=new T.ShaderMaterial({
     uniforms:{},transparent:true,depthWrite:false,blending:T.AdditiveBlending,
     vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
     fragmentShader:`varying vec2 st;
       void main(){float r=length(st-.5)*2.;float d=abs(r-.825);float a=exp(-d*48.)*.42+exp(-d*9.)*.12;
       gl_FragColor=vec4(1.,.5,.13,a);}`
   })
   for(const [r,z]of[[4.37,-5.9],[3.89,-5.3],[3.417,-4.4]]){
     hoop(root,0x534a32,0,2.66,z,r,.154)
     hoop(root,amber,0,2.66,z+.147,r+.045,.019)
     hoop(root,lightGold,0,2.66,z+.16,r-.044,.014)
     obj(root,new T.PlaneGeometry(r*2.42,r*2.42),haloMat,0,2.66,z+.24)
   }
   for(let i=0;i<156;i++){
     const a=TAU*i/156
     const tick=box(root,i%6===0?lightGold:reed,3.59*sin(a),2.66+3.59*cos(a),-4.187,.018,i%6===0?.19:.087,.02)
     tick.rotation.z=-a
   }
   // 两侧云纹浮雕
   for(const s of [-1,1]){
     const screen=new T.MeshBasicMaterial({map:bronze,color:0x80745b})
     obj(root,new T.PlaneGeometry(2.51,5.9),screen,s*5.81,3.1,-4.8)
     for(const n of [-1,1])box(root,brass,s*5.81+n*1.27,3.1,-4.73,.06,6,.12)
   }
   // 展台：云雷纹基座、踏步和灯槽
   for(const [r,h,m]of[[3.61,.105,black],[3.56,.133,brass],[3.25,.248,stone],[3.18,.26,reed],[2.98,.349,black],[2.89,.38,lightGold],[2.55,.46,lacquer],[2.48,1.07,black],[2.62,1.121,brass],[2.66,1.16,lightGold],[2.665,1.266,0x142924]]){
     cyl(root,m===lightGold?amber:m,0,h-.055,0,r,.108,r,96)
   }
   cyl(root,lacquer,0,.722,0,2.472,.62,2.472,96)
   for(let j=0;j<52;j++){
     const a=j*TAU/52
     for(const [x,h,w,y] of [[0,.41,.235,.79],[-.102,.24,.036,.79],[.098,.23,.031,.73],[0,.029,.21,.681],[.047,.03,.103,.816]]){
       if(w>.22)continue
       box(root,brass,2.472*sin(a)+x*cos(a),y,2.472*cos(a)-x*sin(a),w,h,.022).rotation.y=a
     }
     box(root,brass,2.472*sin(a),.913,2.472*cos(a),.232,.028,.023).rotation.y=a
   }
   for(const [h,r] of [[.5,2.48],[.566,2.48],[.98,2.48],[1.276,2.43]])hoop(root,reed,0,h,0,r,.018,true)
   glow(root,0xffbd56,.27,0,1.158,2.69,5.33,.165)
   const shade=new T.MeshBasicMaterial({map:pointTex,color:0x020808,transparent:true,depthWrite:false,opacity:.92})
   obj(root,new T.PlaneGeometry(6.4,3.16),shade,0,1.277,0).rotation.x=-PI/2
   hero=new T.Group()
   hero.position.y=1.294;hero.rotation.y=-.49
   building.add(hero)
   sky=glow(root,0xf8e5a5,.29,0,3,-3.85,9,9)
   // 预合并不动的部分，降低移动设备每帧的绘制次数
   function batch(parent){
     const groups=new Map()
     for(const o of parent.children.slice()){
       if(!o.isMesh||o.material.transparent)continue
       o.updateMatrix()
       const g=o.geometry
       g.applyMatrix4(o.matrix)
       if(!groups.has(o.material))groups.set(o.material,[])
       groups.get(o.material).push(g);parent.remove(o)
     }
     for(const [m,geos]of groups){
       const position=[],normal=[],uv=[],idx=[]
       for(const g of geos){
         const start=position.length/3
         position.push(...g.attributes.position.array);normal.push(...g.attributes.normal.array);uv.push(...g.attributes.uv.array)
         if(g.index)for(const id of g.index.array)idx.push(start+id)
         else for(let k=0;k<g.attributes.position.count;k++)idx.push(start+k)
         g.dispose()
       }
       const merged=new T.BufferGeometry()
       for(const [k,n,a]of [['position',3,position],['normal',3,normal],['uv',2,uv]])merged.setAttribute(k,new T.Float32BufferAttribute(a,n))
       merged.setIndex(idx);obj(parent,merged,m)
     }
   }
   batch(root);gate.forEach(g=>batch(g.leaf))

   floor=obj(scene,new T.PlaneGeometry(80,90),new T.ShaderMaterial({
     uniforms:{reflection:{value:mirror.texture},size:{value:new T.Vector2(1,1)}},
     vertexShader:`varying vec3 pos;
       void main(){vec4 p=modelMatrix*vec4(position,1.);pos=p.xyz; gl_Position=projectionMatrix*viewMatrix*p;}`,
     fragmentShader:`varying vec3 pos; uniform sampler2D reflection;uniform vec2 size;
       float hash(vec2 p){return fract(sin(dot(p,vec2(12.73,87.59)))*6977.31);}
       void main(){
         vec2 c=gl_FragCoord.xy/size;
         float grain=hash(floor(pos.xz*270.))-.5;
         vec2 uv=c+vec2(grain*.0015,grain*.008);
         vec3 r=texture2D(reflection,uv).rgb*.36;
         for(int i=1;i<=4;i++){
          vec2 offset=vec2(.0006,.0027)*float(i);
          r+=.08*(texture2D(reflection,uv+offset).rgb+texture2D(reflection,uv-offset).rgb);
         }
         vec2 tile=abs(fract(pos.xz/1.2)-.5);
         float edge=smoothstep(.494,.499,max(tile.x,tile.y));
         float level=.125+smoothstep(0.,.45,c.y)*.315;
         vec3 color=vec3(.008,.022,.02)+level*r+.011*grain;
         color+=vec3(.01,.008,.003)*hash(floor(pos.xz/1.2));
         color=mix(color,vec3(.002,.006,.007),edge*.77);
         gl_FragColor=vec4(color,1.);
         #include <colorspace_fragment>
       }`
   }))
   floor.rotation.x=-PI/2
   const coords=[]
   for(let i=0;i<415;i++)coords.push((Math.random()-.5)*10,Math.random()*6,Math.random()*11-3)
   const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(coords,3))
   dust=new T.Points(geo,new T.PointsMaterial({map:pointTex,color:0xffdb80,blending:T.AdditiveBlending,depthWrite:false,transparent:true,size:.031,opacity:.92}))
   scene.add(dust)
   // 斜射入内的穹顶光
   const rayGeo=new T.PlaneGeometry(11,10)
   const beam=new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:`varying vec2 st;
     void main(){
       float u=(st.x-.4+.34*(1.-st.y))/(1.3-st.y);
       float t=pow(max(0.,1.-abs(u-.34)*3.4),2.);
       float s=pow(sin(u*44.)*.5+.5,5.)*.07+pow(sin(u*88.)*.5+.5,3.)*.052+.115;
       gl_FragColor=vec4(.97,.83,.51,t*s*smoothstep(.1,.58,st.y));
     }`
   })
   obj(root,rayGeo,beam,0,4.3,.85)
   ready=true
 }
 function fit(){
   if(!ready)return
   const w=el.clientWidth,h=el.clientHeight
   if(!h||!w)return
   aspect=w/h;portrait=aspect<1.02
   camera.aspect=aspect
   // 较窄的屏幕拉开入口间距，保证两扇门之间能看清完整虎身。
   frustum=Math.max(.426,.29/aspect)
   camera.fov=Math.atan(frustum)*360/PI
   const scale=Math.min(window.devicePixelRatio||1,1.8,1720/Math.max(w,h))
   device.setPixelRatio(scale)
   device.setSize(w,h,false)
   mirror.setSize(Math.max(180,Math.floor(w*scale*.46)),Math.max(180,Math.floor(h*scale*.46)))
   floor.material.uniforms.size.value.set(canvas.width,canvas.height)
   floorDirty=true
 }
 function render(time){
   if(!ready)return
   const t=ease(progress),lift=phase(progress,.26,.96),part=phase(progress,.015,.395)
   const z=mix(16.35,portrait?10.16:6.42,t)
   const walk=sin(t*PI)
   const middle=portrait ? .083 : 0
   camera.position.set(x*.32+walk*(.18*sin(t*5.45)+.042*sin(t*20)),2.966-lift*.29+y*.085+.034*walk*sin(t*11*PI),z)
   camera.lookAt(x*.06,2.99+middle-lift*.44,0)
   camera.updateProjectionMatrix()
   const end=phase(progress,.75,1)
   camera.projectionMatrix.elements[8]=portrait ? -.016*end : -.324*end
   camera.projectionMatrix.elements[9]=portrait ? -.056*end : .112*end
   const full=5.6*frustum*aspect
   for(const {sign,hinge,leaf} of gate){
     const w=Math.max(1.97,full*.435)
     hinge.position.set(sign*(w+full*(portrait ? .79 : .622)),2.87,10.75)
     hinge.rotation.y=-sign*(.115+part*1.49)
     leaf.scale.set(w/2,Math.max(1,frustum*2.12),1)
     leaf.position.x=-sign*w/2
   }
   if(!hero.children.length){
     const original=getTiger()
     if(original){
       const artifact=original.clone(true)
       artifact.scale.multiplyScalar(.968)
       hero.add(artifact);floorDirty=true
     }
   }
   hero.rotation.y=-.47-.2*lift
   if(!reduced){
     dust.position.y=.13*sin(time*.00043)
     dust.rotation.y=time*.000021
     fire.forEach((o,i)=>o.material.opacity=.54+.096*sin(i*43+time*.0021))
     sky.material.opacity=.25+.06*sin(time*.001)
   }
   if(floorDirty){
      floor.visible=false;dust.visible=false;building.scale.y=-1
      device.setRenderTarget(mirror)
      device.render(scene,camera)
      device.setRenderTarget(null)
      floor.visible=true;dust.visible=true;building.scale.y=1
      floorDirty=false
   }
   device.render(scene,camera)
   el.classList.add('lit')
 }
 function loop(time){
   if(!active)return
   raf=requestAnimationFrame(loop)
   const dt=Math.min(.17,(time-last)*.001||.016)
   if(dt<((auto||drag?.active||Math.abs(progress-goal)>.001) ? .015 : .038))return
   last=time
   if(reduced&&!floorDirty&&hero?.children.length)return
   if(auto)goal=clamp(goal+dt/4.45)
   const before=progress
   progress=mix(progress,goal,1-Math.exp(-dt*15))
   const dx=mx-x,dy=my-y
   x+=dx*.09;y+=dy*.09
   floorDirty=floorDirty||Math.abs(dx)+Math.abs(dy)>.006||Math.abs(before-progress)>.00001
   range.value=Math.round(progress*1000)
   if(progress>=.998){finish();return}
   render(time)
 }
 function running(value){
   auto=value
   play.textContent=value?'暂停':'继续'
   play.setAttribute('aria-label',value?'暂停前行':'继续前行')
 }
 function scrub(p){
   goal=clamp(p)
   el.classList.toggle('started',goal>.002)
   controls.hidden=goal<=.002
   btn.disabled=!controls.hidden
   if(reduced&&goal>.002)finish()
 }
 function start(){
    if(reduced||!ready){finish();return}
    scrub(Math.max(.01,goal));running(true)
 }
 function finish(){
   if(!active)return
   active=false;running(false);cancelAnimationFrame(raf)
   document.getElementById('hall').inert=false
   el.classList.add('leaving')
   onArrive()
   const id=ticket
   setTimeout(()=>{
     if(id!==ticket)return
     el.hidden=true;el.classList.remove('leaving','started')
     if(ready){
       hero.clear()
       scene.traverse(o=>{
         o.geometry?.dispose();o.material?.map?.dispose();o.material?.dispose()
       })
       mirror.dispose();device.dispose()
       ready=false;fire=[];gate=[]
       scene=building=root=camera=device=mirror=floor=sky=hero=dust=null
     }
   },reduced?0:680)
 }
 function open(){
   ticket++;active=true;el.hidden=false;document.getElementById('hall').inert=true
   el.classList.remove('started','leaving','lit')
   progress=goal=mx=my=x=y=0;last=0;drag=null;running(false);scrub(0)
   if(T)try{
     if(!ready)build()
     fit();floorDirty=true;loop(performance.now())
   }catch(err){console.warn('序厅降级',err);ready=false;el.classList.remove('lit');cancelAnimationFrame(raf)}
 }
 btn.onclick=start
 skip.onclick=finish
 play.onclick=()=>running(!auto)
 range.oninput=()=>{running(false);scrub(Number(range.value)/1000)}
 el.onwheel=e=>{
   if(!active||!e.deltaY)return
   e.preventDefault()
   if(reduced||!ready){finish();return}
   running(false);scrub(goal+clamp(e.deltaY/1550,-.17,.17))
 }
 el.onpointerdown=e=>{
   if(e.target.closest('button,input,#walking'))return
   el.setPointerCapture(e.pointerId)
   drag={y:e.clientY,x:e.clientX,initial:goal,active:false}
 }
 el.onpointermove=e=>{
   if(!active)return
   if(!reduced){mx=clamp(e.clientX/innerWidth*2-1,-1,1);my=clamp(e.clientY/innerHeight*2-1,-1,1)}
   if(!drag)return
   const dist=drag.y-e.clientY
   if(Math.abs(dist)>7){
     drag.active=true
     running(false);scrub(drag.initial+dist/(innerHeight*.72))
   }
 }
 el.onpointerup=()=>{
   if(!drag)return
   if(!drag.active){if(!auto)start();else running(false)}
   else if(goal>.83)running(true)
   drag=null
 }
 el.onpointercancel=()=>drag=null
 el.onpointerleave=()=>{mx=my=0}
 addEventListener('resize',()=>{if(active)fit()})
 addEventListener('keydown',e=>{
   if(!active)return
   if(e.key==='Escape'){e.preventDefault();finish();return}
   if(e.target.closest('input,button'))return
   if(e.key==='Enter'||e.key===' '){e.preventDefault();if(auto)running(false);else start()}
   if(['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();running(false);scrub(goal+(e.key==='ArrowDown' ? .1 : -.1))}
 },true)
 return {open,get active(){return active}}
}
