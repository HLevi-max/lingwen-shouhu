/* 唤醒令只记录这一次个人旅程，与展厅收藏、七卡图鉴互不写入。 */
(() => {
'use strict'
const ids=['02','03','04','05','06'], K='ganbo-wuqi-v1'
const names=['香炉','夜灯','风铃','折扇','雪球']
const seals=['轻烟印','灯影印','月铃印','山水印','初雪印']
const praise=['一缕烟，绕上虎钮。','一窗暖光，檐角也亮了。','三铃相过，月下有风。','山落在你选的地方。','这场雪，落进了你的画里。']
const guide=['提起炉盖，看香烟轻绕。','点亮灯火，照见月窗。','轻拨风铃，看三铃交错。','收拢青山，展开长卷。','转动发条，让初雪飘落。']
const layouts=['山水居中','两岸留白','群峰横展'], weather=['初雪','落雪','雪夜'], stickers=['松枝','月牙','小灯'], bells=['左','中','右']
const product=id=>window.models.find(p=>p.id===id)
const short=id=>names[ids.indexOf(id)]
const cap=(n,lo,hi)=>Math.min(hi,Math.max(lo,n))
const asset=p=>window.PACK?.[p]||p
function picture(path){
  return new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src=asset(path)})
}
const pad=n=>String(n).padStart(2,'0')
const date=(sep='.')=>{let d=new Date();return [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join(sep)}
const pick=()=>Math.floor(Math.random()*3)
function fresh(id){
  return ({
    '02':{lid:0,smoke:pick(),choice:-1},
    '03':{on:false,light:25,tuned:false},
    '04':{struck:false,order:['012','021','102','120','201','210'][Math.floor(Math.random()*6)],index:0},
    '05':{closed:false,layout:-1,opening:100,offset:0,spread:false,moved:false},
    '06':{turn:0,snow:-1,sticker:-1}
  })[id]
}
const valid=(n,a=0,b=2)=>Number.isInteger(n)&&n>=a&&n<=b
function sanitize(id,o){
  const d=fresh(id)
  if(o&&typeof o==='object'){
    for(const k in d){
      let v=o[k]
      if(typeof v!==typeof d[k])continue
      if(typeof v==='boolean'||(k==='order'&&v.length===3&&v.split('').sort().join('')==='012'))d[k]=v
      else if(valid(v,...({light:[0,100],lid:[0,100],index:[0,3],turn:[0,3],opening:[0,100],offset:[-100,100]}[k]||[Math.min(d[k],0),2])))d[k]=v
    }
  }
  return d
}
function passes(id,d){
 if(!d)return false
 switch(id){
 case '02':return d.lid===100&&d.choice===d.smoke
 case '03':return d.on&&d.tuned&&d.light>=45&&d.light<=65
 case '04':return d.struck&&d.index===3
 case '05':return d.closed&&valid(d.layout)&&d.opening>=60&&d.spread&&d.moved
 case '06':return d.turn===3&&valid(d.snow)&&valid(d.sticker)
 default:return false
 }
}
function make(){
 return {v:1,mode:'',serial:'',last:'',draft:{},done:{},selected:[],lightweight:false,stats:{},feedback:null,switches:0}
}
let ok=true
const S=make()
function save(){
 try{localStorage.setItem(K,JSON.stringify({...S,at:Date.now()}));ok=true}
 catch{ok=false}
 document.body.classList.toggle('memory',!ok)
}
function restore(){
 let data
 try{data=JSON.parse(localStorage.getItem(K))}catch{ok=false}
 if(data?.v!==1||!['quick','full'].includes(data.mode)||!/^YJ-\d{8}-[A-Z0-9]{4}$/.test(data.serial))return
 for(const id of ids){
   if(data.draft?.[id])S.draft[id]=sanitize(id,data.draft[id])
   const old=sanitize(id,data.done?.[id])
   if(passes(id,old))S.done[id]=old
   if(data.stats?.[id]){
     const rec=S.stats[id]={}
     for(const p of ['discovery','started','ms','retry','stage','light'])rec[p]=Number.isFinite(data.stats[id][p])?Math.max(0,data.stats[id][p]):0
   }
 }
 S.mode=data.mode;S.serial=data.serial
 S.last=ids.includes(data.last)&&S.draft[data.last]?data.last:''
 S.selected=ids.filter(id=>S.done[id]&&Array.isArray(data.selected)&&data.selected.includes(id)).slice(0,3)
 S.lightweight=!!data.lightweight
 S.switches=Number(data.switches)||0
 if(data.feedback&&ids.includes(data.feedback.best)&&valid(data.feedback.issue,0,5))S.feedback={best:data.feedback.best,issue:data.feedback.issue}
}
restore()
function begin(mode){
 if(!['quick','full'].includes(mode))return
 if(!S.serial)S.serial='YJ-'+date('')+'-'+Array.from({length:4},()=>('ABCDEFGHJKLMNPQRSTUVWXYZ23456789')[Math.floor(Math.random()*32)]).join('')
 if(S.mode&&S.mode!==mode)S.switches++
 S.mode=mode;save()
}
const earned=()=>ids.filter(id=>S.done[id])
const count=()=>earned().length
const quick=()=>S.mode==='quick'
const ready=()=>!!S.mode&&count()>=(quick()?3:5)
const available=id=>ids.includes(id)&&!!(S.done[id]||S.draft[id])
function selection(){
 const e=earned()
 if(!ready())return []
 if(!quick())return e
 return e.length===3?e:e.filter(id=>S.selected.includes(id)).slice(0,3)
}
let measuring='',startTime=0
function pause(){
 if(measuring&&S.stats[measuring]&&!S.done[measuring]){
   S.stats[measuring].ms+=Math.round(performance.now()-startTime)
 }
 measuring=''
}
function resume(id){
 pause()
 if(!S.stats[id]||S.done[id]||document.hidden)return
 measuring=id;startTime=performance.now()
}
function discover(id,seconds=0){
 if(!S.mode||!ids.includes(id))return false
 if(!available(id))S.draft[id]=fresh(id)
 if(!S.stats[id])S.stats[id]={discovery:Math.round(seconds),started:0,ms:0,retry:0,stage:1,light:0}
 S.last=S.draft[id]?id:''
 save();return true
}
function action(id,phase=2,bad=false){
 const r=S.stats[id]
 if(r&&!S.done[id]){r.started=1;r.stage=Math.max(r.stage,phase);if(bad)r.retry++;if(S.lightweight)r.light=1}
 if(measuring===id)resume(id)
 save()
}
function complete(id,accept=false){
 const d=S.draft[id]
 if(!passes(id,d))return false
 if(S.done[id]&&!accept)return false
 pause()
 if(S.stats[id])S.stats[id].stage=5
 S.done[id]={...d};delete S.draft[id];S.last=''
 if(S.selected.length<3&&!S.selected.includes(id))S.selected.push(id)
 save();return true
}
function reset(){
 pause();Object.assign(S,make())
 try{localStorage.removeItem(K)}catch{}
}
function style(id){
 const d=S.done[id]
 if(!d)return ''
 return {'02':'轻烟','03':(d.light<52?'微亮':d.light<59?'暖亮':'明亮')+' '+d.light,
  '04':d.order?.split('').map(i=>bells[i]).join('·'),
  '05':layouts[d.layout],'06':weather[d.snow]+' · '+stickers[d.sticker]}[id]
}
function verse(list){
 const has=id=>list.includes(id)
 const fan=has('05')?['青山停在扇心','我为两岸留了白','群峰铺满扇面'][S.done['05'].layout]:''
 const snow=has('06')?['一粒雪落上檐角','细雪漫过松梢','雪夜点亮一扇窗'][S.done['06'].snow]:''
 if(fan&&snow)return fan+'，'+snow+'。'
 const lamp=has('03')?style('03').split(' ')[0]:''
 const wind=has('04')?['左铃先动','中铃先动','右铃先动'][S.done['04'].order[0]]:''
 if(!fan&&!snow)return '轻烟穿过'+lamp+'的月窗，'+wind+'。'
 const first=has('02')?(lamp?'轻烟绕过'+lamp+'的檐角':'轻烟绕过月铃'):wind+'，檐下'+lamp
 return first+'，'+(fan||snow)+'。'
}
window.Yaji={S,ids,guide,seals,praise,layouts,weather,stickers,bells,product,short,cap,asset,picture,date,save,begin,earned,count,quick,ready,available,selection,discover,fresh,passes,action,complete,reset,pause,resume,style,verse,stored:()=>ok}
})()
