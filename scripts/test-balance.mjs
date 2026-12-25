// Deterministic engine sample. Browser evidence is generated separately by test-spirits.mjs.
import assert from 'node:assert/strict'
const root=process.argv.includes('--root=dist')?'../dist/src/':'../src/'
const {createBattle,takeTurn}=await import(root+'spirit-combat.js')
const {pets}=await import(root+'spirit-data.js')
const {createGame}=await import(root+'spirit-game.js')
const {fresh}=await import(root+'spirit-storage.js')
const first={kind:'skill',index:0}
const report={solo:[],milestones:[]}
for(const p of pets){
 let wins=0
 const turns=[]
 for(let i=0;i<256;i++){
  let b=createBattle({team:[{id:p.petId,level:1}],seed:i*10007,tutorial:true})
  while(!b.outcome&&b.turn<24)b=takeTurn(b,first)
  if(b.outcome==='win')wins++
  turns.push(b.turn)
 }
 assert.equal(wins,256)
 report.solo.push({id:p.petId,samples:256,wins,min:Math.min(...turns),max:Math.max(...turns)})
}
let seed=42
const game=createGame({db:{s:fresh(),save(){}},roll:()=>seed++})
game.unlock('04')
for(let i=1;i<=13;i++){
 assert.equal(game.begin({enemy:0,difficulty:2}),true)
 for(let j=0;j<20&&game.state.activeBattle;j++)game.act(first)
 assert.equal(game.state.stats.wins,i)
 if(i===12){
   assert.equal(game.state.pets.xianfeng.level,9)
   assert.equal(game.state.pets.xianfeng.xp,120)
 }
 const totals=game.state.medals.filter(m=>/^win/.test(m))
 assert.deepEqual(totals,[1,3,5,8,12].filter(n=>n<=i).map(n=>'win'+n))
 if(game.result.added.length)report.milestones.push({wins:i,added:game.result.added})
}
assert.equal(game.state.pets.xianfeng.level,10)
report.afterThirteen=game.state.pets.xianfeng
console.log(JSON.stringify(report,null,2))
