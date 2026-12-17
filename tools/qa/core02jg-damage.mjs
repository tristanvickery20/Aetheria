import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {MONSTERS,drakTerrain} from '../../packages/shared/dist/index.js';
const requireServer=createRequire(new URL('../../packages/server/package.json',import.meta.url));
export async function seedDamage(a){
 assert.equal(process.env.QA_DISPOSABLE,'1');
 assert.equal(process.env.DATABASE_URL,'postgresql://drak_ci:drak_ci_ephemeral@127.0.0.1:5432/drak_ci?schema=public');
 const {PrismaClient}=requireServer('@prisma/client'),db=new PrismaClient();
 try{
  const row=await db.character.findUniqueOrThrow({where:{id:a.character.id}});
  const d=(MONSTERS.wolf.aggroRange??8)+5;
  const sites=[{x:0,z:d},{x:d,z:0},{x:0,z:-d},{x:-d,z:0}];
  const site=sites.find(p=>!drakTerrain.isWater(p.x,p.z)&&![-1,0,1].some(i=>[-1,0,1].some(j=>{const {cx,cz}=drakTerrain.worldToChunk(p.x,p.z);return drakTerrain.chunkObstacles(cx+i,cz+j).some(o=>Math.hypot(p.x-o.x,p.z-o.z)<o.r+.8);})));
  assert.ok(site,'clear start outside wolf aggro');
  await db.character.update({where:{id:row.id},data:{posX:site.x,posZ:site.z,hp:row.maxHp}});
 }finally{await db.$disconnect();}
}
export async function exerciseDamage(page,a,name,check){
 const toast=page.locator('.drak-onboarding-toast');if(await toast.isVisible()){await toast.locator('.drak-onboarding-skip').tap();await toast.waitFor({state:'hidden'});}
 const mode=page.getByRole('button',{name:'Change mode',exact:true});
 await page.evaluate(()=>{const r=window.qaStore.getState().room;window.qaDamage={hits:[],deaths:[],samples:[]};r.onMessage('damage',v=>{if(v.targetId===r.sessionId&&v.amount>0)window.qaDamage.hits.push(v);});r.onMessage('death',v=>window.qaDamage.deaths.push(v));window.qaDamageTimer=setInterval(()=>{const p=r.state.players.get(r.sessionId),m=document.querySelector('.drak-mobile-mode-launcher');if(p)window.qaDamage.samples.push({hp:p.hp,max:p.maxHp,dead:p.dead,combat:p.drakInCombat,mode:m?.getAttribute('data-mode'),x:p.pos.x,z:p.pos.z});},40);});
 await mode.tap();const dialog=page.getByRole('dialog',{name:'Choose gameplay mode'});await dialog.getByRole('button',{name:'Construction',exact:true}).tap();await dialog.getByRole('button',{name:'Confirm mode'}).tap();await dialog.waitFor({state:'hidden'});
 check(await mode.getAttribute('data-mode')==='construction',name+' confirmed manual construction before engagement');
 await page.evaluate(async()=>{const r=window.qaStore.getState().room;let seq=1000000;const end=Date.now()+18000;try{while(Date.now()<end){const p=r.state.players.get(r.sessionId),m=[...r.state.monsters.values()].find(m=>m.kind==='wolf'&&!m.dead);if(!p||p.dead||!m||window.qaDamage.hits.length)break;const dx=m.pos.x-p.pos.x,dz=m.pos.z-p.pos.z,d=Math.hypot(dx,dz)||1;if(d<1.3)break;r.send('input',{mx:dx/d,mz:dz/d,rotY:Math.atan2(dx,dz),seq:++seq});await new Promise(r=>setTimeout(r,70));}}finally{r.send('input',{mx:0,mz:0,rotY:0,seq:++seq});}});
 await page.waitForFunction(()=>window.qaDamage.hits.length>0&&window.qaDamage.samples.some(s=>s.combat&&s.mode==='construction'),null,{timeout:90000});
 check(true,name+' real positive monster damage and authoritative engagement retain confirmed construction');
 await page.waitForFunction(()=>window.qaDamage.deaths.length>0&&window.qaDamage.samples.some(s=>s.dead&&s.hp===0&&s.mode==='construction'),null,{timeout:120000});
 check(true,name+' actual server death receipt, zero HP, confirmed mode retained');await page.screenshot({path:'qa-evidence/damage-death.png'});
 await page.waitForFunction(()=>{const a=window.qaDamage.samples,i=a.findIndex(s=>s.dead);return i>=0&&a.slice(i+1).some(s=>!s.dead&&s.hp>0&&s.mode==='construction');},null,{timeout:30000});
 const evidence=await page.evaluate(()=>{clearInterval(window.qaDamageTimer);const a=window.qaDamage.samples,i=a.findIndex(s=>s.dead);return {hits:window.qaDamage.hits,deaths:window.qaDamage.deaths,engaged:a.find(s=>s.combat),dead:a[i],respawn:a.slice(i+1).find(s=>!s.dead&&s.hp>0)};});
 check(evidence.respawn?.mode==='construction',name+' real server respawn and manual mode retention',evidence);await page.screenshot({path:'qa-evidence/damage-respawn.png'});
}
