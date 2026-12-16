import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const requireServer=createRequire(new URL('../../packages/server/package.json',import.meta.url));
const base='http://127.0.0.1:2567';
export async function seedTaming(a,kind){
 assert.equal(process.env.QA_DISPOSABLE,'1');
 assert.equal(process.env.DATABASE_URL,'postgresql://drak_ci:drak_ci_ephemeral@127.0.0.1:5432/drak_ci?schema=public');
 const {PrismaClient}=requireServer('@prisma/client'),db=new PrismaClient();
 try{
  const row=await db.character.findUniqueOrThrow({where:{id:a.character.id}});
  const gear=JSON.parse(row.drakGearJson);
  gear.bag.berry=5;gear.bag.wolf_meat=5;
  const fighterWolf=kind==='wolf'&&a.character.job==='fighter';
  if(fighterWolf){gear.grip='one';gear.preferredWeapon='warhammer';gear.slots={...gear.slots,main_hand:'warhammer',off_hand:'shield',chest:'plate'};}
  await db.character.update({where:{id:row.id},data:{posX:1,posZ:0,hp:row.maxHp,drakGearJson:JSON.stringify(gear),...(fighterWolf?{exp:2700}:{})}});
  a.character.drakGear=gear;a.qaSlots=[gear.slots.main_hand,'berry','wolf_meat',...Array(9).fill(null)];
 }finally{await db.$disconnect();}
}
const mode=async(page,label)=>{await page.getByRole('button',{name:'Change mode',exact:true}).tap();const d=page.getByRole('dialog',{name:'Choose gameplay mode'});await d.getByRole('button',{name:label,exact:true}).tap();await d.getByRole('button',{name:'Confirm mode'}).tap();await d.waitFor({state:'hidden'});};
const saved=async a=>{const r=await fetch(base+'/api/auth/characters/'+a.character.id+'/drak-gear',{headers:{Authorization:'Bearer '+a.token}});assert.ok(r.ok);return (await r.json()).gear;};
const actionCount=page=>page.evaluate(()=>window.qaTameCommands.filter(x=>['drakSubdue','feedAnimal','drakFood','attack'].includes(x.type)).length);
const receiptCount=(page,kind)=>page.evaluate(kind=>window.qaTameReceipts.filter(x=>x.kind===kind).length,kind);
async function receipt(page,kind,n){await page.waitForFunction(({kind,n})=>window.qaTameReceipts.filter(x=>x.kind===kind).length>n,{kind,n});return page.evaluate(({kind,n})=>window.qaTameReceipts.filter(x=>x.kind===kind)[n].value,{kind,n});}
const select=(page,id)=>page.evaluate(id=>window.qaStore.getState().setTarget(id),id);
async function approach(page,id){
 // This is the existing 2D browser harness. Use actual movement messages only
 // when the authored creature has wandered out of range, never change schema state.
 await page.evaluate(async id=>{
  const room=window.qaStore.getState().room,until=Date.now()+8000;
  let seq=1000000;
  try{while(Date.now()<until){
   const p=room.state.players.get(room.sessionId),m=room.state.monsters.get(id);
   if(!p||!m||p.dead||m.dead)throw Error('actor or target unavailable');
   const dx=m.pos.x-p.pos.x,dz=m.pos.z-p.pos.z,d=Math.hypot(dx,dz);
   if(d<1.1)return;
   room.send('input',{mx:dx/d,mz:dz/d,rotY:p.rotY,seq:++seq});
   await new Promise(r=>setTimeout(r,100));
  }throw Error('could not approach tame target');}
  finally{room.send('input',{mx:0,mz:0,rotY:0,seq:++seq});}
 },id);
}
async function readyFeed(page,id){
 const until=Date.now()+15000;
 while(Date.now()<until){
  await approach(page,id);
  const b=page.locator('.drak-tame-primary');
  if(await b.getAttribute('aria-label')==='Feed'&&await b.isEnabled())return;
  await page.waitForTimeout(150);
 }
 throw Error('real target never became eligible for Feed: '+await page.locator('.drak-tame-status').innerText());
}
export async function exerciseTaming(page,a,kind,name,check,w,h,notch){
 await page.evaluate(()=>{const s=window.qaStore.getState(),room=s.room;window.qaTameCommands=[];window.qaTameReceipts=[];const send=room.send;room.send=function(type,...args){window.qaTameCommands.push({type,payload:args[0]});return send.call(this,type,...args);};room.onMessage('drakSubdueResult',value=>window.qaTameReceipts.push({kind:'strike',value}));room.onMessage('drakTameResult',value=>window.qaTameReceipts.push({kind:'feed',value}));s.setTarget(null);});
 const tip=page.locator('.drak-tutorial-tip');if(await tip.isVisible()){await tip.locator('button').first().tap();await tip.waitFor({state:'hidden'});}
 await page.waitForFunction(kind=>[...window.qaStore.getState().room.state.monsters.values()].some(m=>m.kind===kind&&!m.dead&&Math.hypot(m.pos.x,m.pos.z)<12),kind);
 const id=await page.evaluate(kind=>[...window.qaStore.getState().room.state.monsters.values()].find(m=>m.kind===kind&&!m.dead&&Math.hypot(m.pos.x,m.pos.z)<12).id,kind);
 const initial=await saved(a),food=kind==='wolf'?'wolf_meat':'berry';
 const group=page.getByRole('group',{name:'Taming actions'}),status=group.locator('.drak-tame-status'),button=label=>group.getByRole('button',{name:label,exact:true});
 check(await group.count()===0,name+' no contextual actions outside confirmed mode');
 await mode(page,'Taming');await group.waitFor();
 check(await button('Feed').isDisabled(),name+' no target means no action');
 check(await actionCount(page)===0,name+' mode transition sends nothing');
 await select(page,id);await page.waitForFunction(kind=>document.querySelector('.drak-tame-status')?.getAttribute('data-creature')=== (kind==='wolf'?'Wolf':'Chicken'),kind);
 check(await status.getAttribute('data-food')==='5',name+' actual suitable food quantity');
 check((await status.innerText()).includes(kind==='wolf'?'Raw wolf meat':'Berries'),name+' correct food requirement');
 const boxes=await page.evaluate(()=>['.drak-tame-button','.drak-mobile-mode-launcher','.drak-actions .drak-slot-row','.drak-joystick','.drak-menu-launcher','.drak-inventory-launcher','.drak-mobile-minimap'].flatMap(s=>[...document.querySelectorAll(s)].map(e=>{const r=e.getBoundingClientRect();return {s,x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};})));
 const buttons=boxes.filter(x=>x.s==='.drak-tame-button');check(buttons.length===2,name+' two compact action targets');
 for(const x of buttons){check(x.w>=44&&x.h>=44&&x.hit&&x.x>=notch[0]&&x.right<=w-notch[1]+.5&&x.bottom<=h-notch[2]+.5,name+' reachable safe-area control',x);for(const y of boxes.filter(y=>y!==x))check(!(Math.min(x.right,y.right)-Math.max(x.x,y.x)>1&&Math.min(x.bottom,y.bottom)-Math.max(x.y,y.y)>1),name+' nonoverlap '+y.s,{x,y});}
 check(!await page.locator('.drak-attack .drak-primary').isVisible(),name+' lethal primary hidden in Taming');
 await page.screenshot({path:'qa-evidence/'+name+'-selected.png'});
 await button('Cancel target').tap();
 await page.waitForFunction(()=>window.qaStore.getState().targetMonsterId===null);
 check(await actionCount(page)===0&&JSON.stringify(await saved(a))===JSON.stringify(initial),name+' cancellation spends nothing');
 await select(page,id);
 if(kind==='wolf'&&a.character.job==='wizard'){
  await button('Subdue').waitFor();check(await button('Subdue').isDisabled(),name+' Wizard cannot subdue awake wolf');
  check(await button('Feed').count()===0,name+' awake wolf has no Feed action');
  await mode(page,'Exploration');check(await group.count()===0&&await page.locator('.drak-attack .drak-primary').isVisible(),name+' exiting restores lethal primary');
  check(await actionCount(page)===0,name+' ineligible action sends nothing');return;
 }
 if(kind==='wolf'){
  const hp=await page.evaluate(id=>window.qaStore.getState().room.state.monsters.get(id).hp,id);
  for(let n=0;n<20;n++){
   if(await page.evaluate(id=>window.qaStore.getState().room.state.monsters.get(id)?.drakSubdued,id))break;
   await approach(page,id);
   await page.waitForFunction(()=>{const b=document.querySelector('.drak-tame-primary');return b?.getAttribute('aria-label')==='Subdue'&&!b.disabled;});
   const before=await receiptCount(page,'strike'),commands=await actionCount(page);await button('Subdue').tap();
   const v=await receipt(page,'strike',before);check(await actionCount(page)===commands+1,name+' strike sends one command');
   if(v.ok){check(Number.isInteger(v.natural)&&v.natural>=1&&v.natural<=20,name+' actual D20 subdue receipt');check(await page.evaluate(id=>window.qaStore.getState().room.state.monsters.get(id)?.hp,id)===hp,name+' strike preserves wolf HP');if(v.subdued)break;}
   else assert.ok(['range','busy','draw_weapon','action_recovering','line_of_sight'].includes(v.reason),JSON.stringify(v));
   await page.waitForTimeout(1400);
  }
  await page.waitForFunction(()=>document.querySelector('.drak-tame-status')?.getAttribute('data-unconscious')==='true');
  check(await status.getByLabel('Torpor',{exact:true}).count()===1&&await status.getByLabel('Taming progress',{exact:true}).count()===1,name+' unconscious and torpor indicators');
  await page.screenshot({path:'qa-evidence/'+name+'-unconscious.png'});
 }
 for(let n=0;n<3;n++){
  await readyFeed(page,id);
  const commands=await actionCount(page);
  if(n===0){
   await button('Feed').evaluate(e=>{const r=e.getBoundingClientRect(),p={pointerId:701,pointerType:'touch',button:0,bubbles:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2};e.dispatchEvent(new PointerEvent('pointerdown',p));e.dispatchEvent(new PointerEvent('pointercancel',p));e.dispatchEvent(new PointerEvent('pointerup',p));});
   check(await actionCount(page)===commands,name+' cancelled touch sends nothing');
   await page.waitForTimeout(750);
  }
  let v;
  for(let attempt=0;attempt<5;attempt++){
   // The real chicken can wander while digestion or the cancelled touch
   // is being checked. Reapproach, rather than waiting stationary in range
   // of its former position. Never retry an accepted or uncertain debit.
   await readyFeed(page,id);
   const before=await receiptCount(page,'feed'),sent=await actionCount(page);
   try{await button('Feed').tap({timeout:1500});}
   catch(e){
    const moved=await page.evaluate(id=>{const room=window.qaStore.getState().room,p=room.state.players.get(room.sessionId),m=room.state.monsters.get(id);return !!p&&!!m&&!p.dead&&!m.dead&&Math.hypot(p.pos.x-m.pos.x,p.pos.z-m.pos.z)>2.5;},id);
    if(kind==='chicken'&&moved&&await actionCount(page)===sent)continue;
    throw e;
   }
   v=await receipt(page,'feed',before);
   check(await actionCount(page)===sent+1,name+' explicit feed dispatches once');
   if(v.ok)break;
   if(kind!=='chicken'||!['range','unavailable'].includes(v.reason))throw Error(JSON.stringify(v));
   const unchanged=await saved(a);
   assert.equal(unchanged.bag[food],5-n);assert.equal(unchanged.revision,initial.revision+n);
   await page.waitForTimeout(1100);
  }
  assert.ok(v?.ok,JSON.stringify(v));
  await page.waitForFunction(({food,qty,rev})=>{const s=window.qaStore.getState(),gear=s.characters.find(c=>c.id===s.characterId).drakGear;return gear.bag[food]===qty&&gear.revision===rev;},{food,qty:4-n,rev:initial.revision+n+1});
  const gear=await saved(a);check(gear.bag[food]===4-n&&gear.revision===initial.revision+n+1,name+' one saved food consumed per accepted feed');
  if(n<2){
   check(!v.petId&&v.progress>0&&v.progress<1,name+' authoritative partial progress');
   await page.waitForFunction(()=>Number(document.querySelector('.drak-tame-status')?.getAttribute('data-progress'))>0);
   check(await button('Feed').isDisabled(),name+' digestion prevents replay');
  }else{
   check(!!v.petId&&v.progress===1,name+' ownership receipt');
   await page.waitForFunction(pet=>{const s=window.qaStore.getState();return JSON.parse(s.room.state.players.get(s.room.sessionId).petsJson).some(p=>p.id===pet)&&!!document.querySelector('.drak-tame-status [data-owned="true"]');},v.petId);
   check(await status.getByText('Ownership saved',{exact:false}).isVisible(),name+' successful ownership feedback');
   await page.waitForFunction(id=>!window.qaStore.getState().room.state.monsters.has(id),id);
   const {PrismaClient}=requireServer('@prisma/client'),db=new PrismaClient();
   try{const row=await db.character.findUniqueOrThrow({where:{id:a.character.id}});check(JSON.parse(row.petsJson).some(p=>p.id===v.petId&&p.kind===kind),name+' actual persisted pet roster');}finally{await db.$disconnect();}
   await page.screenshot({path:'qa-evidence/'+name+'-owned.png'});
  }
 }
 const count=await actionCount(page);await mode(page,'Exploration');
 check(await group.count()===0&&await page.locator('.drak-attack .drak-primary').isVisible(),name+' exiting restores prior primary');
 check(await actionCount(page)===count,name+' mode exit does not send another action');
}
