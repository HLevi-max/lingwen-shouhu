// Pure transitions. Only complete, actionable frames ever leave takeTurn().
import {byPet,cycle,requirements,XP,enemies,difficulties} from './spirit-data.js'
export const clamp=(n,a,b)=>Math.max(a,Math.min(n,b))
export function affinity(a,b){
 const i=cycle.indexOf(a)
 if(i<0)return 1
 return cycle[(i+1)%5]===b?1.3:cycle[(i+4)%5]===b?.75:1
}
export const relation=m=>m===1.3?'克制':m===.75?'受抗':'一般'
export function stats(id,level=1){
 const n=clamp(Math.trunc(level)||1,1,10)-1
 const [maxHp,attack,defense]=byPet(id).base.map((v,i)=>Math.round(v*(1+[.08,.07,.06][i]*n)))
 return {maxHp,attack,defense}
}
export function gain(p,amount){
 let {level,xp}=p
 xp+=amount
 while(level<10&&xp>=XP[level-1]){xp-=XP[level-1];level++}
 return {...p,level,xp:level===10?0:xp}
}
export function randomStep(seed){
 const next=(Math.imul(1664525,seed)+1013904223)>>>0
 return [next,.95+.10*(next/4294967296)]
}
export function damage(power,a,d,roll,scale=1){
 const mult=affinity(a.type,d.type)
 const basic=(power+a.attack*.4-d.defense*.35)*mult*roll*scale
 const raw=basic*(1-(a.weak?.value||0))
 const estimate=Math.max(3,Math.round(raw))
 const total=Math.max(3,Math.round(raw*(1-(d.guard?.value||0))))
 const absorbed=Math.min(d.shield,total)
 const loss=Math.min(d.hp,total-absorbed)
 // Compare identical rolls. Exclude overkill, weakening and element bonuses as sources of credit.
 const tactical=(d.guard||absorbed>0)&&total-absorbed<=estimate*.70
 return {estimate,total,loss,absorbed,mult,tactical:!!tactical}
}
function fighter(id,level){
 const p=byPet(id),s=stats(id,level)
 return {id,level,name:p.name,type:p.type,...s,hp:s.maxHp,mp:50,shield:0}
}
export function createBattle({team,enemy=0,difficulty=0,practice=false,seed,tutorial=false}){
 if(!team?.length||team.length>3||new Set(team.map(t=>t.id)).size!==team.length||
    team.some(t=>!byPet(t.id)||!Number.isInteger(t.level)||t.level<1||t.level>10)||
    !enemies[enemy]||!difficulties[difficulty]||!Number.isInteger(seed)) throw Error('对局配置无效')
 const e=enemies[enemy], [hp,attack,defense]=e.base, maxHp=Math.round(hp*difficulties[difficulty].hp)
 const b={team:team.map(t=>fighter(t.id,t.level)),active:0,enemy,difficulty,practice,tutorial,seed:seed>>>0,rng:seed>>>0,
  foe:{name:e.name,type:e.type,attack,defense,maxHp,hp:maxHp,shield:0},phase:1,move:0,
  turn:1,node:'idle',history:[],events:[],hits:0,tactics:0,used:[team[0].id],outcome:null}
 b.node='player_turn'
 return b
}
export function nextMove(b){
 const e=enemies[b.enemy],loop=b.phase===1?e.moves:e.second
 return b.boosted?e.hiddenMove:loop[b.move]
}
export function intent(b){
 const m=nextMove(b)
 return b.foe.hidden?{kind:m.kind,name:'意图遮蔽',detail:'仅显示行动类别'}:{kind:m.kind,name:m.name,detail:m.detail}
}
function advance(b){
 const e=enemies[b.enemy]
 if(b.phase===1&&e.second&&b.foe.hp*2<=b.foe.maxHp){
  b.phase=2;b.move=0
  b.events.push({type:'phase',text:'第二阶段 · 寒潮将至'})
 }else{
  const n=(b.phase===1?e.moves:e.second).length
  b.move=(b.move+1)%n
  b.boosted=!!(b.foe.hidden&&e.hiddenMove)
 }
}
export function available(b,a){
 if(!b||b.outcome||!a)return '对局已结束'
 const p=b.team[b.active]
 if(a.kind==='swap'){
  return !Number.isInteger(a.index)||!b.team[a.index]?.hp||a.index===b.active?'请选择存活的替补':''
 }
 if(!p.hp)return '请换上替补'
 if(a.kind==='defend')return ''
 if(a.kind!=='skill'||!Number.isInteger(a.index))return '无效操作'
 const k=byPet(p.id).skills[a.index]
 if(!k)return '无效技能'
 if(p.level<requirements[a.index])return requirements[a.index]+' 级解锁'
 return p.mp<k.cost?'需 '+k.cost+' 灵力':''
}
const pct=n=>Math.round(n*100)+'%'
function perform(b,skill,player){
 const pet=b.team[b.active],src=player?pet:b.foe,dst=player?b.foe:pet
 const side=player?'我方':'对方'
 const emit=(type,text,data={})=>b.events.push({side,type,text,skill:skill.name,...data})
 const weakening=src.weak
 let attacked=false
 for(const effect of skill.effects){
  const {type,value,scale}=effect
  switch(type){
   case 'damage':{
    attacked=true
    let roll;[b.rng,roll]=randomStep(b.rng)
    const d=damage(value,src,dst,roll,player?1:difficulties[b.difficulty].damage)
    dst.shield-=d.absorbed;dst.hp-=d.loss
    const tactic=!player&&skill.kind==='高伤害'&&d.tactical
    if(tactic)b.tactics++
    if(player&&d.mult>1)b.hits++
    emit(type,relation(d.mult)+' · '+dst.name+' −'+d.loss+(d.absorbed?'，盾挡 '+d.absorbed:'')+
     (dst.guard?'，守护 −'+pct(dst.guard.value):'')+(weakening?'，削弱 −'+pct(weakening.value):'')+
     (tactic?'，化解重击':''),{...d,tactic,roll,pulses:skill.pulses||1})
    if(dst.guard&&--dst.guard.count<=0)delete dst.guard
    break
   }
   case 'heal':{
    const n=Math.min(src.maxHp-src.hp,Math.round(value+scale*src.attack))
    src.hp+=n;emit(type,'生命 +'+n,{amount:n});break
   }
   case 'shield':{
    const n=Math.round(value+scale*src.defense)
    src.shield+=n;emit(type,'护盾 +'+n,{amount:n});break
   }
   case 'shieldBreak':{
    const n=Math.min(value,dst.shield)
    dst.shield-=n;emit(type,'破盾 '+n,{amount:n});break
   }
   case 'guard':
    src.guard={value,count:1,once:effect.once}
    emit(type,'受击减伤 '+pct(value)+(effect.once?'，灵力 +'+effect.regen:''));break
   case 'weaken':
    dst.weak={value,count:effect.count,until:effect.until}
    emit(type,dst.name+'下次'+(effect.until==='action'?'行动':'攻击')+' −'+pct(value));break
   case 'cleanse':
    emit(type,src.weak?'已净化':'无减益');delete src.weak;break
   case 'hide':src.hidden=true;emit(type,'下次意图遮蔽');break
   case 'reveal':
    if(dst.hidden){delete dst.hidden;emit(type,'揭示 '+nextMove(b).name+' · '+nextMove(b).detail)}
    break
   default:throw Error('未知效果 '+type)
  }
 }
 if(weakening&&(attacked||weakening.until==='action')&&--weakening.count<=0)delete src.weak
}
export function takeTurn(previous,action){
 const reason=available(previous,action)
 if(reason)throw Error(reason)
 const b=structuredClone(previous), p=b.team[b.active],log=[b.node]
 b.history.push({...action});b.events=[]
 const flow=node=>{b.node=node;log.push(node)}
 b.trace=log
 if(action.kind==='swap'){
  b.active=action.index
  const q=b.team[b.active]
  if(!b.used.includes(q.id))b.used.push(q.id)
  b.events.push({side:'我方',type:'swap',text:q.name+' 上场',skill:p.hp?'换宠':'替补'})
  if(!p.hp){flow('player_turn');return b}
 }
 flow('resolving_player')
 if(action.kind==='skill'){
  const k=byPet(p.id).skills[action.index]
  p.mp-=k.cost
  perform(b,k,true)
 }else if(action.kind==='defend'){
  const regen=Math.min(20,100-p.mp)
  p.mp+=regen
  perform(b,{name:'灵纹守护',effects:[{type:'guard',value:.4,once:true,regen}]},true)
 }
 if(!b.foe.hp){
  b.outcome='win';flow('result');return b
 }
 flow('enemy_turn')
 // Honour the telegraphed move even if this hit crossed the boss threshold.
 const planned=nextMove(b)
 delete b.foe.hidden
 flow('resolving_enemy')
 perform(b,planned,false)
 const q=b.team[b.active]
 if(q.guard?.once)delete q.guard
 if(q.hp&&action.kind!=='defend')q.mp=Math.min(100,q.mp+10)
 if(!q.hp)b.events.push({type:'faint',text:q.name+' · 灵力暂退'})
 if(!b.team.some(t=>t.hp)){
  b.outcome='loss';flow('result')
 }else{
  advance(b);b.turn++;flow(q.hp?'player_turn':'replacement')
 }
 return b
}
export function replay(config,actions){return actions.reduce(takeTurn,createBattle(config))}
