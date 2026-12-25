// Hand-authored lacquer, cloisonné and paper-cut shapes. Each file is standalone.
import {writeFileSync} from 'node:fs'
import {pets,enemies,medals} from '../src/spirit-data.js'
const g='#ffe39e',ink='#332635',ivory='#fff4d6'
const grad=id=>'url(#'+id+')'
const a=grad('a'),b=grad('b'),gold=grad('gold'),shine=grad('light')
const attr=(fill,stroke=ink,width=3)=>`fill="${fill}" stroke="${stroke}" stroke-width="${width}"`
const P=(d,...style)=>`<path d="${d}" ${attr(...style)}/>`
const L=(d,c=g,w=3)=>P(d,'none',c,w)
const O=(x,y,r,s,...style)=>`<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${s}" ${attr(...style)}/>`
const C=(x,y,r,...style)=>O(x,y,r,r,...style)
const group=(t,s)=>`<g transform="${t}">${s}</g>`
const pair=s=>s+group('translate(240 0) scale(-1 1)',s)
const many=(n,fn)=>Array.from({length:n},(_,i)=>fn(i)).join('')
const star=(x,y,z=1,c=g)=>group(`translate(${x} ${y}) scale(${z})`,P('M0 -12Q1 -1 10 0Q1 2 0 13Q-1 2 -10 0Q-1 -1 0 -12',c,'none'))
const jewel=(x,y,r=8,c=b)=>P(`M${x} ${y-r}l${r*.76} ${r} -${r*.76} ${r} -${r*.76} -${r}Z`,c,g,2)
const gem=(x,y)=>C(x,y,10,gold,ink,2)+C(x,y,6,b,g,1.6)+star(x-1,y-2,.34,ivory)
function write(id,title,colors,body){
 const gradients=[['a',...colors.slice(0,2)],['b',...colors.slice(2,4)],['gold','#fff7c1','#cf8032'],['light','#fff8dc','#f2cb8e']]
 const defs=gradients.map(([id,top,base])=>`<linearGradient id="${id}" x1="0" y1="0" x2=".27" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${base}"/></linearGradient>`).join('')
 writeFileSync(new URL('../assets/spirits/'+id+'.svg',import.meta.url),`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="480" height="480" stroke-linejoin="round" stroke-linecap="round" role="img"><title>${title}</title><defs>${defs}</defs>
${body.replaceAll('</g>','</g>\n')}</svg>`)
}
const sparkle=star(34,73,.74)+star(213,111,.6,ivory)+star(194,37,.83)+star(50,173,.55,ivory)
const eyes=(y=120,dx=28)=>pair(group(`translate(${120-dx} ${y})`,
 O(0,0,9,12,ink,ink,2)+O(0,5,6,4,b,'none')+C(-3,-4,3.6,'white','none')+C(3,-1,1.5,g,'none')+
 O(-10,13,8,3.4,'#ed9480','none')))
const foot=pair(O(93,196,17,12,shine)+L('M91 205l-1-5m8 4 -1 -5','#ad7457',2))
const scarf=P('M75 141Q124 162 165 141L154 167Q118 182 86 167Z',b,g,3)+L('M86 155Q125 177 154 155',g,2)+gem(120,168)
const swirl=(x,y,s)=>group(`translate(${x} ${y}) scale(${s})`,P('M0 0C-60 -12 -37 -50 -13 -41S-6 -15 -16 -24C4 -15 11 -58 -22 -69C28 -65 48 -14 0 0Z',b,g,2.7)+L('M0 -7Q20 -24 8 -43',ivory,2))
const tiger=pair(swirl(44,158,.82))+swirl(152,74,.81)+swirl(119,75,.63)+
 P('M84 188C22 188 11 132 38 122S59 155 44 145Q52 171 86 153',a)+L('M36 155l-13 -6M51 170l-10 9',ink,6)+
 foot+O(120,165,47,34,a)+O(120,177,29,20,shine)+pair(O(82,174,14,19,shine))+
 pair(C(69,81,25,a)+C(69,81,16,ink,g,2))+
 P('M52 115Q53 58 119 56Q188 56 187 116L194 131L184 133L188 143Q120 181 52 143L56 133L46 131Z',a)+
 pair(P('M52 110Q68 113 79 126L56 120M55 96L78 109L59 88',ink,ink,1)+P('M57 129Q81 135 92 118Q122 127 120 151Q73 161 57 129',shine,'none'))+
 P('M110 67L120 97L130 67M96 74L107 96L86 78M144 74L133 96L154 78',ink,ink,1)+
 L('M79 104l16 2m66 -2 -16 2',ink,4)+eyes(121,27)+P('M113 131Q120 128 127 131L120 137Z',ink)+L('M120 137q-5 9 -11 3m11 -3q5 9 11 3',ink,2.8)+
 scarf+P('M79 66Q120 34 161 66Q123 78 79 66Z',b,g,2)+L('M79 67Q120 72 161 67',gold,5)+C(120,50,9,gold)+gem(120,65)
const lamp=pair(L('M64 127Q22 131 31 163Q38 183 52 169Q65 153 43 154',gold,6)+star(39,185,.7))+
 P('M120 223Q80 192 88 146H152Q160 192 120 223',a,g)+star(120,197,1.15,ivory)+
 pair(P('M109 155Q63 131 40 191Q65 188 64 204Q95 191 109 155',b,g)+L('M90 163L61 187',gold))+
 O(120,151,47,35,b)+P('M78 143L162 143L152 175Q120 184 88 175Z',a,g)+L('M95 149L100 175M145 149L140 175M120 151V177')+
 pair(P('M64 95Q35 98 43 137L65 127',a,g))+
 O(120,114,60,47,a)+O(120,119,48,39,shine,g,3)+eyes(121,22)+P('M111 132L120 127L129 132L120 139Z',gold)+
 P('M120 20Q141 54 174 45Q165 65 148 67L90 67Q68 57 66 45Q100 52 120 20',b,g)+
 P('M119 43Q163 92 203 70Q187 104 120 97Q53 104 37 70Q77 92 119 43Z',b,g)+
 L('M51 83Q120 99 189 83M98 83L114 62M142 83L126 62',g,2)+
 pair(L('M56 91V118',gold,2)+C(56,121,6,gold)+L('M54 132L52 143M58 132L60 143','#f47346',3))+
 C(120,26,8,gold)+C(120,81,15,gold)+P('M120 67V95M106 81H134','none',ink,2)+gem(120,166)
const bell=(x,y,s)=>group(`translate(${x} ${y}) scale(${s})`,
 C(0,12,5,gold)+P('M-14 8Q-8 3 -9 -7Q-8 -19 0 -19Q8 -19 9 -7Q8 3 14 8Z',gold)+L('M-11 3H11',ink,2)+jewel(0,-7,5))
const wind=P('M165 18C44 21 7 130 83 179C10 96 115 53 165 18Z',gold,g)+
 P('M135 153Q169 182 224 133C212 185 174 188 160 181Q194 193 217 168Q183 217 135 182',b,g)+
 pair(P('M93 129L20 84L31 121L24 126L42 139L40 147Q68 173 93 158Z',a,g)+L('M32 108L66 137L42 129M54 146L77 151',ivory,2))+
 O(120,148,37,34,a)+P('M116 160Q102 149 87 186Q121 177 153 186Q142 151 116 160Z',shine)+
 P('M62 108Q65 77 101 76Q113 47 150 41L134 65L162 58L146 80Q183 89 175 122Q168 155 117 155Q60 154 62 108Z',a)+
 P('M73 109Q90 89 120 116Q152 87 167 109Q166 147 120 152Q74 147 73 109',shine,'none')+
 eyes(120,23)+P('M109 128L120 122L131 128L120 141Z',gold)+jewel(120,95,11)+
 L('M81 150Q120 172 159 150M89 156V185M151 156V185M120 157V198',gold,3)+bell(89,191,.83)+bell(151,191,.83)+bell(120,205,1.1)
const fan=P('M120 174L12 95Q34 23 120 23Q206 23 228 95Z',shine,g)+
 many(12,i=>group(`rotate(${-54+i*9.82} 120 174)`,P('M120 174L106 40L119 22L134 40Z',i%2?a:b,g,1.8)+L('M120 37V144',g,1.6)))+
 L('M19 86Q45 89 57 70L71 77L98 50L127 72L145 62L160 75L175 69L219 88',ivory,4)+
 pair(P('M90 149Q69 164 44 151L65 190L83 182',b,g))+
 foot+O(120,167,45,34,b)+pair(O(88,176,13,21,a))+
 pair(P('M74 112Q32 67 75 76L99 97',a,g)+L('M76 102Q21 72 58 50M59 90L38 69',gold,5))+
 P('M69 133Q63 107 97 92L120 65L143 92Q177 107 171 133Q164 164 120 164Q76 164 69 133Z',a)+
 P('M81 128L102 110L119 126L138 110L160 128Q145 166 120 160Q95 166 81 128Z',shine,'none')+
 eyes(129,22)+L('M114 145Q120 151 126 145',ink)+P('M115 136H125L120 141Z',ink)+jewel(120,98,10)+gem(120,173)
const flake=(x,y,z)=>group(`translate(${x} ${y}) scale(${z})`,many(6,i=>group(`rotate(${i*60})`,L('M0 0V-15M-4 -11L0 -7L4 -11',ivory,2))))
const snow=O(120,120,97,98,'#b6e7ff25','#b3eeff',3)+L('M43 105Q49 67 84 51',ivory,4)+
 P('M72 187Q6 194 51 141Q73 116 58 87C118 114 61 176 99 143M164 179Q223 157 184 129Q214 131 205 96Q229 174 177 189Z',b,g)+
 foot+O(120,167,45,32,a)+pair(P('M98 157Q74 144 64 183L81 177L86 188L100 171',shine,g))+
 pair(P('M72 120Q40 66 81 44Q84 73 104 85Z',a,g)+P('M69 76L78 64L86 88',b,'none'))+
 P('M69 114Q72 78 120 78Q166 78 171 114L186 131L171 135L177 145L120 170L63 145L69 135L54 131Z',a)+
 P('M69 121L95 120L120 132L145 120L171 121L157 146L120 164L83 146Z',ivory,'none')+
 eyes(121,25)+L('M111 142Q117 148 120 140Q123 148 129 142',ink,2.5)+P('M115 134L125 134L120 139Z',ink)+
 P('M100 76V40H140V76M85 83Q122 49 155 83Z',b,g)+P('M120 12Q129 37 157 32Q146 51 120 46Q96 50 83 32Q110 37 120 12Z',a,g)+
 L('M114 63V52H126V63',gold,4)+flake(119,100,.86)+flake(175,47,.85)+flake(50,158,.7)+flake(121,179,1.25)+
 P('M57 197Q119 209 183 197L188 215Q120 230 52 215Z',b,g)+gem(120,211)
const palettes=[['#ffe3a1','#e37337','#a5f0e4','#2c827c'],['#ffef8f','#f89032','#ed6954','#7b283e'],['#b1ffe7','#32a5a2','#79dcd7','#356597'],['#dbef92','#5eac77','#72c8a3','#265743'],['#ffffff','#a2c9ff','#7398ea','#454481']]
pets.forEach((p,i)=>write(p.petId,p.name,palettes[i],sparkle+[tiger,lamp,wind,fan,snow][i]))
const hoods=[
 P('M52 132Q45 77 142 21L135 42Q179 53 190 127L165 146L75 146Z',a,g),
 P('M41 121L48 66L86 53L120 27L154 53L192 66L199 121L155 143H85Z',a,g)+pair(P('M80 87L38 47L50 98',b,g)),
 P('M56 126Q50 36 120 47Q190 36 184 126Z',a,g)+pair(P('M120 66Q68 23 43 80Q38 19 82 26Q119 35 120 66',b,g)),
 P('M49 110L27 31L85 61L120 9L155 61L213 31L191 110L120 162Z',a,g)+pair(P('M103 80L52 52L77 108Z',b,g))]
enemies.forEach((e,i)=>{
 const c=[['#655677','#221935','#e68496','#9c3667'],['#815254','#302233','#ffb760','#d25035'],['#995aab','#3a2558','#ffc586','#bb5166'],['#4761a0','#191734','#a9edff','#7962f3']][i]
 const cape=pair(P('M113 128Q87 211 19 176L57 190L34 207L85 194Q94 206 69 221Q110 215 128 185',a,ink))
 const face=P('M59 108L120 76L181 108Q165 149 120 161Q73 149 59 108','#1c1529','#b48372',3)+
 pair(P('M79 108L108 117Q103 132 88 121Z',c[2],'none')+L('M78 132L93 140',c[2],3))
 const collar=pair(P('M120 155L65 127L40 149L80 164L104 183L120 169Z',b,g,2)+P('M70 148L26 136L17 159L53 177L64 167L41 158L73 161Z',a,c[2],2))
 const crest=[star(120,75),jewel(120,66,15),C(120,73,14,gold)+C(126,70,12,a,'none'),flake(120,63,1.4)][i]
 write(e.id,'盗掘者·'+e.name,c,pair(swirl(42,142,.76))+cape+hoods[i]+face+collar+gem(120,157)+crest+pair(star(26,93,.6,c[2])))
})
const radial=(n,r,s=r,start=-90)=>'M'+many(n*2,i=>{
 const t=(start+i*180/n)*Math.PI/180,l=i%2?r:s
 return [(120+Math.cos(t)*l).toFixed(2),(115+Math.sin(t)*l).toFixed(2)].join(',')+' '
})+'Z'
const marks=[
 'M120 65L161 84V119Q160 147 120 166Q80 147 79 119V84ZM99 111L115 127L145 93',
 'M80 141H160M89 141V107H151V141M78 100Q116 94 120 73Q124 94 162 100M113 141V119H127V141',
 'M120 155L68 103Q120 49 172 103ZM120 155L92 92M120 155V79M120 155L148 92',
 'M71 116Q120 59 169 116Q120 175 71 116M120 95A21 21 0 1 0 121 95M120 76V66M120 156V166',
 'M120 66L129 103L167 115L129 125L120 165L111 125L73 115L111 103ZM86 79L96 89M154 79L144 89M86 151L96 141M154 151L144 141',
 'M120 149L80 138V87L120 100L160 87V138ZM120 100V149M91 104L107 109M149 104L133 109',
 'M120 75L75 145H165ZM120 103V130M105 118H135M120 64V55',
 'M110 147Q70 157 82 108Q99 71 155 104Q184 141 142 144Q99 142 122 83L137 73',
 'M120 151Q68 107 120 71Q172 107 120 151ZM120 151Q69 160 70 103L91 112M120 151Q171 160 170 103L149 112',
 'M144 94L163 90L159 65M161 90A41 41 0 1 0 158 138M120 94V137M120 114Q82 109 94 97Q119 95 120 114Q122 95 146 99Q144 116 120 114']
medals.forEach(({id,name},i)=>{
 const outer=i<5?radial([32,12,8,16,10][i],90,96+i*3):[radial(6,104),radial(4,85,108),radial(8,76,110),radial(5,78,109),'M120 13Q244 63 205 128L120 217L35 128Q-4 63 120 13Z'][i-5]
 const ribbons=pair(P('M61 142L42 223L76 205L99 229L109 168Z',b,g,4)+L('M57 202L71 155',gold,5))
 const med=P(outer,gold,ink,4)+group('translate(12 11.5) scale(.9)',P(outer,b,ivory,2))+C(120,115,68,a,g,4)+
 many(16,j=>group(`rotate(${j*22.5} 120 115)`,C(120,53,1.6,g,'none')))+L(marks[i],ink,12)+L(marks[i],gold,7)+gem(120,32)+star(53,67,.87,ivory)
 write(id,name,palettes[i%5].slice(2).reverse().concat(['#304e56','#162634']),ribbons+med)
})
