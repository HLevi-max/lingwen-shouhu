import {test} from 'node:test'
import assert from 'node:assert/strict'
import {affinity,stats,gain,takeTurn,available,createBattle,intent,replay,damage} from '../src/spirit-combat.js'
import {createGame,earn,settle} from '../src/spirit-game.js'
import {pets,medals,XP,requirements,byPet} from '../src/spirit-data.js'
import {fresh,storage,restore,KEY} from '../src/spirit-storage.js'
import {readFileSync} from 'node:fs'
const ids=pets.map(p=>p.petId),cfg=(id='huyan',enemy=0)=>({team:[{id,level:4}],seed:713942,enemy})
const battle=(...args)=>createBattle(cfg(...args))
const skill=index=>({kind:'skill',index}),defend={kind:'defend'},swap=index=>({kind:'swap',index})
const game=()=>{
 const mem=new Map(),db=storage(()=>({getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)}))
 return [createGame({db,roll:()=>7}),mem]
}
test('eight real targets · only the five products, no alias of the source artifact',()=>{
 const products=JSON.parse(readFileSync(new URL('../assets/products.json',import.meta.url)))
 assert.equal(products.length,8)
 assert.deepEqual(products.filter(p=>p.source).map(p=>[p.id,p.kind]),pets.map(p=>[p.sourceId,p.source]))
 assert.deepEqual(ids,['huyan','yanguang','xianfeng','shanqing','cixue'])
 for(const p of pets)assert.equal(p.skills.length,4)
 assert.deepEqual(requirements,[1,1,2,4])
 assert.ok(readFileSync('index.html').equals(readFileSync('ar.html')))
})
test('25 ordered element pairs',()=>{
 const pairs=['风烟','烟光','光雪','雪山','山风']
 for(const a of pets)for(const b of pets)assert.equal(affinity(a.type,b.type),pairs.includes(a.type+b.type)?1.3:pairs.includes(b.type+a.type)?.75:1)
})
test('five stat lines × ten levels and exact XP caps',()=>{
 assert.deepEqual(XP,[50,70,90,110,130,150,170,190,210])
 for(const p of pets)for(let i=0;i<10;i++){
  const [h,a,d]=p.base
  assert.deepEqual(stats(p.petId,i+1),{maxHp:Math.round(h*(1+i*.08)),attack:Math.round(a*(1+i*.07)),defense:Math.round(d*(1+i*.06))})
 }
 assert.deepEqual(gain({level:1,xp:0},9999),{level:10,xp:0})
 assert.deepEqual(gain({level:2,xp:40},36),{level:3,xp:6})
})
test('20 skills, energy boundaries, level gates, multi-pulse counts once',()=>{
 for(const id of ids)for(let i=0;i<4;i++){
  const b=battle(id),p=b.team[0],k=byPet(id).skills[i]
  p.mp=k.cost
  const after=takeTurn(b,skill(i))
  assert.equal(after.team[0].mp,10)
  if(k.cost){p.mp--;assert.throws(()=>takeTurn(b,skill(i)),/灵力/)}
  if(i>=2){p.level=1;assert.match(available(b,skill(i)),/级解锁/)}
 }
 let b=takeTurn(battle('xianfeng'),skill(1))
 assert.equal(b.hits,1);assert.equal(b.events.filter(e=>e.type==='damage'&&e.side==='我方').length,1)
 assert.equal(b.events[0].pulses,3)
 assert.equal(takeTurn(battle(),defend).team[0].mp,70)
})
test('shield first, no negative pools, healing bounded, defense credit excludes overkill',()=>{
 const b=battle();b.foe.shield=8;b.foe.hp=1
 const end=takeTurn(b,skill(0))
 assert.equal(end.foe.shield,0);assert.equal(end.foe.hp,0)
 assert.equal(end.outcome,'win');assert.equal(end.events[0].absorbed,8)
 assert.equal(end.events.some(e=>e.side==='对方'),false)
 assert.equal(b.foe.hp,1)
 const q=battle('yanguang');q.move=2;q.team[0].hp-=2
 const t=takeTurn(q,skill(1));assert.equal(t.team[0].hp,t.team[0].maxHp)
 const d=damage(28,{type:'烟',attack:10},{type:'烟',defense:5,shield:1,hp:1},1)
 assert.equal(d.tactical,false)
})
test('weaken action vs attack, one-hit guard vs turn guard, cleanse',()=>{
 let b=battle('huyan');b.move=2
 assert.equal(takeTurn(b,skill(2)).foe.weak,undefined)
 b=battle('cixue');b.move=2;b=takeTurn(b,skill(1));assert.equal(b.foe.weak.value,.2)
 b=takeTurn(b,skill(0));assert.equal(b.foe.weak,undefined)
 b=battle('xianfeng');b.move=1;b=takeTurn(b,skill(0));assert.equal(b.team[0].weak.value,.15)
 assert.equal(takeTurn(b,defend).team[0].weak.value,.15)
 assert.equal(takeTurn(b,skill(2)).team[0].weak,undefined)
 b=battle('shanqing',1);b.move=2;b.team[0].mp=100
 assert.equal(takeTurn(b,defend).team[0].guard,undefined)
 b=takeTurn(b,skill(3));assert.ok(b.team[0].guard)
 b=takeTurn(b,skill(0));assert.equal(b.tactics,1);assert.equal(b.team[0].guard,undefined)
})
test('revealing a veiled 25-power hit and breaking shield, boss keeps announced plan',()=>{
 let b=battle('yanguang',2);b.move=3;b.foe.shield=18
 b=takeTurn(b,defend);assert.equal(intent(b).name,'意图遮蔽');assert.equal(intent(b).kind,'高伤害')
 b=takeTurn(b,skill(2))
 assert.equal(b.events[0].amount,12)
 assert.match(b.events[1].text,/眩光.*25/);assert.equal(b.events.at(-1).skill,'眩光')
 assert.equal(b.foe.hidden,undefined)
 b=battle('cixue',3);b.foe.hp=84;b.move=1
 b=takeTurn(b,skill(0));assert.equal(b.events[1].skill,'寒纹')
 assert.equal(b.phase,2);assert.equal(intent(b).name,'寒潮强袭')
})
test('switch spends a turn, replacement is free, seeded replay cannot mutate inputs',()=>{
 const c={...cfg(),team:ids.slice(0,3).map(id=>({id,level:1}))}
 const actions=[swap(2),defend,skill(0),skill(1)]
 assert.deepEqual(replay(c,actions),replay(c,actions))
 const b=createBattle(c)
 const x=takeTurn(b,swap(1))
 assert.equal(x.turn,2);assert.ok(x.team[1].hp<x.team[1].maxHp)
 assert.equal(x.events.at(-1).skill,'影袭')
 assert.deepEqual(x.trace,['player_turn','resolving_player','enemy_turn','resolving_enemy','player_turn'])
 b.team[0].hp=2
 const y=takeTurn(b,skill(0));assert.equal(y.node,'replacement')
 assert.equal(takeTurn(y,swap(1)).turn,2)
 assert.equal(y.team[0].hp,0)
})
test('ownership, reset and once-only reward, victory, loss, practice, retreat, unselected share',()=>{
 const [g,m]=game()
 assert.equal(g.begin(),false);assert.equal(g.unlock('01'),null);assert.equal(g.unlock('08'),null)
 for(const p of pets)g.unlock(p.sourceId)
 assert.equal(g.unlock('02'),null);assert.equal(g.editTeam('cixue'),false)
 assert.equal(g.state.team.length,3)
 assert.ok(g.begin())
 let b
 while(g.state.activeBattle)b=g.act(skill(0))
 assert.equal(settle(g.state,b),null)
 assert.equal(g.state.stats.wins,1);assert.equal(g.state.pets.huyan.xp,45);assert.equal(g.state.pets.cixue.xp,11)
 g.begin({enemy:1,difficulty:2})
 while(g.state.activeBattle)g.act(g.state.activeBattle.node==='replacement'?swap(g.state.activeBattle.team.findIndex(p=>p.hp)):defend)
 assert.equal(g.state.stats.losses,1);assert.equal(g.state.stats.wins,1);assert.equal(g.state.pets.huyan.xp,5)
 const snap=JSON.stringify(g.state.pets)
 assert.ok(g.begin({practice:true,guests:['xianfeng']}))
 while(g.state.activeBattle)g.act(skill(0))
 assert.equal(g.state.stats.practiceWins,1);assert.equal(g.state.stats.wins,1)
 g.begin();g.act(skill(1));g.retreat();assert.equal(JSON.stringify(g.state.pets),snap)
 assert.equal(m.size,1);assert.equal(JSON.parse(m.get(KEY)).activeBattle,null)
 g.reset(()=>true);g.sync(()=>true);assert.equal(g.owns('huyan'),false);assert.equal(g.state.medals.length,0)
})
for(const [i,m] of medals.entries())test(m.name+' · below threshold / awarded / never repeated',()=>{
 const s=fresh()
 const set=v=>{
  if(i<5)s.stats.wins=v
  if(i===5)s.stats.winners=ids.slice(0,v)
  if(i===6)s.stats.tacticalDefenses=v
  if(i===7)s.stats.typeAdvantageHits=v
  if(i===8)for(const id of ids.slice(0,v))s.pets[id]={unlocked:true}
  if(i===9)s.stats.comeback=!!v
 }
 set(m.goal-1);assert.ok(!earn(s).includes(m.id))
 set(m.goal);assert.deepEqual(earn(s),[m.id]);assert.deepEqual(earn(s),[])
 assert.equal(s.cosmetics.filter(k=>k===m.id).length,1)
})
test('filter corrupt data, unavailable storage survives, session bond cap',()=>{
 const s=restore({version:1,pets:{invalid:{},huyan:{unlocked:true,level:88,xp:2345,appearance:'hack'}},medals:['win1','win1','x'],team:['huyan','x','huyan']})
 assert.deepEqual(s.team,['huyan']);assert.deepEqual(s.medals,['win1']);assert.equal(s.pets.huyan.level,10)
 assert.equal(s.pets.huyan.xp,0);assert.equal(s.pets.huyan.appearance,'default')
 const db=storage(()=>({getItem:()=>null,setItem(){throw Error()}}))
 const g=createGame({db});g.unlock('02')
 for(let i=0;i<7;i++)g.bond('huyan')
 assert.equal(g.state.pets.huyan.bond,5);assert.ok(g.warning)
})
