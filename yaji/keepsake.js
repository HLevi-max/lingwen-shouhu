/* 固定 1080 × 1440 版心。实景、三维和纪念纹样逐层合成，不采集操作界面。 */
(() => {
'use strict'
const Y=window.Yaji,{S,short,scene,camera,picture,verse,style,date}=Y
const gold='#f4d699',cream='#fff1cf',mist='#cbdfd2',night='#081f1c'
const cover=(g,img,x,y,w,h)=>{
 const a=img.videoWidth||img.naturalWidth||img.width,b=img.videoHeight||img.naturalHeight||img.height,k=Math.max(w/a,h/b)
 g.drawImage(img,(a-w/k)/2,(b-h/k)/2,w/k,h/k,x,y,w,h)
}
function freeze(live){
 const sq=document.createElement('canvas');sq.width=sq.height=972
 const g=sq.getContext('2d')
 if(live){
   g.save()
   if(camera.front){g.translate(972,0);g.scale(-1,1)}
   cover(g,camera.video,0,0,972,972)
   g.restore()
 }
 const view=scene.view
 const w=scene.model?972:972*.66*scene.pose.zoom
 g.drawImage(view,(972-w)/2+972*scene.pose.x,(972-w)/2+972*scene.pose.y,w,w)
 return sq
}
Y.makePrint=async function(list,main='',live=false){
 const full=list.length===5
 if(![3,5].includes(list.length)||list.some(id=>!S.done[id])||new Set(list).size!==list.length||(main&&!list.includes(main)))throw Error('请先完成互动')
 const frozen=main?freeze(live):null
 const c=document.createElement('canvas');c.width=1080;c.height=1440
 const g=c.getContext('2d')
 const images={}
 const paths=['landscape.png',...list.map(id=>'yaji/'+id+'.svg')]
 if(!main){if(full)paths.push('yaji/crest.svg');else paths.push(...list.map(id=>'art/'+id+'.webp'))}
 await Promise.all([...paths.map(async path=>{images[path]=await picture(path)}),document.fonts.load('60px Ya','五器雅集唤醒令')])
 const background=images['landscape.png']
 function text(str,x,y,size,color=cream,font='"Microsoft YaHei",sans-serif',max=944){
  g.fillStyle=color;g.font=size+'px '+font;g.textAlign='center';g.fillText(str,x,y,max)
 }
 const glyph=(id,x,y,s)=>g.drawImage(images['yaji/'+id+'.svg'],x-s/2,y-s/2,s,s)
 function sticker(x,y,n){
   const path=Y.stickerPaths[S.done['06']?.sticker]
   if(!path||!list.includes('06'))return
   g.save();g.translate(x,y);g.scale(n/48,n/48)
   g.beginPath();g.arc(0,0,30,0,Math.PI*2)
   g.fillStyle='#153e35';g.fill();g.lineWidth=1.5;g.strokeStyle=gold;g.stroke()
   g.translate(-24,-24);g.lineCap='round';g.lineJoin='round';g.lineWidth=2.8
   g.stroke(new Path2D(path));g.restore()
 }
 const line=(x,y,r)=>{
   g.strokeStyle='#d6b67799';g.lineWidth=2;g.beginPath();g.moveTo(x-r,y);g.lineTo(x+r,y);g.stroke()
 }
 cover(g,background,0,0,1080,1440)
 const wash=g.createLinearGradient(0,0,0,1440)
 for(const [pos,col] of [[0,'#061714fb'],[.35,'#0b2d25aa'],[.62,'#08251eda'],[1,'#061915ff']])wash.addColorStop(pos,col)
 g.fillStyle=wash;g.fillRect(0,0,1080,1440)
 g.strokeStyle='#d8b87d';g.lineWidth=2;g.strokeRect(30,30,1020,1380)
 line(150,92,70);line(930,92,70);text('赣博寻珍 · AR 数字特展',540,105,34,gold)
 const mark='五器雅集·唤醒令'
 const footer=main?(live?'AR 合影':'插画纪念卡'):(full?'五器雅集':'三器留念')
 if(main){
   text(mark,540,185,57,cream,'Ya, KaiTi, serif')
   if(!live){
    cover(g,background,54,216,972,972)
    g.fillStyle='#03181744';g.fillRect(54,216,972,972)
   }
   g.drawImage(frozen,54,216)
   const rest=list.filter(i=>i!==main)
   rest.forEach((id,i)=>glyph(id, i%2===0?151:929, i<2?313:1022,116))
   const fade=g.createLinearGradient(0,1045,0,1189);fade.addColorStop(0,'#031a1300');fade.addColorStop(1,'#031a13df')
   g.fillStyle=fade;g.fillRect(54,1045,972,144)
   if(main==='06')sticker(301,1133,51)
   text(short(main)+'　·　'+(full?'五器雅集':'三器留念'),540,1151,45,cream,'SimSun,serif')
   text(list.map(id=>style(id)).join('　'),540,1261,34,gold)
 }else{
   text('五器雅集·唤醒令',540,175,32,mist)
   text(full?'我的五器雅集册':'三器留念',540,302,103,cream,'Ya, KaiTi, serif')
   if(full){
     g.shadowColor='#e8bf6655';g.shadowBlur=56;glyph('crest',540,600,475);g.shadowBlur=0
   }else{
     list.forEach((id,i)=>{
       g.save();g.translate(238+302*i,734);g.scale(1,.12);g.fillStyle='#001b1699';g.beginPath();g.arc(0,0,134,0,Math.PI*2);g.fill();g.restore()
       g.drawImage(images['art/'+id+'.webp'],94+302*i,436,288,288)
     })
   }
   text(verse(list),540,925,46,cream,'KaiTi,SimSun,serif')
   line(540,979,427)
   list.forEach((id,i)=>{
    const x=540+(i-(list.length-1)*.5)*(full?185:272)
    glyph(id,x,1075,124)
    if(id==='06')sticker(x+48,1118,43)
    text(short(id),x,1196,36,gold,'SimSun,serif')
    text(style(id),x,1251,26,mist,undefined,full?168:245)
   })
 }
 line(540,1306,427)
 text(footer+'　 /　'+date()+'　 /　'+S.serial,540,1366,27,gold)
 return c.toDataURL('image/jpeg',.96)
}
})()
