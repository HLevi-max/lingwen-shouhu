/* Shared WebGL lighting rig for the gallery, camera and transparent catalog renders. */
class ExhibitStage {
  constructor(canvas) {
    const T = window.THREE
    this.draw = new T.WebGLRenderer({ canvas, antialias:true, alpha:true, preserveDrawingBuffer:true, powerPreference:'low-power' })
    this.draw.setClearColor(0,0)
    if ('outputColorSpace' in this.draw) this.draw.outputColorSpace = T.SRGBColorSpace
    else this.draw.outputEncoding = T.sRGBEncoding
    this.scene = new T.Scene()
    this.cam = new T.PerspectiveCamera(26,1,.01,180)
    this.unit = new T.Group()
    this.scene.add(this.unit)
    this.scene.add(new T.HemisphereLight(0xe2fbff,0xffcf92,1.12))
    const sun = (color,strength,...p)=>{
      const l = new T.DirectionalLight(color,strength)
      l.position.set(...p)
      this.scene.add(l)
      return l
    }
    this.main=sun(0xffe5bd,3.4,3,4,2)
    this.fill=sun(0xb7f6ff,1.65,-4,1.8,2)
    this.rim=sun(0xffcf83,5.5,1.8,3,-4)
    sun(0x9cfff4,2.5,-4,2,-3)
    this.cache = new Map()
    this.serial = 0
  }
  async load(product) {
    const token = ++this.serial
    const key = product.id
    let entry = this.cache.get(key)
    if (!entry) {
      let source = window.EMBED?.[key] || product.model
      const gltf=await new THREE.GLTFLoader().loadAsync(source)
      entry=gltf.scene
      entry.traverse(o=>{
        if(!o.isMesh) return
        const m=o.material
        if(key==='01'){
          m.roughness=.65
          m.metalness=.22
          m.color.setRGB(.81,1.09,1.0)
          // Bronze patina in the recesses and a warm specular edge under raking light.
          m.onBeforeCompile=shader=>{
            shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
              '#include <map_fragment>\n diffuseColor.rgb = pow(max(diffuseColor.rgb,vec3(0.0001)),vec3(1.07)) * vec3(1.05,1.12,1.08);')
          }
        } else if(key==='08'){
          // Let the patina read in the shadows under the brow and nose.
          m.metalness=.37
          m.color.setRGB(1.13,1.15,1.12)
        } else if(key==='07'){
          m.roughness=.83
        } else {
          m.metalness=Math.min(.52,m.metalness)
          m.roughness=Math.max(.255,m.roughness)
          if(m.name==='Glass')m.depthWrite=false
        }
      })
      this.cache.set(key,entry)
    }
    if(token!==this.serial) return false
    this.unit.clear()
    this.unit.add(entry)
    const {min,max}=product.bounds
    const size=max.map((v,i)=>v-min[i])
    this.scale=1/Math.max(...size)
    this.origin=max.map((v,i)=>(v+min[i])/2)
    this.unit.scale.setScalar(this.scale)
    this.unit.position.fromArray(this.origin).multiplyScalar(-this.scale)
    this.unit.updateMatrixWorld(true)
    this.main.intensity=key==='01'?2.95:2.5
    this.fill.position.set(-4,1.8,key==='08'?5:2)
    this.fill.intensity=key==='08'?2.4:1.65
    this.rim.intensity=key==='01'?4.6:3.0
    this.product=product
    this.samples=[]
    const v=new THREE.Vector3()
    entry.traverse(m=>{
      if(!m.isMesh) return
      const vertices=m.geometry.attributes.position
      const step=Math.max(1,Math.floor(vertices.count/(key==='01'||key==='07'||key==='08'?7000:3700)))
      for(let i=0;i<vertices.count;i+=step){
        v.fromBufferAttribute(vertices,i).applyMatrix4(m.matrixWorld)
        this.samples.push(v.clone())
      }
    })
    return true
  }
  point(xyz){
    return new THREE.Vector3().fromArray(xyz).sub(new THREE.Vector3().fromArray(this.origin)).multiplyScalar(this.scale)
  }
  pose(yaw,pitch,target=[0,0,0]){
    const h=2.45*Math.cos(pitch)
    this.cam.position.set(h*Math.sin(yaw),2.45*Math.sin(pitch),h*Math.cos(yaw))
    const center=new THREE.Vector3(...target)
    this.cam.position.add(center)
    this.cam.lookAt(center)
    this.cam.updateMatrixWorld(true)
  }
  fit(w,h,fillW,fillH,bottom,center=false,dpr=1){
    const c=this.cam
    this.draw.setPixelRatio(dpr)
    this.draw.setSize(w,h,false)
    c.aspect=w/h
    c.zoom=1
    c.updateProjectionMatrix()
    this.pose(...this.product.angle)
    const rect=new THREE.Box3(),p=new THREE.Vector3()
    for(const pt of this.samples) rect.expandByPoint(p.copy(pt).project(c))
    const size=rect.getSize(p)
    this.factor=Math.min(fillW*2/size.x,fillH*2/size.y)
    const mid=rect.getCenter(new THREE.Vector3())
    this.offsetX=mid.x*this.factor
    this.offsetY=center?mid.y*this.factor:rect.min.y*this.factor-1+2*bottom
    this.w=w
    this.h=h
  }
  render(state){
    const {yaw,pitch,zoom,focus=0,at=[0,0,0]}=state
    this.pose(yaw,pitch,at)
    const c=this.cam
    c.zoom=this.factor*zoom
    c.updateProjectionMatrix()
    c.projectionMatrix.elements[8]+=this.offsetX*(1-focus)
    c.projectionMatrix.elements[9]+=this.offsetY*(1-focus)
    c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    this.draw.render(this.scene,c)
  }
  screen(xyz){
    const v=this.point(xyz).project(this.cam)
    return [(1+v.x)/2,(1-v.y)/2]
  }
}
window.ExhibitStage=ExhibitStage

