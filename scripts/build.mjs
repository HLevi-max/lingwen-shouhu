import { cpSync,existsSync,mkdirSync,readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
const root=fileURLToPath(new URL('../',import.meta.url))
const read=f=>readFileSync(resolve(root,f))
if(!read('index.html').equals(read('ar.html')))throw Error('AR 两个入口不一致')
const products=JSON.parse(read('assets/products.json'))
for(const [i,p] of products.entries()){
 if(p.id!==String(i+1).padStart(2,'0'))throw Error('卡片顺序错误')
 for(const f of [p.model,p.card,p.render,p.flat,'target-src/'+p.id+'.png'])if(!existsSync(resolve(root,f)))throw Error(f)
}
mkdirSync(resolve(root,'dist'),{recursive:true})
for(const f of ['index.html','ar.html','gallery.html','yaji.html','assets','art','vendor','target-src','yaji','src','landscape.png','mark.svg','bronze.png','MaShanZheng-OFL.txt','brush.ttf','gallery.css','scan.css',...['qr','gallery','stage','foyer','craft','models','exhibits'].map(k=>k+'.js')]){
 cpSync(resolve(root,f),resolve(root,'dist',f),{recursive:true})
}
console.log('dist 构建完成 · '+products.length+' 张 AR 卡 · 两个识卡入口完全一致')
