// A contact sheet of unaltered browser captures, separate from the playable app.
import {chromium} from 'playwright'
import {readFileSync,existsSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const root=fileURLToPath(new URL('../artifacts/spirits/',import.meta.url))
const items=[
 ['01-unlock','首次点亮','02 伏虎闻香 · 苏醒提示'],
 ['02-growth','精灵养成','琥烟 · 护盾与削弱'],
 ['03-team','三只同行','首发和两名替补'],
 ['04-intent','读懂意图','挑战强取 · 留心重击'],
 ['05-advantage','属性克制','三铃交错 · 风散烟'],
 ['06-win','战斗结算','经验、升级和新技能'],
 ['07-medals','荣誉墙','5 胜 · 点亮 8 枚奖牌'],
 ['08-small','小屏实测','375 × 812 · 练习对战']
]
const browser=await chromium.launch({headless:true})
try{
 const p=await browser.newPage({viewport:{width:1640,height:2130},deviceScaleFactor:1})
 const src=(filename,mime='png')=>'data:image/'+mime+';base64,'+readFileSync(root+filename).toString('base64')
 const thumb=id=>src('../../assets/spirits/'+id+'.svg','svg+xml')
 const panels=items.map(([filename,title,sub],i)=>{
  if(!existsSync(root+filename+'.png'))throw Error(filename)
  return `<article><div class="cap"><b>0${i+1}</b><h2>${title}</h2><small>${sub}</small></div><img src="${src(filename+'.png')}"></article>`
 }).join('')
 await p.setContent(`<!doctype html><meta charset="utf-8"><style>
  *{box-sizing:border-box}body{margin:0;padding:50px 57px;background:radial-gradient(ellipse at 50% -40%,#226353,#071e20 72%);font-family: "Microsoft Yahei",sans-serif;color:#ffedc9}header{display:flex;align-items:center;justify-content:space-between;padding-bottom:28px;border-bottom:1px solid #998261}
  h1,h2{margin:0;font-family:SimSun,serif}h1{font-size:62px;letter-spacing:7px;margin-top:7px}label{color:#d7b57a;font-weight:600;letter-spacing:5px;font-size:21px}aside{display:flex;align-items:center;gap:18px}
  aside img{width:124px;height:124px}main{display:grid;grid-template-columns:repeat(4,1fr);gap:36px 30px;padding:32px 0}
  .cap{display:grid;grid-template-columns:58px 1fr;gap:0 12px;align-items:center;margin:0 0 17px 3px}
  b{grid-row:span 2;font-size:27px;color:#ebc986;display:grid;place-items:center;border-radius:50%;width:56px;height:56px;border:1px solid #b09764;font-family:Georgia}h2{font-size:30px;letter-spacing:3px}small{color:#b4cfc6;font-size:18px;margin-top:4px}
  article>img{display:block;width:100%;height:779px;object-fit:contain;object-position:top;border:1px solid #8d8161;border-radius:15px}footer{border-top:1px solid #8d8161;padding:29px 0;display:flex;justify-content:space-between;color:#c8dcd2;font-size:21px;letter-spacing:2px}
 </style><header><div><label>赣博寻珍  ·  AR 数字特展</label><h1>灵纹守护战</h1></div><aside>${['huyan','yanguang','xianfeng','shanqing','cixue'].map(id=>'<img src="'+thumb(id)+'">').join('')}</aside></header><main>${panels}</main><footer><span>浏览器验收截图　/　Chromium · Playwright</span><span>模拟相机输入　·　MindAR 图像识别　·　个人本机存档</span></footer>`)
 await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))
 await p.screenshot({path:root+'../验收总览.png',fullPage:true})
 console.log('8 screenshots · acceptance board saved')
}finally{await browser.close()}
