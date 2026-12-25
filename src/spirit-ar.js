// A sprite is a sibling of the GLB. Never walk or dispose the model's resource tree.
export function createLayer({api,tracked,toast}){
 let owner=null,sprite=null,serial=0
 const tuck=document.querySelector('#sp-tuck')
 function clear(){
  serial++;owner=null;tuck.hidden=true
  if(!sprite)return
  sprite.removeFromParent()
  sprite.material.map.dispose()
  sprite.material.dispose()
  sprite=null
 }
 function show(id){
  clear()
  const target=document.querySelector('#target-'+api.getStableIndex())
  if(!target||!tracked())return false
  const token=serial
  owner=id
  new THREE.TextureLoader().load('assets/spirits/'+id+'.svg',map=>{
   if(token!==serial||!tracked()){map.dispose();return}
   map.colorSpace=THREE.SRGBColorSpace
   sprite=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,depthWrite:false,depthTest:false}))
   sprite.name='spirit-'+id
   sprite.position.set(.23,-.17,.18);sprite.scale.set(.4,.4,1);sprite.renderOrder=68
   target.object3D.add(sprite);tuck.hidden=false
  },undefined,()=>{if(token===serial){clear();toast('精灵图层加载失败，请稍后再试')}})
  return true
 }
 tuck.onclick=clear
 for(const ev of ['product-target-lost','product-target-found','ar-camera-started','pagehide'])addEventListener(ev,clear)
 return {show,clear,get id(){return owner}}
}
