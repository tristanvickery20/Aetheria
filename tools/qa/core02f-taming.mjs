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
  gear.bag.berry=5;if(process.env.QA_SUITE?.includes('empty'))delete gear.bag.wolf_meat;else gear.bag.wolf_meat=5;
  // Only the final 3D chicken fixture also uses the proven durable fighter setup: unrelated dynamic hostiles killed the prior level-one actor.
  const fighterWolf=a.character.job==='fighter'&&(kind==='wolf'||process.env.QA_SUITE==='tame3d-chicken'||process.env.QA_SUITE==='taming-chicken-chromium');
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
   if(d<1.7)return;
   room.send('input',{mx:dx/d,mz:dz/d,rotY:p.rotY,seq:++seq});
   await new Promise(r=>setTimeout(r,100));
  }throw Error('could not approach tame target');}
  finally{room.send('input',{mx:0,mz:0,rotY:0,seq:++seq});}
 },id);
}
export async function exerciseTaming(page,a,kind,name,check,w,h,notch){
 await page.evaluate(()=>{const s=window.qaStore.getState(),room=s.room;window.qaTameCommands=[];window.qaTameReceipts=[];const send=room.send;room.send=function(type,...args){window.qaTameCommands.push({type,payload:args[0]});return send.call(this,type,...args);};room.onMessage('drakSubdueResult',value=>window.qaTameReceipts.push({kind:'strike',value}));room.onMessage('drakTameResult',value=>window.qaTameReceipts.push({kind:'feed',value}));s.setTarget(null);});
 const tip=page.locator('.drak-tutorial-tip');if(await tip.isVisible()){await tip.locator('button').first().tap();await tip.waitFor({state:'hidden'});}
 await page.waitForFunction(kind=>[...window.qaStore.getState().room.state.monsters.values()].some(m=>m.kind===kind&&!m.dead&&Math.hypot(m.pos.x,m.pos.z)<12),kind);
 const id=await page.evaluate(kind=>[...window.qaStore.getState().room.state.monsters.values()].find(m=>m.kind===kind&&!m.dead&&Math.hypot(m.pos.x,m.pos.z)<12).id,kind);
 const initial=await saved(a),food=kind==='wolf'?'wolf_meat':'berry',empty=process.env.QA_SUITE?.includes('empty');
 const panel=page.getByRole('dialog',{name:'Creature taming'}),panelFeed=panel.getByRole('button',{name:'Feed selected creature'}),panelClose=panel.getByRole('button',{name:'Close taming'});
 const feedButton=kind==='wolf'?panelFeed:page.getByRole('group',{name:'Taming actions'}).getByRole('button',{name:'Feed',exact:true});
 const group=page.getByRole('group',{name:'Taming actions'}),status=group.locator('.drak-tame-status'),button=label=>group.getByRole('button',{name:label,exact:true});
 check(await group.count()===0,name+' no contextual actions outside confirmed mode');
 await mode(page,'Taming');await group.waitFor();
 check(await button('Feed').isDisabled(),name+' no target means no action');
 check(await actionCount(page)===0,name+' mode transition sends nothing');
 await select(page,id);await page.waitForFunction(kind=>document.querySelector('.drak-tame-status')?.getAttribute('data-creature')=== (kind==='wolf'?'Wolf':'Chicken'),kind);
 check(await status.getAttribute('data-food')===(empty?'0':'5'),name+' actual suitable food quantity');
 check(await panel.count()===0,name+' awake or passive target does not auto-open knockout interface');
 check((await status.innerText()).includes(kind==='wolf'?'Raw wolf meat':'Berries'),name+' correct food requirement');
 const boxes=await page.evaluate(()=>['.drak-tame-button','.drak-mobile-mode-launcher','.drak-actions .drak-slot-row','.drak-joystick','.drak-menu-launcher','.drak-inventory-launcher','.drak-mobile-minimap'].flatMap(s=>[...document.querySelectorAll(s)].map(e=>{const r=e.getBoundingClientRect();return {s,x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};})));
 const buttons=boxes.filter(x=>x.s==='.drak-tame-button');check(buttons.length===3,name+' three compact action targets');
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
  await mode(page,'Exploration');check(await group.count()===0&&await page.locator('.drak-attack .drak-primary').isVisible(),name+' exiting restores exploration primary');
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
  check(await panel.count()===0,name+' unconscious target does not interrupt gameplay');await button('Inspect').tap();await panel.waitFor();
  check(await panel.evaluate(e=>e.matches(':modal')),name+' explicit inspection opens native modal');
  const left=panel.getByRole('region',{name:'Player inventory'}),right=panel.getByRole('region',{name:'Selected creature'});
  const bounds=await panel.evaluate(e=>{const box=s=>{const r=e.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height}};return {left:box('.dt-bag'),right:box('.dt-creature'),close:box('.dt-nav button'),feed:box('.dt-feed'),dialog:{x:e.getBoundingClientRect().x,right:e.getBoundingClientRect().right,bottom:e.getBoundingClientRect().bottom}};});
  check(bounds.left.right<=bounds.right.x&&Math.abs(bounds.left.y-bounds.right.y)<2,name+' actual side-by-side inventory and creature panes',bounds);
  check(bounds.dialog.x>=notch[0]&&bounds.dialog.right<=w-notch[1]+.5&&bounds.dialog.bottom<=h-notch[2]+.5,name+' dialog inside safe area',bounds);
  for(const b of [bounds.close,bounds.feed])check(b.w>=44&&b.h>=44&&b.bottom<=h-notch[2]+.5,name+' reachable 44px close/feed',b);
  check(await right.getByLabel('Creature health',{exact:true}).getAttribute('value')===String(hp),name+' projected health matches live wolf');
  check(await right.getByLabel('Creature torpor',{exact:true}).count()===1&&await right.getByLabel('Creature taming progress',{exact:true}).count()===1,name+' unconscious and torpor indicators');
  check(await left.locator('[data-item="berry"]').count()===1,name+' genuine player bag shown');
  check(await right.locator('[data-food-count]').innerText()===(empty?'0':'5'),name+' actual available required food');
  check(await panel.locator('.dt-bag .di-items').count()===1&&await right.locator('.di-items').count()===0,name+' no fake creature storage');
  const beforeClose=await actionCount(page),gearBeforeClose=await saved(a);
  await page.keyboard.press('Escape');await panel.waitFor({state:'hidden'});
  check(await page.evaluate(id=>window.qaStore.getState().targetMonsterId===id,id),name+' Escape retains target');
  check(await actionCount(page)===beforeClose&&JSON.stringify(await saved(a))===JSON.stringify(gearBeforeClose),name+' close consumes nothing');
  await button('Inspect').tap();await panel.waitFor();
  check(await panel.isVisible(),name+' explicit inspection reopens panel');
  if(empty){
   check(await panelFeed.isDisabled()&&await right.getByText('Suitable food missing',{exact:true}).isVisible(),name+' missing food clearly disables feeding');
   await panelClose.tap();await panel.waitFor({state:'hidden'});check(await actionCount(page)===beforeClose&&JSON.stringify(await saved(a))===JSON.stringify(gearBeforeClose),name+' empty food close spends nothing');
   await mode(page,'Exploration');return;
  }
  await left.locator('[data-item="berry"]').tap();check(await panelFeed.isDisabled()&&await right.getByText('Select the required food',{exact:true}).isVisible(),name+' wrong item cannot feed');
  await left.locator('[data-item="wolf_meat"]').tap();
  await page.waitForFunction(()=>!document.querySelector('.dt-feed')?.disabled);
  check(await actionCount(page)===beforeClose,name+' bag selection never feeds or equips');
  await page.screenshot({path:'qa-evidence/'+name+'-unconscious.png'});
 }
 for(let n=0;n<3;n++){
  // Wait for digestion before approaching a roaming chicken, not after.
  if(n>0)await page.waitForTimeout(5200);
  await approach(page,id);
  await page.waitForFunction(kind=>{const b=document.querySelector(kind==='wolf'?'.dt-feed':'.drak-tame-primary');return b&&!b.disabled;},kind);
  const before=await receiptCount(page,'feed'),commands=await actionCount(page);
  if(n===0){
   await feedButton.evaluate(e=>{const r=e.getBoundingClientRect(),p={pointerId:701,pointerType:'touch',button:0,bubbles:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2};e.dispatchEvent(new PointerEvent('pointerdown',p));e.dispatchEvent(new PointerEvent('pointercancel',p));e.dispatchEvent(new PointerEvent('pointerup',p));});
   check(await actionCount(page)===commands,name+' cancelled touch sends nothing');
   await page.waitForTimeout(750);
   await approach(page,id);
  }
  await feedButton.tap();
  const v=await receipt(page,'feed',before);
  assert.ok(v.ok,JSON.stringify(v));check(await actionCount(page)===commands+1,name+' explicit feed dispatches once');
  await page.waitForFunction(({food,qty,rev})=>{const s=window.qaStore.getState(),gear=s.characters.find(c=>c.id===s.characterId).drakGear;return gear.bag[food]===qty&&gear.revision===rev;},{food,qty:4-n,rev:initial.revision+n+1});
  const gear=await saved(a);check(gear.bag[food]===4-n&&gear.revision===initial.revision+n+1,name+' one saved food consumed per accepted feed');
  if(n<2){
   check(!v.petId&&v.progress>0&&v.progress<1,name+' authoritative partial progress');
   await page.waitForFunction(kind=>kind==='wolf'?Number(document.querySelector('.dt-creature progress[aria-label="Creature taming progress"]')?.getAttribute('value'))>0:Number(document.querySelector('.drak-tame-status')?.getAttribute('data-progress'))>0,kind);
   check(await feedButton.isDisabled(),name+' digestion prevents replay');
   if(kind==='wolf'){check(await panel.getByText('Digesting food',{exact:true}).isVisible(),name+' visible digestion feedback');check(await panel.locator('[data-food-count]').innerText()===String(4-n),name+' current food quantity after receipt');}
  }else{
   check(!!v.petId&&v.progress===1,name+' ownership receipt');
   await page.waitForFunction(pet=>{const s=window.qaStore.getState();return JSON.parse(s.room.state.players.get(s.room.sessionId).petsJson).some(p=>p.id===pet)&&!!document.querySelector('.dt-feedback[data-owned="true"],.drak-tame-status [data-owned="true"]');},v.petId);
   check(await (kind==='wolf'?panel:status).getByText('Ownership saved',{exact:kind==='wolf'}).isVisible(),name+' successful ownership feedback');
   if(kind==='wolf')check(await panelFeed.isDisabled()&&await panel.getByLabel('Creature taming progress',{exact:true}).getAttribute('value')==='100',name+' completed creature remains read-only until close');
   await page.waitForFunction(id=>!window.qaStore.getState().room.state.monsters.has(id),id);
   const {PrismaClient}=requireServer('@prisma/client'),db=new PrismaClient();
   try{const row=await db.character.findUniqueOrThrow({where:{id:a.character.id}});check(JSON.parse(row.petsJson).some(p=>p.id===v.petId&&p.kind===kind),name+' actual persisted pet roster');}finally{await db.$disconnect();}
   await page.screenshot({path:'qa-evidence/'+name+'-owned.png'});
  }
 }
 const final=await saved(a),session=await page.evaluate(()=>window.qaStore.getState().room.sessionId);
 const {PrismaClient}=requireServer('@prisma/client'),db=new PrismaClient();let petId;
 try{const row=await db.character.findUniqueOrThrow({where:{id:a.character.id}}),pets=JSON.parse(row.petsJson);check(pets.length===1&&pets[0].kind===kind&&final.bag[food]===2&&final.revision===initial.revision+3,name+' exact saved food and single pet');petId=pets[0].id;
 const life=await db.drakTamingSpawn.findUniqueOrThrow({where:{id}});check(life.consumed&&life.stateJson===null,name+' consumed creature cannot be claimed twice');}finally{await db.$disconnect();}
 const count=await actionCount(page);if(kind==='wolf'){await panelClose.tap();await panel.waitFor({state:'hidden'});check(await actionCount(page)===count,name+' completion close sends nothing');}await mode(page,'Exploration');
 check(await group.count()===0&&await page.locator('.drak-attack .drak-primary').isVisible(),name+' exiting restores prior primary');
 check(await actionCount(page)===count,name+' mode exit does not send another action');
 await page.evaluate(async()=>{await window.qaStore.getState().room.leave();});await page.reload({waitUntil:'domcontentloaded'});
 await page.evaluate(async ({a,final})=>{const {useStore}=await import('/src/store.ts');useStore.getState().setAuth(a.token,a.username,[{...a.character,drakGear:final}]);useStore.getState().dismissHint('tutorial-finger-done');localStorage.setItem('onboarded:'+a.character.name,'1');useStore.setState({characterId:a.character.id,viewMode:'2d'});window.qaStore=useStore;},{a,final});
 await page.waitForFunction(petId=>{const r=window.qaStore.getState().room,p=r?.state.players.get(r.sessionId);return p&&JSON.parse(p.petsJson||'[]').some(x=>x.id===petId);},petId,{timeout:60000});
 const after=await page.evaluate(()=>{const s=window.qaStore.getState();return {session:s.room.sessionId,pets:JSON.parse(s.room.state.players.get(s.room.sessionId).petsJson||'[]')};});
 check(after.session!==session&&after.pets.some(p=>p.id===petId&&p.kind===kind)&&JSON.stringify(await saved(a))===JSON.stringify(final),name+' authenticated reconnect retains pet and exact gear');
}
