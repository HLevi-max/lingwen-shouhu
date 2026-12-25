import {pets,byPet,medals,XP} from './spirit-data.js'
import {clamp} from './spirit-combat.js'
export const KEY='tiger-bird-spirits-v1'
export const fresh=()=>({version:1,pets:{},team:[],medals:[],dates:{},cosmetics:[],
 stats:{wins:0,losses:0,practiceWins:0,practiceLosses:0,typeAdvantageHits:0,tacticalDefenses:0,winners:[],lostLastBattle:false,comeback:false},
 activeBattle:null,settings:{soundEnabled:false},resetSources:[]})
const int=v=>Number.isSafeInteger(v)&&v>0?v:0
const unique=a=>Array.isArray(a)?[...new Set(a)]:[]
export function canWear(s,id,key){
 const p=s.pets[id]
 return !!p&&(key==='default'||(key==='bond'&&p.bond>=5)||(key==='bloom'&&p.level>=4)||s.medals.includes(key))
}
export function restore(raw){
 if(!raw||raw.version!==1||typeof raw.pets!=='object'||!raw.pets||Array.isArray(raw.pets))throw Error('存档格式异常')
 const s=fresh()
 for(const key of unique(raw.medals)){
  if(!medals.some(m=>m.id===key))continue
  s.medals.push(key)
  const day=raw.dates?.[key]
  if(typeof day==='string'&&/^\d{4}-\d\d-\d\d$/.test(day))s.dates[key]=day
 }
 s.cosmetics=s.medals.slice()
 for(const {petId:id} of pets){
  const p=raw.pets[id]
  if(!p||p.unlocked!==true)continue
  const level=clamp(int(p.level),1,10)
  s.pets[id]={unlocked:true,level,xp:level===10?0:Math.min(int(p.xp),XP[level-1]-1),bond:Math.min(int(p.bond),100),appearance:'default'}
  if(canWear(s,id,p.appearance))s.pets[id].appearance=p.appearance
 }
 const owned=id=>!!byPet(id)&&!!s.pets[id]
 s.team=unique(raw.team).filter(owned).slice(0,3)
 for(const k of Object.keys(s.stats)){
  if(k==='winners')s.stats.winners=unique(raw.stats?.winners).filter(owned)
  else s.stats[k]=typeof s.stats[k]==='boolean'?raw.stats?.[k]===true:int(raw.stats?.[k])
 }
 s.resetSources=unique(raw.resetSources).filter(id=>pets.some(p=>p.sourceId===id))
 return s
}
export function storage(getStore=()=>globalThis.localStorage){
 let s=fresh(),warning='',retreated=false,store
 try{
  store=getStore()
  const data=store.getItem(KEY)
  if(data!==null){
   const raw=JSON.parse(data)
   s=restore(raw)
   retreated=!!raw.activeBattle&&!raw.activeBattle.practice
   if(raw.activeBattle)save(s)
  }
 }catch{fallback()}
 function fallback(){
  store=null
  warning='本机存档暂不可用，进度仅在本次打开期间保留。'
 }
 function save(state){
  if(!store)return
  try{store.setItem(KEY,JSON.stringify(state))}catch{fallback()}
 }
 return {s,save,retreated,get warning(){return warning}}
}
