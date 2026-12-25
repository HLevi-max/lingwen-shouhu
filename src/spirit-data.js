// sourceId is the printed product ID, not the inspirational artifact's ID.
export const XP=[50,70,90,110,130,150,170,190,210]
export const cycle=['风','烟','光','雪','山']
export const rhyme='风散烟，烟遮光，光融雪，雪覆山，山挡风。'
export const elements={烟:'#ffc17e',光:'#ffde82',风:'#7eefd2',山:'#aad485',雪:'#aedefe'}
export const requirements=[1,1,2,4]
const fx=(type,value,scale=0)=>({type,value,scale})
const hit=n=>fx('damage',n), shield=(n,s)=>fx('shield',n,s), heal=(n,s)=>fx('heal',n,s)
const weak=(value,until='attack')=>({type:'weaken',value,until,count:1})
const skill=(name,cost,detail,...effects)=>({name,cost,detail,effects})
export const pets=[
 {petId:'huyan',sourceId:'02',source:'虎钮香炉',name:'琥烟',type:'烟',role:'护盾 · 削弱',base:[118,24,14],
  trait:'安静警觉，喜欢把灵力化作柔软的烟雾护盾。',skills:[
   skill('虎息轻击',0,'威力 22',hit(22)),
   skill('暖烟护体',20,'护盾 26 + 防御的 50%',shield(26,.5)),
   skill('烟雾轻漫',25,'威力 18，下次行动减伤 20%',hit(18),weak(.20,'action')),
   skill('虎钮镇纹',60,'威力 38，护盾 +20',hit(38),shield(20))]},
 {petId:'yanguang',sourceId:'03',source:'楼阁夜灯',name:'檐光',type:'光',role:'治疗 · 驱散',base:[108,21,13],
  trait:'温和明亮，擅长在迷雾中照亮前进方向。',skills:[
   skill('灯火轻点',0,'威力 20',hit(20)),
   skill('灯火暖心',25,'治疗 30 + 攻击的 35%',heal(30,.35)),
   skill('月窗照明',20,'破盾 12，揭示意图，威力 15',fx('shieldBreak',12),fx('reveal'),hit(15)),
   skill('重檐高照',60,'威力 32，治疗 35 + 攻击的 25%',hit(32),heal(35,.25))]},
 {petId:'xianfeng',sourceId:'04',source:'桌上风铃',name:'衔风',type:'风',role:'连击 · 净化',base:[100,27,11],
  trait:'轻盈活泼，喜欢随着清亮的节奏摆动。',skills:[
   skill('清铃轻击',0,'威力 20',hit(20)),
   {...skill('三铃交错',25,'三响合一，总威力 30',hit(30)),pulses:3},
   skill('清音回响',20,'净化，治疗 12 + 攻击的 20%',fx('cleanse'),heal(12,.2)),
   skill('月风回响',60,'威力 42，护盾 +18',hit(42),shield(18))]},
 {petId:'shanqing',sourceId:'05',source:'山水折扇',name:'扇青',type:'山',role:'防御 · 均衡',base:[116,23,15],
  trait:'沉稳坚定，展开时像一片可以依靠的山。',skills:[
   skill('扇风挥击',0,'威力 21',hit(21)),
   skill('青山屏障',20,'护盾 30 + 防御的 50%',shield(30,.5)),
   skill('扇展山河',25,'威力 30',hit(30)),
   skill('一展江山',60,'威力 40，下次受击减伤 40%',hit(40),fx('guard',.4))]},
 {petId:'cixue',sourceId:'06',source:'楼阁飘雪球',name:'瓷雪',type:'雪',role:'削弱 · 控制',base:[106,24,12],
  trait:'安静灵巧，能把纷乱的灵力凝结成轻盈的雪。',skills:[
   skill('初雪飞屑',0,'威力 20',hit(20)),
   skill('初雪凝晶',25,'威力 22，敌下次攻击 −20%',hit(22),weak(.20)),
   skill('雪幕轻掩',20,'护盾 +18，敌下次攻击 −15%',shield(18),weak(.15)),
   skill('瓷楼冬夜',60,'威力 36，敌下次攻击 −25%',hit(36),weak(.25))]}
]
export const byPet=id=>pets.find(p=>p.petId===id)
export const bySource=id=>pets.find(p=>p.sourceId===id)
export const difficulties=[
 {name:'见习',hp:.9,damage:.85,xp:45},
 {name:'标准',hp:1,damage:1,xp:65},
 {name:'挑战',hp:1.15,damage:1.12,xp:90}
]
const move=(name,kind,detail,...effects)=>({name,kind,detail,effects})
const high=(name,n)=>move(name,'高伤害','威力 '+n,hit(n))
const strike=(name,n)=>move(name,'攻击','威力 '+n,hit(n))
const cover=(name,n)=>move(name,'防御','护盾 +'+n,shield(n))
export const enemies=[
 {id:'shade',name:'潜影',type:'烟',wins:0,base:[90,20,8],hint:'读懂意图，试试护盾和攻击。',moves:[
  strike('影袭',20),move('轻雾干扰','干扰','威力 10，下次攻击 −15%',hit(10),weak(.15)),cover('退后重整',16)]},
 {id:'force',name:'强取',type:'山',wins:0,base:[118,24,11],hint:'重击前用守护或护盾，化解高伤害。',moves:[
  high('重击',28),strike('强攻',20),cover('固守',22)]},
 {id:'dazzle',name:'混淆',type:'光',wins:1,base:[108,23,10],hint:'用月窗照明驱散遮蔽，或提前守护。',moves:[
  strike('眩光',22),move('迷纹','干扰','下次攻击 −20%',weak(.20)),cover('护幕',20),
  move('光影遮蔽','干扰','隐藏下次行动细节',fx('hide'))],hiddenMove:high('眩光',25)},
 {id:'chief',name:'灵纹头目',type:'雪',wins:3,base:[165,26,13],hint:'生命不高于一半时，下一轮进入第二阶段。',moves:[
  strike('雪幕',24),move('寒纹','干扰','威力 12，下次攻击 −20%',hit(12),weak(.2)),cover('凝聚',22)],
  second:[high('寒潮强袭',32),move('灵力压迫','干扰','威力 14，下次攻击 −25%',hit(14),weak(.25)),cover('循环护盾',24)]}
]
export const medals=[
 ...['初次守护','灵纹巡守','雅集护卫','文物守望者','千年守望勋章'].map((name,i)=>{
   const count=[1,3,5,8,12][i]
   return {id:'win'+count,name,condition:'正式胜利 '+count+' 场',goal:count,progress:s=>s.stats.wins}
 }),
 {id:'trio',name:'博古通今',condition:'3 只不同精灵分别上场获胜',goal:3,progress:s=>s.stats.winners.length},
 {id:'tactic',name:'以巧取胜',condition:'用护盾或守护化解至少 30% 高伤害，共 2 次',goal:2,progress:s=>s.stats.tacticalDefenses},
 {id:'counter',name:'灵纹调和',condition:'正式战斗中打出 5 次克制伤害',goal:5,progress:s=>s.stats.typeAdvantageHits},
 {id:'five',name:'五器同辉',condition:'唤醒五只灵纹精灵',goal:5,progress:s=>pets.filter(p=>s.pets[p.petId]?.unlocked).length},
 {id:'return',name:'重新开始也是成长',condition:'正式失败后的下一场正式战斗获胜',goal:1,progress:s=>Number(s.stats.comeback)}
]
export const looks=[
 {id:'default',name:'本色',hint:'初始外观'},
 {id:'bond',name:'伴月结',hint:'亲密度达到 5'},
 {id:'bloom',name:'灵纹光环',hint:'升到 4 级'},
 ...medals.map(m=>({id:m.id,name:m.name+'徽饰',hint:'获得「'+m.name+'」'}))
]
