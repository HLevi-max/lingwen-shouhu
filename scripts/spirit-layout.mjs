// Independent sessions. Change only the availability of storage, never grant a pet or win.
export async function layouts({open,done,wait,call,key,click,act,shot,card,top,back,turn,idle,audit,assert}){
 for(const w of [375,1440]){
  const small=w===375
  const p=await open(w,small?812:1000,small,small?
    ()=>localStorage.setItem('tiger-bird-spirits-v1','{corrupt'):
    ()=>{const put=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='tiger-bird-spirits-v1')throw new DOMException('storage full','QuotaExceededError');put.call(this,k,v)}}
  )
  await click('.sp-invite');await audit()
  if(small)assert.match(await p.locator('#sp-content').innerText(),/存档暂不可用/)
  await act('tab',2);await act('mode','practice');await act('foe',2);await audit()
  await act('start');await top('combat-panel')
  assert.ok(await p.locator('[data-s="skill"][data-v="3"]').isDisabled())
  await audit();await wait(()=>document.querySelector('#immersive-toast').hidden);await shot(small?'08-small':'11-desktop')
  if(small)await turn('guard')
  else{
   await act('guard')
   assert.equal(await p.locator('#sp-battle').getAttribute('aria-busy'),'true')
   await back();await top('spirit-panel')
   await act('resume');await top('combat-panel');await idle()
   assert.match(await p.locator('#sp-battle .sp-bar').innerText(),/第 2 回合/)
   assert.match(await p.locator('.sp-stage').innerText(),/灵力 70/)
  }
  await turn('skill',3)
  await turn('swap',1)
  await turn('skill',0)
  assert.match(await p.locator('.sp-intent').innerText(),/意图遮蔽/)
  await turn('skill',2)
  assert.match(await p.locator('.sp-log').innerText(),/揭示 眩光/)
  await act('leave');await act('retreat');await top('spirit-panel')
  await back()
  // Exercise the full desktop UI before fitting a portrait-format mock camera.
  const portrait=!small&&!process.argv.includes('--desktop-camera')
  if(portrait)await p.setViewportSize({width:390,height:844})
  await card('04',true)
  await click('#sp-open');await act('tab',0);await act('select','xianfeng')
  assert.match(await p.locator('#sp-content').innerText(),/存档暂不可用/)
  assert.match(await p.locator('#sp-content').innerText(),/已入队/)
  await act('tab',2);await act('mode','rank')
  await act('tutorial');await top('combat-panel')
  await turn('skill',1)
  for(let k=0;k<5&&!await p.locator('.sp-result').count();k++)await turn('skill',0)
  await p.locator('.sp-result').waitFor()
  assert.match(await p.locator('.sp-result').innerText(),/正式累计 1 胜/)
  await audit()
  await p.context().close()
  done(w+'px · controls ≥44, masked intent + reveal, storage fallback and actual '+(portrait?390:w)+'px win')
 }
}
