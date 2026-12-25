// 五款文创的可动部件，供三维展台与识别卡共用。
(function(){
  'use strict'
  const labels={
    '02':['提起炉盖','合上炉盖'],
    '03':['熄灭灯火','点亮夜灯'],
    '04':['轻拨风铃'],
    '05':['收起折扇','展开折扇'],
    '06':['转动发条']
  }
  const tau=2*Math.PI
  const clamp=n=>Math.max(0,Math.min(1,n))
  const ease=n=>(1-Math.cos(Math.PI*clamp(n)))/2
  const arr=(n,fn)=>Array.from({length:n},(_,i)=>fn(i))
  // 烟丝的顶点从香锥出发，向上逐渐散开。仅在揭盖后重绘。
  function mist(root){
    const T=window.THREE
    const strands=arr(4,n=>{
      const g=new T.PlaneGeometry(1,1,1,48)
      const m=new T.ShaderMaterial({
        transparent:true,blending:T.AdditiveBlending,side:T.DoubleSide,depthWrite:false,
        uniforms:{density:{value:0}},
        vertexShader:'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:'varying vec2 v;uniform float density;void main(){float a=sin(3.14159*v.x)*pow(v.y,1.35)*(1.-smoothstep(.88,1.,v.y));gl_FragColor=vec4(.73,.88,.86,density*a);}'
      })
      const strip=new T.Mesh(g,m)
      strip.frustumCulled=false;strip.visible=false;strip.renderOrder=3
      root.add(strip)
      return strip
    })
    return {
      update(q,t){
        strands.forEach((obj,k)=>{
          obj.visible=q>.03
          if(!obj.visible)return
          obj.material.uniforms.density.value=.44*q
          const pos=obj.geometry.attributes.position
          for(let i=0;i<=48;i++){
            const u=i/48, a=10.4*u-1.8*t+.51*k, w=.026+u*(.093+.017*k)
            const x=-.48*u+(.043+.093*u)*Math.sin(a)*Math.sqrt(u)+.042*Math.sin(4*a)*u
            const z=.24*Math.sin(u*6.4-t*1.36+k*.61)*u+.38*u
            const y=.93+u*q*(1.12+.095*Math.sin(t+k)),h=.85*k+1.63*u
            pos.setXYZ(i*2,x-w*Math.cos(h),y,z-w*Math.sin(h))
            pos.setXYZ(i*2+1,x+w*Math.cos(h),y,z+w*Math.sin(h))
          }
          pos.needsUpdate=true
        })
      },
      dispose(){strands.forEach(o=>{root.remove(o);o.geometry.dispose();o.material.dispose()})}
    }
  }
  function foldingFan(root){
    const leaves=arr(34,i=>{
      const node=root.getObjectByName('Leaf'+i), base=(i/34-.5)*2.52, attrs=[]
      node.traverse(mesh=>{
        if(!mesh.isMesh||mesh.material.name==='Wood')return
        const attr=mesh.geometry.attributes.position
        const original=attr.array.slice(), pts=[]
        for(let j=0;j<attr.count;j++){
          const x=attr.getX(j),y=attr.getY(j),r=Math.hypot(x,y)
          if(y>0&&r>.665)pts.push([j,r,Math.atan2(x,y)-base])
        }
        attrs.push({attr,original,pts})
      })
      return {node,base,attrs}
    })
    const left=root.getObjectByName('GuardL'),right=root.getObjectByName('GuardR')
    return q=>{
      const f=.925*q
      leaves.forEach(({node,base,attrs})=>{
        node.rotation.z=base*f
        for(const {attr,original,pts} of attrs){
          if(!q)attr.array.set(original)
          else for(const [j,r,offset] of pts){
            const a=base+offset*(1-f)
            attr.setXY(j,r*Math.sin(a),r*Math.cos(a))
          }
          attr.needsUpdate=true
        }
      })
      left.rotation.z=-1.26*f;right.rotation.z=1.26*f
    }
  }
  function mechanism(root,id){
    const part=name=>root.getObjectByName(name)
    if(id==='02'){
      const lid=part('Cap'), home=lid.position.clone(), smoke=mist(root)
      return {update(q,t,smokeLevel=q){
        lid.position.copy(home)
        lid.position.y+=.285*q+.046*Math.sin(q*Math.PI)
        lid.position.x+=.61*q*q
        lid.rotation.z=-.172*q
        lid.rotation.y=-.27*q
        smoke.update(smokeLevel,t)
      },dispose:smoke.dispose}
    }
    if(id==='03'){
      const windows=new Map()
      root.traverse(o=>{
        if(o.material?.name==='Silk')windows.set(o.material,o.material.color.clone())
      })
      const lamp=new THREE.PointLight(0xffab4e,0,2.85,1.4)
      lamp.position.set(0,.93,.035)
      root.add(lamp)
      return {update(q){
        lamp.intensity=(1-q)*1.24
        windows.forEach((color,m)=>{
          m.emissiveIntensity=(1-q)*1.18
          m.color.copy(color).multiplyScalar(1-.85*q)
        })
      },dispose(){root.remove(lamp);lamp.dispose?.()}}
    }
    if(id==='04'){
      const bells=arr(3,i=>part('Chime'+i))
      return {duration:4.5,update(q,t){
        const envelope=.235*Math.exp(-.76*t)*(1-ease((q-.72)/.28))
        bells.forEach((bell,i)=>{
          bell.rotation.z=envelope*Math.sin(t*[6.23,5.15,6.79][i])
          bell.rotation.x=.4*envelope*Math.sin(t*(5.1+i*.58))
        })
      }}
    }
    if(id==='05')return {update:foldingFan(root)}
    const key=part('Winder'),town=part('Island'),flakes=arr(3,i=>part('Flakes'+i))
    return {duration:6,update(q,t){
      key.rotation.x=q===1?0:tau*2*ease(q/.18)
      const p=clamp((q-.04)/.96)
      town.rotation.y=q===1?0:-tau*ease(p)
      flakes.forEach((layer,i)=>{
        layer.rotation.y=q===1?0:(i+2)*tau*(1-Math.pow(1-q,2.4))
        layer.rotation.x=Math.sin(4*t+i)*.57*Math.sin(Math.PI*q)
        layer.rotation.z=-.4*Math.sin(Math.PI*q)*Math.sin(3*t)
      })
    }}
  }
  // 任务页以绝对进度控制同一套模型机构，普通展厅仍由单键控制。
  window.createYajiDevice=mechanism
  window.createCraft=function(root,id,button,draw=()=>{}){
    if(!labels[id]||!root)return null
    const device=mechanism(root,id)
    const single=!!device.duration
    const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches
    let frame=0,start=0,q=0,from=0,target=0,active=false
    function name(){
      button.textContent=labels[id][single?0:target]
      button.hidden=false
    }
    function step(now){
      const t=Math.max(0,(now-start)*.001)
      const progress=clamp(t/(single?device.duration:(reduced ? .22 : id==='03' ? .68 : 1.18)))
      q=single?progress:from+(target-from)*ease(progress)
      active=single?progress<1:(q>0&&id!=='03')
      device.update(q,t)
      draw()
      if(progress<1||(id==='02'&&target&&!reduced))frame=requestAnimationFrame(step)
      else frame=0
    }
    function reset(){
      cancelAnimationFrame(frame);frame=0;active=false
      from=q=target=0;device.update(0,0);name()
    }
    button.onclick=()=>{
      cancelAnimationFrame(frame)
      start=performance.now();from=q;target=1-target
      name();frame=requestAnimationFrame(step)
    }
    reset()
    return {reset,get active(){return active},destroy(){
      reset();device.dispose?.();button.onclick=null;button.hidden=true
    }}
  }
})()
