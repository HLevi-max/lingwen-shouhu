import {pets,byPet,XP,requirements,looks,medals,elements,enemies,difficulties,rhyme,cycle} from './spirit-data.js'
import {available,intent,affinity,relation,stats} from './spirit-combat.js'
import {canWear} from './spirit-storage.js'
import {createLayer} from './spirit-ar.js'
import {localDay} from './spirit-game.js'

const $=s=>document.querySelector(s)
const img=(id,alt='')=>`<img src="assets/spirits/${id}.svg" alt="${alt}" draggable="false">`
const button=(act,text,val='',cls='',off=false,extra='')=>`<button type="button" data-s="${act}" data-v="${val}" class="${cls}" ${off?'disabled':''} ${extra}>${text}</button>`
const elem=t=>`<span class="sp-elem" style="--accent:${elements[t]}">${t}</span>`
const meter=(v,max,c='')=>`<span class="sp-meter ${c}"><i style="width:${100*v/max}%"></i></span>`
const close=label=>`<button class="sp-x" aria-label="${label}" data-close-panel>×</button>`
const pick=(act,v,text,on=false,disabled=false,cls='')=>button(act,text,v,cls,disabled,`aria-pressed="${on}"`)
const tabs=['养成','编队','战斗','奖牌']
const iconPaths=['M12 21C4 16 2 12 2 8a5 5 0 0 1 10-1A5 5 0 0 1 22 8q0 6-10 13Z','M9 7a3 3 0 1 0 0 1M21 7a3 3 0 1 0 0 1M2 19v-1a5 5 0 0 1 10 0v1M14 14q7-3 8 5','M12 2L3 6v6q1 6 9 10 8-4 9-10V6ZM8 12l3 3 5-6','M19 9a7 7 0 1 0 0 .1M7 14l-2 8 7-4 7 4-2-8M12 6v6M9 9h6']
const icon=i=>`<svg class="sp-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${iconPaths[i]}"/></svg>`
function figure(id,record={},name=''){
 const emblem=medals.find(m=>m.id===record.appearance)
 return `<div class="sp-figure ${record.level>=4?'sp-awake':''} ${record.appearance==='bloom'?'sp-bloom':''}">
  ${img(id,name)}${emblem?`<i>${img(emblem.id)}</i>`:record.appearance==='bond'?'<b class="sp-bow">◆</b>':''}
 </div>`
}
const describe=(f)=>[f.guard?'◇ 守护 40%':'',f.weak?'↓ 削弱 '+Math.round(f.weak.value*100)+'%':'',f.hidden?'◑ 遮蔽':''].filter(Boolean).join('　')
const feedback=b=>['我方','对方'].map(side=>{
 const list=b.events.filter(e=>e.side===side)
 return list.length?`<div><strong>${list[0].skill}</strong> ${list.map(e=>e.text).join(' · ')}</div>`:''
}).join('')+b.events.filter(e=>!e.side).map(e=>`<b>${e.text}</b>`).join('')
function hint(b){
 if(b.node==='replacement')return '灵力暂退，请点队伍中的同伴接替。本次接替不消耗回合。'
 if(!b.tutorial)return '先读意图，再选招式。守护可回灵，换宠也会消耗一回合。'
 if(b.turn===1)return '你先行动。点左上角的零消耗技能试试，留意相性标签。'
 if(b.turn===2)return '对手将干扰你。守护能减伤并回灵，净化能消除削弱。'
 if(b.turn===3)return '护盾先抵伤害。趁对手重整继续攻击，或用檐光破盾。'
 return '把对方生命降到 0 即可守住灵纹。'
}
export function createSpiritUI({game,panels,collection,api,tracked,translating,toast}){
 const layer=createLayer({api,tracked,toast})
 const content=$('#sp-content'),battle=$('#sp-battle'),dialog=$('#sp-dialog')
 const data=()=>game.state
 let tab=0,current=null,enemy=0,difficulty=0,practice=false,guests=['huyan','yanguang','xianfeng']
 let busy=false,timer=0,swapping=false,lastScroll=0
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const selected=()=>byPet(current)||byPet(data().team[0])||pets[0]
 function open(id){
  if(byPet(id)){current=id;tab=0}
  else if(data().activeBattle||game.result)tab=2
  else if(!current)current=data().team[0]||pets[0].petId
  panels.open('spirit-panel',{flow:'灵纹守护战'})
  draw(true)
 }
 function grow(){
  const s=data(),p=selected(),id=p.petId,r=s.pets[id],lv=r?.level||1
  const q=stats(id,lv),inTeam=s.team.includes(id),lit=collection.has(p.sourceId)
  const n=cycle.indexOf(p.type)
  return `<div class="sp-five">${pets.map(o=>pick('select',o.petId,img(o.petId)+`<span>${o.name}</span>`,id===o.petId,false,game.owns(o.petId)?'':'unlit')).join('')}</div>
   <div class="sp-portrait" style="--accent:${elements[p.type]}">
    <div class="sp-big">${figure(id,r,p.name)}</div>
    <div><small>${p.sourceId}　${p.source}</small>
     <h3>${p.name} ${elem(p.type)}</h3>
     <div>${p.role}</div>
     <b>${r?`Lv.${lv} · ${inTeam?'已入队':'未入队'}${lv>=4?' · 灵纹显现':''}`:'图鉴预览 · 未唤醒'}</b>
     ${r?meter(lv===10?1:r.xp,XP[lv-1]||1,'gold')+`<small>${lv===10?'已满级':`经验 ${r.xp} / ${XP[lv-1]}`}　亲密 ${r.bond}</small>`:''}
    </div>
   </div>
   <div class="sp-trio"><span>生命 <b>${q.maxHp}</b></span><span>攻击 <b>${q.attack}</b></span><span>防御 <b>${q.defense}</b></span></div>
   <p>${p.trait}</p>
   ${r?`<div class="sp-pair">${button('bond','陪伴精灵','','sp-primary')+button('layer',layer.id===id?'收起精灵':'AR 展示')}</div>
    <div class="sp-line"><small>克${cycle[(n+1)%5]} · 受${cycle[(n+4)%5]}克制</small>
     ${button('team',inTeam?'移出队伍':'加入队伍',id,'sp-link',!!s.activeBattle)}${button('outfit','换装　›','','sp-link')}</div>`:
    `<div class="sp-empty">${lit?'这张图鉴已点亮，能重新领取 1 级精灵。':`扫描 ${p.sourceId} 号「${p.source}」卡唤醒。预览不会发放精灵。`}
      ${lit?button('claim','从图鉴领取',id,'sp-primary'):button('scan','去识卡','','sp-primary')}</div>
      <p>克${cycle[(n+1)%5]} · 受${cycle[(n+4)%5]}克制</p>`}
   <div class="sp-list">${p.skills.map((k,i)=>`<div class="${!r||lv<requirements[i]?'dim':''}"><b>${k.name}</b>
    <span>${requirements[i]} 级 · ${k.cost} 灵力</span><small>${k.detail}</small></div>`).join('')}</div>
   <p>每次打开，每只最多陪伴 5 次。亲密度和装饰只改变展示。4 级时灵纹显现。</p>`
 }
 function lineup(){
  const s=data(),locked=!!s.activeBattle
  return `<div class="sp-line"><h3>出战队伍</h3><b>${s.team.length} / 3</b></div>
    <div class="sp-slots">${[0,1,2].map(i=>{
     const p=byPet(s.team[i])
     return `<div>${p?img(p.petId)+`<b>${p.name}</b>`:'<strong>＋</strong>'}<small>${i?'替补 '+i:'首发'}</small></div>`
    }).join('')}</div>
    <p>${locked?'战斗暂停中，结束后可以调整编队。':'首发率先登场。队伍全员获得胜利经验，未入队的精灵也能分享四分之一。'}</p>
    ${pets.map(p=>{
     const id=p.petId,r=s.pets[id],idx=s.team.indexOf(id)
     return `<div class="sp-row">${img(id)}<div><b>${p.name} ${elem(p.type)}</b><small>${r?`Lv.${r.level} · ${p.role}`:`待扫描 ${p.sourceId} 卡`}</small></div>
      ${idx>0?button('lead','首发',id,'sp-link',locked):''}
      ${button('team',!r?'未唤醒':idx>=0?'离队':s.team.length===3?'已满':'入队',id,'',locked||!r||(idx<0&&s.team.length>=3))}</div>`
    }).join('')}
    ${button('tab','前往战斗　›',2,'sp-primary wide')}`
 }
 function setup(){
  const s=data(),b=s.activeBattle,r=game.result
  const block=translating()
  if(b||r){
   const t=b||r
   return `<div class="sp-centered">${img(enemies[t.enemy].id)}
    <h3>${b?'战斗已暂停':r.won?'守护成功':'灵力暂退'}</h3>
    <p>${t.practice?'练习':'正式'} · 盗掘者 · ${enemies[t.enemy].name} · 第 ${b?.turn||r.round} 回合</p>
    ${block?'<p>请先退出设计转译。</p>':''}
    ${button('resume',b?'继续战斗':'查看战果','','sp-primary wide',block)}
    ${button(b?'leave':'next',b?'撤退':'选择下一场','','sp-link wide')}
    <p>${b?'关闭抽屉可暂停，刷新页面会结束本场。':'已结算，查看战果不会重复领奖。'}</p></div>`
  }
  const noTeam=!s.team.length,foe=enemies[enemy],eligible=practice||s.stats.wins>=foe.wins
  return `<div class="sp-pair">${pick('mode','rank','正式 · '+s.stats.wins+' 胜',!practice)+pick('mode','practice','练习 · '+s.stats.practiceWins+' 胜',practice)}</div>
   ${block?'<p class="sp-warning">转译进度已保留，请先退出转译再开战。</p>':''}
   ${practice?`<p>练习借用 4 级精灵，任选 1 至 3 只。开放全部对手，只计练习场次，不发经验或奖牌。</p>
    <div class="sp-five">${pets.map(p=>pick('guest',p.petId,img(p.petId)+p.name,guests.includes(p.petId))).join('')}</div>`:
    `<div class="sp-line"><div>${noTeam?'请先唤醒精灵并入队':s.team.map(id=>byPet(id).name).join(' / ')}</div>${button('tab','编队　›',1,'sp-link')}</div>
    ${s.stats.wins===0?button('tutorial','新手教学 · 迎战潜影','','wide sp-primary',block||noTeam):''}`}
   <div class="sp-line"><h3>阻止盗掘者</h3><small>虚构对手</small></div>
   <div class="sp-enemies">${enemies.map((e,i)=>pick('foe',i,img(e.id)+`<span>${e.name} ${elem(e.type)}<small>${practice||s.stats.wins>=e.wins?'生命 '+Math.round(e.base[0]*difficulties[difficulty].hp):'满 '+e.wins+' 胜开放'}</small></span>`,enemy===i,!practice&&s.stats.wins<e.wins)).join('')}</div>
   <p>${foe.hint}</p>
   <div class="sp-levels">${difficulties.map((v,i)=>pick('level',i,`${v.name}<small>${practice?'练习':v.xp+' 经验'}</small>`,difficulty===i)).join('')}</div>
   <p>${rhyme}</p>
   ${button('start',practice?'开始练习':'开始守护','','wide sp-primary',block||!eligible||(practice?!guests.length:noTeam))}
   <p>守护减伤 40%，恢复 20 灵力。其他回合结束，上场精灵恢复 10 灵力。换宠消耗一回合，灵力暂退后替补免费。</p>`
 }
 function wall(){
  const s=data()
  return `<div class="sp-line"><h3>荣誉墙　${s.medals.length} / 10</h3><small>正式 ${s.stats.wins} 胜 · ${s.stats.losses} 负</small></div>
    ${button('postcard','生成个人荣誉收藏卡','','wide sp-primary',!s.medals.length)}
    <div class="sp-medals">${medals.map(m=>{
     const lit=s.medals.includes(m.id)
     return `<article class="${lit?'earned':'locked'}">${img(m.id)}<b>${m.name}</b><small>${m.condition}</small>
      <span>${lit?(s.dates[m.id]||'已点亮')+' · 徽饰':Math.min(m.goal,m.progress(s))+' / '+m.goal}</span></article>`
    }).join('')}</div>
    <p>每枚奖牌解锁一款徽饰，可在养成页换装。纪念卡只收录已获得的奖牌。</p>
    ${button('reset','重置全部精灵游戏数据','','sp-link wide')}`
 }
 function draw(top=false){
  $('#sp-total').textContent='已唤醒 '+Object.keys(data().pets).length+' / 5'
  $('#sp-tabs').innerHTML=tabs.map((label,i)=>pick('tab',i,icon(i)+label,tab===i)).join('')
  const pos=top?0:content.scrollTop
  content.innerHTML=(game.warning?' <p class="sp-warning">'+game.warning+'</p>':'')+[grow,lineup,setup,wall][tab]()
  content.scrollTop=pos
 }
 function status(p,enemy=false){
  const tags=describe(p)
  return `<div class="sp-status ${enemy?'opponent':''}">
   <div><b>${elem(p.type)} ${p.name}${p.level?' · Lv.'+p.level:''}</b><span>护盾 ${p.shield}</span></div>
   <div>${meter(p.hp,p.maxHp,enemy?'red':'')}<small>${p.hp}/${p.maxHp}</small></div>
   ${enemy?'':`<div>${meter(p.mp,100,'blue')}<small>灵力 ${p.mp}</small></div>`}
   ${tags?`<small class="sp-tags">${tags}</small>`:''}</div>`
 }
 function fight(b=data().activeBattle,animate=false){
  const p=b.team[b.active],e=b.foe,planned=intent(b),spec=enemies[b.enemy]
  const damage=b.events.find(ev=>ev.type==='damage'&&ev.side==='我方')
  const extra=b.events.find(ev=>ev.type==='damage'&&ev.side==='对方')
  const hit=(ev,side)=>!ev||!animate?'':`<b class="sp-hit ${side}">−${ev.loss}${ev.absorbed?'　盾 −'+ev.absorbed:''}</b>`
  const rel=relation(affinity(p.type,e.type))
  const replace=!p.hp
  battle.innerHTML=`<div class="sp-fight ${animate?'acting':''}">
    <div class="sp-bar"><div><small>${b.practice?'练习':b.tutorial?'教学':'正式'} · ${difficulties[b.difficulty].name}　/　第 ${b.turn} 回合${b.phase===2?' · 二阶段':''}</small>
    <h3>盗掘者 · ${spec.name}</h3></div>${button('leave','撤退','','sp-link')}${close('暂停战斗')}</div>
    <div class="sp-intent ${planned.kind==='高伤害'?'danger':''}">
     <div>下一步意图　<b>${planned.name}</b>　<strong>${planned.kind}</strong></div>
     <small>${planned.detail}</small>
    </div>
    <div class="sp-stage">
     ${status(e,true)}<div class="foe-art">${img(spec.id,spec.name)}${hit(damage,'to-foe')}
     ${animate&&damage?.pulses===3?'<i></i><i></i><i></i>':''}</div>
     <div class="pet-art">${figure(p.id,{...(b.practice?{}:data().pets[p.id]),level:p.level},p.name)}${hit(extra,'to-pet')}</div>
     ${status(p)}
    </div>
    <div class="sp-log" aria-live="polite">${feedback(b)||hint(b)}${b.events.length&&b.tutorial?`<small>${hint(b)}</small>`:''}</div>
    <div class="sp-action">
      ${replace||swapping?`<div class="sp-choose">${replace?'灵力暂退 · 请选择替补':'选择同伴上场，消耗本回合'}</div>`:''}
      <div class="sp-team">${b.team.map((q,i)=>pick('swap',i,img(q.id)+`<span>${q.name}<small>${!q.hp?'灵力暂退':i===b.active?'上场中':q.hp+' 生命'}</small></span>`,i===b.active,!q.hp||i===b.active)).join('')}</div>
      ${replace?'':`<div class="sp-skills">${byPet(p.id).skills.map((k,i)=>{
        const why=available(b,{kind:'skill',index:i})
        return button('skill',`<strong>${k.name}</strong><span class="kind-${rel}">${rel}</span><small>${why||k.cost+' 灵力'} · ${k.detail}</small>`,i,'',!!why)
      }).join('')}</div>
      <div class="sp-pair">${button('guard','灵纹守护 <small>减伤 40% · +20 灵力</small>','','sp-primary')+button('swap-menu',swapping?'取消换宠':'换宠　⇄','','',!b.team.some((q,i)=>i!==b.active&&q.hp))}</div>`}
    </div>
   </div>`
   battle.scrollTop=0
   battle.setAttribute('aria-busy',String(busy))
 }
 function finish(){
  const r=game.result
  if(!r)return
  const title=r.won?'守护成功':'灵力暂退'
  const leader=r.gains.find(q=>q.inTeam)?.id||data().team[0]||guests[0]
  battle.innerHTML=`<div class="sp-result">
    <div class="sp-bar"><small>${r.practice?'练习':'正式'}　/　${enemies[r.enemy].name}　/　${r.round} 回合</small>${close('关闭战果')}</div>
    ${figure(leader||'huyan',data().pets[leader])}
    <h2>${title}</h2><p>正式累计 ${data().stats.wins} 胜　·　练习 ${data().stats.practiceWins} 胜</p>
    <div class="sp-log">${feedback(r)}</div>
    ${r.practice?'<p>本场为练习，不发放经验与奖牌。</p>':r.gains.sort((x,y)=>Number(y.inTeam)-Number(x.inTeam)).map(row=>
      `<div class="sp-row">${img(row.id)}<div><b>${byPet(row.id).name}　Lv.${row.from}${row.to!==row.from?' → '+row.to:''}</b>
      <small>${[...row.skills.map(k=>'新技能 · '+k),row.bloom?'灵纹显现':''].filter(Boolean).join('　')||(row.inTeam?'出战队伍':'留守分享')}</small></div>
      <b>${row.amount?'+'+row.amount+' 经验':'已满级'}</b></div>`).join('')}
    ${r.added.length?`<h4>新奖牌 · 已解锁同款徽饰</h4><div class="sp-rewards">${r.added.map(id=>`<div>${img(id)}${medals.find(m=>m.id===id).name}</div>`).join('')}</div>`:''}
    ${game.warning?`<p>${game.warning}</p>`:''}
    ${button('next','下一场战斗','','sp-primary wide')}
    <div class="sp-pair">${button('home','返回养成')+button('backar','返回 AR 探索')}</div>
   </div>`
  battle.setAttribute('aria-busy','false');battle.scrollTop=0
 }
 function showBattle(){
  swapping=false
  if(game.result)finish()
  else fight()
  panels.open('combat-panel',{flow:'灵纹守护战'})
 }
 function move(action){
  if(busy||!data().activeBattle||available(data().activeBattle,action))return
  swapping=false
  const b=game.act(action)
  busy=true;fight(b,true)
  timer=setTimeout(()=>{
   busy=false
   if(!panels.isOpen('combat-panel'))return
   if(game.result)finish()
   else{battle.setAttribute('aria-busy','false');$('.sp-fight')?.classList.remove('acting')}
  },reduced.matches?90:850)
 }
 function popup(title,body){
  dialog.innerHTML=`<div class="sp-bar"><h3>${title}</h3>${close('关闭对话框')}</div>${body}`
  panels.open('spirit-dialog',{flow:title});dialog.scrollTop=0
 }
 function outfit(){
  const id=selected().petId
  const opts=looks.map(l=>button('wear',`<span>${l.name}</span><small>${data().pets[id].appearance===l.id?'使用中':canWear(data(),id,l.id)?'可佩戴':l.hint}</small>`,l.id,'',!canWear(data(),id,l.id))).join('')
  popup('佩戴装饰','<div class="sp-outfits">'+opts+'</div>')
 }
 async function postcard(){
  const s=data(),ids=s.medals.slice(),id=selected().petId
  const petsOnCard=game.owns(id)?id:Object.keys(s.pets)[0]
  if(!ids.length||!petsOnCard)return
  const cv=document.createElement('canvas');cv.width=960;cv.height=1380
  const c=cv.getContext('2d')
  const source=async key=>{const i=new Image();i.src='assets/spirits/'+key+'.svg';await i.decode();return i}
  const ir=await Promise.all([petsOnCard,...ids].map(source))
  const bg=c.createLinearGradient(0,0,640,1380)
  bg.addColorStop(0,'#22594f');bg.addColorStop(1,'#081d20');c.fillStyle=bg;c.fillRect(0,0,960,1380)
  c.strokeStyle='#e4bd76';c.lineWidth=3;c.strokeRect(30,30,900,1320);c.strokeRect(39,39,882,1302)
  const label=(t,y,n,x=480)=>{c.fillStyle='#ffe6b7';c.font='bold '+n+'px SimSun, serif';c.textAlign='center';c.fillText(t,x,y)}
  label('赣 博 寻 珍   ·   A R  数 字 特 展',115,29)
  label('灵纹守护战',232,82)
  c.drawImage(ir[0],273,249,414,414)
  label(byPet(petsOnCard).name+'   /   '+s.stats.wins+' 胜   /   '+ids.length+' 枚奖牌',727,38)
  const cols=Math.min(5,ids.length)
  ids.forEach((k,i)=>{
   const x=480+(i%cols-(Math.min(cols,ids.length-Math.floor(i/cols)*cols)-1)/2)*165,y=(ids.length>5?777:877)+Math.floor(i/5)*208
   c.drawImage(ir[i+1],x-73,y,146,146)
   const t=medals.find(m=>m.id===k).name
   label(t,y+178,t.length>6?18:24,x)
  })
  label('个人荣誉收藏卡　·　'+localDay(),1284,29)
  popup('荣誉收藏卡',`<img class="sp-card-preview" alt="荣誉收藏卡"><a class="sp-primary wide" download="灵纹守护战-个人收藏卡.png">保存收藏卡</a>`)
  const url=cv.toDataURL('image/png')
  dialog.querySelector('img').src=url;dialog.querySelector('a').href=url
 }
 function toAR(){panels.closeAll()}
 function swapTab(i){tab=i;draw(true)}
 function handle(act,value){
  const id=selected().petId,n=Number(value)
  switch(act){
   case 'tab':return swapTab(n)
   case 'select':current=value;return draw(true)
   case 'team':case 'lead':
    if(!game.editTeam(value,act==='lead'))toast('队伍最多 3 只，请先移出一位同伴')
    return draw()
   case 'claim':
    if(collection.has(selected().sourceId)&&game.unlock(selected().sourceId)){
     collection.render();toast('灵纹精灵已苏醒 · '+selected().name)
    }
    return draw()
   case 'bond':{
    const changed=game.bond(id)
    draw()
    if(!reduced.matches)content.querySelector('.sp-figure')?.animate([{transform:'translateY(0)'},{transform:'translateY(-14px) rotate(-9deg)'},{transform:'rotate(6deg)'},{transform:'rotate(0deg)'}],{duration:530})
    return toast(changed?(data().pets[id].bond===5?'解锁伴月结 · 可在换装中佩戴':'亲密 +1　·　'+game.taps(id)+'/5'):'已达到本次陪伴上限')
   }
   case 'layer':
    if(layer.id===id)layer.clear()
    else if(!game.owns(id)||!layer.show(id))return toast('先识别一张小卡，保持卡片在画面中')
    return toAR()
   case 'scan':return toAR()
   case 'backar':game.clearResult();return toAR()
   case 'outfit':return outfit()
   case 'wear':if(game.wear(id,value)){panels.closeTop();draw()}return
   case 'mode':practice=value==='practice';enemy=0;return draw(true)
   case 'guest':
    if(guests.includes(value))guests=guests.filter(k=>k!==value)
    else if(guests.length<3)guests.push(value)
    else return toast('练习最多 3 只。点选中的精灵可移出')
    return draw()
   case 'foe':enemy=n;return draw()
   case 'level':difficulty=n;return draw()
   case 'tutorial':case 'start':
    if(translating())return
    if(game.begin(act==='tutorial'?{tutorial:true}:{enemy,difficulty,practice,guests}))showBattle()
    return
   case 'resume':if(!translating())showBattle();return
   case 'swap-menu':swapping=!swapping;return fight()
   case 'swap':case 'skill':return move({kind:act,index:n})
   case 'guard':return move({kind:'defend'})
   case 'leave':return popup('结束本场？','<p>撤退不结算胜负和经验。若只想暂停，关闭战斗面板即可。</p>'+button('retreat','确认撤退','','sp-primary wide'))
   case 'retreat':game.retreat();panels.closeTop()
    if(panels.isOpen('combat-panel'))return
    return draw(true)
   case 'home':case 'next':
    game.clearResult();swapTab(act==='home'?0:2)
    if(panels.isOpen('combat-panel'))panels.closeTop()
    return
   case 'postcard':return postcard().catch(()=>toast('收藏卡生成失败，请重试'))
   case 'reset':return popup('重置全部精灵游戏数据？','<p>精灵等级、编队、对局、外观和奖牌会被清除。原图鉴和五器雅集进度保留，之后可从图鉴重新领取精灵。</p>'+button('erase','确认重置全部精灵游戏数据','','sp-primary wide'))
   case 'erase':game.reset(collection.has);layer.clear();collection.render();panels.closeTop();current=null;return swapTab(0)
  }
 }
 document.addEventListener('click',ev=>{
  const opener=ev.target.closest('[data-sp-open]')
  if(opener){open(opener.dataset.spOpen);return}
  const target=ev.target.closest('.sp [data-s]')
  if(!target||target.disabled||target.closest('.immersive-panel').id!==panels.top)return
  if(busy&&target.closest('#combat-panel'))return
  handle(target.dataset.s,target.dataset.v)
 })
 function closed(id){
  if(id==='spirit-dialog'&&!data().activeBattle&&!game.result&&panels.top==='combat-panel')panels.closeTop()
  if(id==='combat-panel'){
   clearTimeout(timer);busy=false;battle.setAttribute('aria-busy','false')
   if(panels.isOpen('spirit-panel'))draw(true)
  }
  if(id==='spirit-panel')tab=0
 }
 if(game.retreated)toast('上一场未完成的战斗已结束')
 else if(game.warning)toast(game.warning)
 return {closed,refresh(){if(panels.isOpen('spirit-panel'))draw()}}
}
