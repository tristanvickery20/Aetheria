import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const requireServer=createRequire(new URL('../../packages/server/package.json',import.meta.url));
const base='http://127.0.0.1:2567';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const saved=async a=>{const r=await fetch(base+'/api/auth/characters/'+a.character.id+'/drak-gear',{headers:{Authorization:'Bearer '+a.token}});assert.ok(r.ok);return (await r.json()).gear;};
async function until(fn,timeout=30000){const end=Date.now()+timeout;while(Date.now()<end){const result=await fn();if(result)return result;await sleep(100);}throw Error('condition timeout');}
export async function exerciseTame3D(page,a,createActor,kind,name,check,w,h,notch,context){
 const food=kind==='wolf'?'wolf_meat':'berry',initial=await saved(a);
 await page.addStyleTag({content:'#game-canvas{--mh-left:'+notch[0]+'px;--mh-right:'+notch[1]+'px;--mh-top:8px;--mh-bottom:'+(10+notch[2])+'px}'});
 await page.locator('canvas[data-engine]').waitFor({timeout:60000});
 await page.evaluate(async()=>{const s=window.qaStore.getState(),room=s.room;window.qaHeading=(await import('/src/scene/drakHeading.ts')).drakHeading;window.qaTameCommands=[];window.qaTameReceipts=[];const send=room.send;room.send=function(type,...args){if(['drakSubdue','feedAnimal','attack','drakFood'].includes(type))window.qaTameCommands.push({type,payload:args[0]});return send.call(this,type,...args);};room.onMessage('drakSubdueResult',v=>window.qaTameReceipts.push({kind:'strike',v}));room.onMessage('drakTameResult',v=>window.qaTameReceipts.push({kind:'feed',v}));});
 const snap=()=>page.evaluate(kind=>{const s=window.qaStore.getState(),r=s.room,p=r.state.players.get(r.sessionId),m=r.state.monsters.get(s.targetMonsterId)||[...r.state.monsters.values()].find(m=>m.kind===kind&&!m.dead);return {view:s.viewMode,roomId:r.roomId,session:r.sessionId,target:s.targetMonsterId,pos:{x:p.pos.x,z:p.pos.z},hp:p.hp,dead:p.dead,combat:p.drakInCombat,pets:JSON.parse(p.petsJson||'[]'),m:m?{id:m.id,kind:m.kind,x:m.pos.x,z:m.pos.z,hp:m.hp,dead:m.dead,subdued:m.drakSubdued,torpor:m.drakTorpor,progress:m.drakTameProgress}:null,heading:window.qaHeading.degrees,commands:window.qaTameCommands.length,receipts:window.qaTameReceipts.length};},kind);
 const pic=label=>page.screenshot({path:'qa-evidence/'+kind+'-'+label+'.png',timeout:45000});
 const state=await snap();check(state.view==='3d'&&!!state.m,name+' real 3D world and living creature',state.m??{});
 const {PrismaClient}=requireServer('@prisma/client'),db=new PrismaClient();
 // Other authenticated player observes replicated progress and ownership.
 const other=await createActor();
 const otherRow=await db.character.findUniqueOrThrow({where:{id:other.character.id}}),otherGear=JSON.parse(otherRow.drakGearJson);otherGear.bag.berry=5;
 await db.character.update({where:{id:other.character.id},data:{posX:0,posZ:25,drakGearJson:JSON.stringify(otherGear)}});
 const {Client}=requireServer('colyseus.js'),observer=await new Client('ws://127.0.0.1:2567').joinOrCreate('world',{token:other.token,characterId:other.character.id,mapId:'field'});
 const cdp=await context.newCDPSession(page);
 const group=page.getByRole('group',{name:'Taming actions'}),button=label=>group.getByRole('button',{name:label,exact:true}),status=group.locator('.drak-tame-status'),panel=page.getByRole('dialog',{name:'Creature taming'});
 const primary=group.locator('.drak-tame-primary');
 const mode=async()=>{await page.getByRole('button',{name:'Change mode',exact:true}).tap({timeout:30000});const d=page.getByRole('dialog',{name:'Choose gameplay mode'});await d.getByRole('button',{name:'Taming',exact:true}).tap();await d.getByRole('button',{name:'Confirm mode'}).tap();await d.waitFor({state:'hidden'});};
 const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
 async function drag(dx){const x=dx>0?300:544,y=160;await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=5;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/5,y}]});await sleep(30);}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(180);}
 async function face(){for(let i=0;i<12;i++){const s=await snap();if(!s.m||s.dead)throw Error('no live actor/target');const desired=Math.atan2(s.m.x-s.pos.x,s.m.z-s.pos.z),current=wrap(Math.PI-s.heading*Math.PI/180),delta=wrap(desired-current);if(Math.abs(delta)<.13)return;await drag(Math.sign(-delta)*Math.max(16,Math.min(220,Math.abs(delta)/.005)));}}
 async function move(ms,right=0,down=-1){const r=await page.locator('.virtual-joystick-base').boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2,rad=Math.min(42,r.height/2-5);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+rad*right,y:y+rad*down}]});await sleep(ms);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(180);}
 async function approach(max=1.65){for(let i=0;i<45;i++){const s=await snap();if(s.dead||!s.m||s.m.dead)throw Error('actor or creature lost');const dx=s.m.x-s.pos.x,dz=s.m.z-s.pos.z,d=Math.hypot(dx,dz);if(d<=max)return d;const yaw=-s.heading*Math.PI/180,c=Math.cos(yaw),t=Math.sin(yaw);const right=(dx*c-dz*t)/d,down=(dx*t+dz*c)/d;await move(Math.min(650,Math.max(100,(d-max)*180)),right,down);}throw Error('normal joystick approach timed out: '+JSON.stringify(await snap()));}
 async function selectNearby(){for(let i=0;i<8;i++){if(!await button('Target nearby').isEnabled())await approach(4);if(await button('Target nearby').isEnabled()){await button('Target nearby').tap({timeout:5000});const id=await page.evaluate(()=>window.qaStore.getState().targetMonsterId);if(id)return id;}}throw Error('could not select living nearby creature');}
 async function receipt(type,n){await page.waitForFunction(({type,n})=>window.qaTameReceipts.filter(x=>x.kind===type).length>n,{type,n},{timeout:30000});return page.evaluate(({type,n})=>window.qaTameReceipts.filter(x=>x.kind===type)[n].v,{type,n});}
 const count=type=>page.evaluate(type=>window.qaTameReceipts.filter(x=>x.kind===type).length,type);
 try{
 await until(()=>observer.state?.players?.get(observer.sessionId));check(observer.roomId===state.roomId,name+' same room authenticated observer');
 if(kind==='chicken'){
  const id=state.m.id,points=[];
  const sample=()=>{const m=observer.state.monsters.get(id);if(m)points.push({x:m.pos.x,z:m.pos.z,t:Date.now()});};
  const timer=setInterval(sample,50);sample();
  try{await until(()=>points.length>10&&Math.hypot(points.at(-1).x-points[0].x,points.at(-1).z-points[0].z)>.7,18000);}finally{clearInterval(timer);}
  const steps=points.slice(1).map((p,i)=>({d:Math.hypot(p.x-points[i].x,p.z-points[i].z),ms:p.t-points[i].t}));
  const maxStep=Math.max(...steps.map(p=>p.d)),moving=steps.filter(p=>p.d>.001).length;
  check(moving>=4&&maxStep<1.5,name+' live chicken moves gradually, no 2m teleport',{samples:points.length,moving,maxStep});
  const far=observer.state.players.get(observer.sessionId),target=observer.state.monsters.get(id),distance=Math.hypot(far.pos.x-target.pos.x,far.pos.z-target.pos.z);
  check(distance>2.5,name+' actual distant observer outside authoritative range',{distance});
  let rejected=null;const off=observer.onMessage('drakTameResult',v=>{rejected=v;});
  observer.send('feedAnimal',{monsterId:id,gearRevision:otherGear.revision});
  await until(()=>rejected);off?.();
  const persisted=await db.character.findUniqueOrThrow({where:{id:other.character.id}});
  check(!rejected.ok&&rejected.reason==='range'&&rejected.distance>2.5&&JSON.stringify(JSON.parse(persisted.drakGearJson))===JSON.stringify(otherGear)&&persisted.petsJson==='[]',name+' real out-of-range request rejected without debit',rejected);
 }
 await mode();
 check(await primary.isDisabled()&&await group.count()===1,name+' no target no action');
 const id=await selectNearby();
 check(!!id&&id===(await snap()).m.id,name+' explicit nearby targeting selects real 3D creature');
 await page.waitForFunction(()=>document.querySelector('.drak-tame-status')?.getAttribute('data-targeted')==='true');
 check(await panel.count()===0&&(await snap()).commands===0,name+' selection never attacks, feeds or opens modal');
 check(await status.getAttribute('data-food')==='5',name+' correct actual available food');
 check(await primary.getAttribute('aria-label')===(kind==='wolf'?'Subdue':'Feed'),name+' correct primary');
 await approach(1.2);await pic('01-selected');
 // Explicit inspection supports either species and no implicit transfer.
 await approach(1.2);await button('Inspect').tap();await panel.waitFor();
 check(await panel.getByRole('region',{name:'Player inventory'}).locator('.di-items').count()===1&&await panel.getByRole('region',{name:'Selected creature'}).locator('.di-items').count()===0,name+' real unified bag and no creature storage');
 check(await panel.locator('[data-food-count]').innerText()==='5',name+' required food quantity shown');
 await panel.getByRole('button',{name:'Close taming'}).tap();await panel.waitFor({state:'hidden'});
 check((await snap()).target===id&&(await snap()).commands===0,name+' inspection close retains selection, no action');
 await button('Cancel target').tap();await page.waitForFunction(()=>!window.qaStore.getState().targetMonsterId);
 check(JSON.stringify(await saved(a))===JSON.stringify(initial)&&(await snap()).commands===0,name+' cancel target no debit');
 await selectNearby();await page.waitForFunction(id=>window.qaStore.getState().targetMonsterId===id,id);
 if(kind==='wolf'){
  const hp=(await snap()).m.hp;
  for(let n=0;n<25;n++){
   if((await snap()).m.subdued)break;
   await approach();
   await page.waitForFunction(()=>{const e=document.querySelector('.drak-tame-primary');return e?.getAttribute('aria-label')==='Subdue'&&!e.disabled;},null,{timeout:30000});
   const before=await count('strike'),commands=(await snap()).commands;
   await button('Subdue').tap({timeout:30000});const v=await receipt('strike',before);
   check((await snap()).commands===commands+1,name+' explicit Subdue dispatch once');
   if(v.ok){check(Number.isInteger(v.natural)&&v.natural>=1&&v.natural<=20,name+' real D20 subdual receipt',v);check((await snap()).m.hp===hp,name+' nonlethal wolf HP unchanged');if(v.subdued)break;}
   else assert.ok(['range','busy','draw_weapon','action_recovering','line_of_sight'].includes(v.reason),JSON.stringify(v));
   await sleep(1000);
  }
  await page.waitForFunction(()=>document.querySelector('.drak-tame-status')?.getAttribute('data-unconscious')==='true',null,{timeout:30000});
  check(await panel.count()===0&&await primary.getAttribute('aria-label')==='Feed',name+' unconscious swaps to Feed without intrusive modal');
  const remote=await until(()=>{const m=observer.state.monsters.get(id);return m?.drakSubdued?m:null;});
  check(remote.hp===hp&&remote.drakTorpor>0,name+' observer sees nonlethal knockout');
  await face();await pic('02-unconscious');
 }
 // Wrong food must never send. Cancel a touch gesture on valid primary.
 await approach(1.15);
 await button('Inspect').tap();await panel.waitFor();
 const feed=panel.getByRole('button',{name:'Feed selected creature'});
 const wrong=kind==='wolf'?'berry':'wolf_meat';
 await panel.locator('[data-item="'+wrong+'"]').tap();
 check(await feed.isDisabled(),name+' wrong food disabled');
 await panel.locator('[data-item="'+food+'"]').tap();
 await panel.getByRole('button',{name:'Close taming'}).tap();await panel.waitFor({state:'hidden'});
 const beforeCancel=(await snap()).commands;
 await primary.evaluate(e=>{const r=e.getBoundingClientRect(),p={pointerId:701,pointerType:'touch',button:0,bubbles:true,clientX:r.x+r.width/2,clientY:r.y+r.height/2};e.dispatchEvent(new PointerEvent('pointerdown',p));e.dispatchEvent(new PointerEvent('pointercancel',p));e.dispatchEvent(new PointerEvent('pointerup',p));});
 check((await snap()).commands===beforeCancel&&JSON.stringify(await saved(a))===JSON.stringify(initial),name+' cancelled pointer no debit');
 let petId=null;
 for(let n=0;n<3;n++){
  if(n)await sleep(5200);
  // Approach immediately before explicit tap; no screenshot delay between
  // range observation and the first feed of a roaming chicken.
  await approach(1.25);
  if(n===2){await button('Inspect').tap();await panel.waitFor();}
  const press=n===2?feed:button('Feed');
  await press.waitFor();await page.waitForFunction(n=>{const b=document.querySelector(n===2?'.dt-feed':'.drak-tame-primary');return b&&!b.disabled;},n,{timeout:30000});
  const prior=await saved(a),c=await count('feed'),commands=(await snap()).commands;
  await press.tap({timeout:30000});
  const v=await receipt('feed',c);
  check(v.ok===true,name+' real accepted feed '+(n+1),v);assert.ok(v.ok,JSON.stringify(v));
  const gear=await until(async()=>{const g=await saved(a);return g.revision===prior.revision+1?g:null;});
  check(gear.bag[food]===prior.bag[food]-1&&v.gearRevision===gear.revision&&(await snap()).commands===commands+1,name+' one saved food and one command '+(n+1));
  if(n<2){const remote=await until(()=>{const m=observer.state.monsters.get(id);return m?.drakTameProgress>n*30?m:null;});
   check(!v.petId&&v.progress>0&&v.progress<1&&remote.drakTameProgress>0,name+' progress replicated to observer '+(n+1),{progress:v.progress,remote:remote.drakTameProgress});
   check(await button('Feed').isDisabled(),name+' digestion blocks immediate replay');
   if(n===0){await pic('03-feeding-progress');}
  }else{petId=v.petId;check(!!petId&&v.progress===1,name+' ownership receipt',v);}
 }
 await panel.locator('[data-owned=true]').waitFor({timeout:30000});
 check(await panel.getByLabel('Creature taming progress',{exact:true}).getAttribute('value')==='100',name+' completed creature inspection 100%');
 await pic('04-tamed');
 const final=await saved(a),row=await db.character.findUniqueOrThrow({where:{id:a.character.id}}),pets=JSON.parse(row.petsJson),owned=pets.find(p=>p.id===petId);
 check(final.bag[food]===2&&final.revision===initial.revision+3&&owned?.kind===kind&&pets.length===1,name+' exactly three saved food and single persistent pet',owned??{});
 const durable=await db.drakTamingSpawn.findUniqueOrThrow({where:{id}});
 check(durable.consumed&&durable.stateJson===null,name+' consumed life cannot be claimed again');
 await until(()=>!observer.state.monsters.get(id));
 check(!observer.state.monsters.get(id),name+' tamed wild life removed for other client');
 const remotePlayer=await until(()=>[...observer.state.players.values()].find(p=>p.id===state.session&&JSON.parse(p.petsJson||'[]').some(p=>p.id===petId)));
 check(!!remotePlayer,name+' observer sees saved roster projection');
 await panel.getByRole('button',{name:'Close taming'}).tap();await panel.waitFor({state:'hidden'});
 await page.evaluate(async()=>{await window.qaStore.getState().room.leave();});await page.reload({waitUntil:'domcontentloaded'});
 await page.evaluate(async ({a,final})=>{const {useStore}=await import('/src/store.ts');useStore.getState().setAuth(a.token,a.username,[{...a.character,drakGear:final}]);useStore.getState().dismissHint('tutorial-finger-done');localStorage.setItem('onboarded:'+a.character.name,'1');useStore.setState({characterId:a.character.id,viewMode:'3d'});window.qaStore=useStore;},{a,final});
 await page.locator('.drak-actions .drak-slot-row').first().waitFor({timeout:60000});await page.waitForFunction(petId=>{const r=window.qaStore.getState().room,p=r?.state.players.get(r.sessionId);return p&&JSON.parse(p.petsJson||'[]').some(x=>x.id===petId);},petId,{timeout:60000});
 const rejoin=await page.evaluate(()=>{const s=window.qaStore.getState(),r=s.room,p=r.state.players.get(r.sessionId);return {session:r.sessionId,pets:JSON.parse(p.petsJson||'[]'),view:s.viewMode};});
 check(rejoin.session!==state.session&&rejoin.view==='3d'&&rejoin.pets.some(p=>p.id===petId&&p.kind===kind)&&JSON.stringify(await saved(a))===JSON.stringify(final),name+' authenticated reconnect retains pet and gear');
 }finally{await cdp.detach().catch(()=>{});await observer.leave().catch(()=>{});await db.$disconnect();}
}
