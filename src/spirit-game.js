import {pets,byPet,bySource,medals,requirements,difficulties,enemies} from './spirit-data.js'
import {createBattle,takeTurn,gain} from './spirit-combat.js'
import {fresh,canWear,storage} from './spirit-storage.js'
export function localDay(d=new Date()){
 return [d.getFullYear(),d.getMonth()+1,d.getDate()].map(n=>String(n).padStart(2,'0')).join('-')
}
export function earn(s,day=localDay()){
 const added=[]
 for(const m of medals){
  if(!s.medals.includes(m.id)&&m.progress(s)>=m.goal){
   s.medals.push(m.id);s.dates[m.id]=day;s.cosmetics.push(m.id);added.push(m.id)
  }
 }
 return added
}
// A completed battle is consumed in the same write as rewards. No pending payout on reload.
export function settle(s,b){
 if(s.activeBattle!==b||!b.outcome)return null
 s.activeBattle=null
 const won=b.outcome==='win',t=s.stats
 const r={won,practice:b.practice,enemy:b.enemy,gains:[],added:[],round:b.turn,events:b.events,seed:b.seed}
 if(b.practice){t[won?'practiceWins':'practiceLosses']++;return r}
 t.typeAdvantageHits+=b.hits;t.tacticalDefenses+=b.tactics
 if(won){
  t.wins++
  if(t.lostLastBattle)t.comeback=true
  t.winners=[...new Set([...t.winners,...b.used])]
 }else t.losses++
 t.lostLastBattle=!won
 const xp=won?difficulties[b.difficulty].xp:10
 for(const [id,p] of Object.entries(s.pets)){
  const inTeam=b.team.some(q=>q.id===id)
  const amount=inTeam?xp:won?Math.floor(xp*.25):0
  if(!amount)continue
  const q=gain(p,amount)
  const skills=byPet(id).skills.filter((_,i)=>requirements[i]>p.level&&requirements[i]<=q.level).map(k=>k.name)
  r.gains.push({id,amount:p.level===10?0:amount,from:p.level,to:q.level,skills,inTeam,bloom:p.level<4&&q.level>=4})
  s.pets[id]=q
 }
 r.added=earn(s)
 return r
}
export function createGame({db=storage(),roll=()=>crypto.getRandomValues(new Uint32Array(1))[0]}={}){
 let s=db.s,result=null
 const taps=new Map()
 const save=()=>db.save(s)
 const owns=id=>!!byPet(id)&&!!s.pets[id]?.unlocked
 function unlock(sourceId){
  const p=bySource(sourceId)
  if(!p||owns(p.petId))return null
  s.resetSources=s.resetSources.filter(id=>id!==sourceId)
  s.pets[p.petId]={unlocked:true,level:1,xp:0,bond:0,appearance:'default'}
  if(s.team.length<3)s.team.push(p.petId)
  const added=earn(s)
  save()
  return {id:p.petId,added}
 }
 function sync(has){
  for(const p of pets)if(has(p.sourceId)&&!s.resetSources.includes(p.sourceId))unlock(p.sourceId)
 }
 function editTeam(id,lead=false){
  if(!owns(id)||s.activeBattle)return false
  const list=s.team.filter(k=>k!==id)
  if(lead)list.unshift(id)
  else if(list.length===s.team.length)list.push(id)
  if(list.length>3)return false
  s.team=list;save();return true
 }
 function bond(id){
  const count=taps.get(id)||0
  if(!owns(id)||count>=5||s.pets[id].bond>=100)return false
  taps.set(id,count+1);s.pets[id].bond++;save();return true
 }
 function wear(id,key){
  if(!owns(id)||!canWear(s,id,key))return false
  s.pets[id].appearance=key;save();return true
 }
 function begin({enemy=0,difficulty=0,practice=false,guests=[],tutorial=false}={}){
  if(s.activeBattle||!enemies[enemy]||!difficulties[difficulty])return false
  const ids=practice?guests:s.team
  if(!practice&&(s.stats.wins<enemies[enemy].wins||!ids.every(owns)))return false
  if(!ids.length||ids.length>3||!ids.every(byPet)||new Set(ids).size!==ids.length)return false
  const team=ids.map(id=>({id,level:practice?4:s.pets[id].level}))
  s.activeBattle=createBattle({team,enemy,difficulty,practice,tutorial,seed:roll()})
  result=null;save();return true
 }
 function act(action){
  if(!s.activeBattle)return null
  const b=takeTurn(s.activeBattle,action)
  s.activeBattle=b
  if(b.outcome)result=settle(s,b)
  save();return b
 }
 function retreat(){s.activeBattle=null;result=null;save()}
 function reset(has){
  s=fresh();result=null
  // A reset leaves the underlying book untouched. Explicit reclaim is available on lit entries.
  s.resetSources=pets.filter(p=>has(p.sourceId)).map(p=>p.sourceId)
  save()
 }
 return {get state(){return s},get result(){return result},get warning(){return db.warning},retreated:db.retreated,
  owns,unlock,sync,editTeam,bond,wear,begin,act,retreat,reset,clearResult(){result=null},taps:id=>taps.get(id)||0}
}
