import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {MAPS,MONSTERS,drakTerrain,drakBuildWorldContext,planDrakBuild,drakBuildObstacles,drakBuildTransform,drakFoundationProfile,readBuildProjection} from '../../packages/shared/dist/index.js';
const requireServer=createRequire(new URL('../../packages/server/package.json',import.meta.url));
const base='http://127.0.0.1:2567';
const edgeList=['north','east','south','west'];
const offsets=[[0,-1],[1,0],[0,1],[-1,0]];
const kits=['timber_foundation_kit','timber_wall_kit','timber_doorway_kit','timber_door_kit','timber_roof_kit'];
const saved=async a=>{const r=await fetch(base+'/api/auth/characters/'+a.character.id+'/drak-gear',{headers:{Authorization:'Bearer '+a.token}});assert.ok(r.ok);return (await r.json()).gear;};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,timeout=30000){const end=Date.now()+timeout;while(Date.now()<end){const result=await fn();if(result)return result;await sleep(150);}throw Error('condition timeout');}
function oldSpread(ctx,ix,iz){const x=ix*4,z=iz*4,hs=[ctx.ground(x,z),...[-2,2].flatMap(dx=>[-2,2].map(dz=>ctx.ground(x+dx,z+dz)))];return Math.max(...hs)-Math.min(...hs);}
export async function seedBuild3D(a){
 assert.equal(process.env.QA_DISPOSABLE,'1');
 assert.equal(process.env.DATABASE_URL,'postgresql://drak_ci:drak_ci_ephemeral@127.0.0.1:5432/drak_ci?schema=public');
 const {PrismaClient}=requireServer('@prisma/client'),db=new PrismaClient();
 try{
  const row=await db.character.findUniqueOrThrow({where:{id:a.character.id}}),gear=JSON.parse(row.drakGearJson),owner=row.id;
  assert.equal(await db.drakStructure.count(),0,'clean isolated world');
  const threats=MAPS.field.spawns.filter(m=>(MONSTERS[m.kind]?.aggroRange??0)>0);
  let best=null;
  for(let ix=-18;ix<=18;ix++)for(let iz=-18;iz<=18;iz++){
   const x=ix*4,z=iz*4;
   for(let n=0;n<4;n++){
    const [dx,dz]=offsets[n],position={x:x+2*dx-3*dz,z:z+2*dz+3*dx};
    const observer={x:position.x-2.6*dz,z:position.z+2.6*dx};
    if([position,observer].some(p=>drakTerrain.isWater(p.x,p.z)))continue;
    if([position,observer].some(p=>{const {cx,cz}=drakTerrain.worldToChunk(p.x,p.z);return [-1,0,1].some(i=>[-1,0,1].some(j=>drakTerrain.chunkObstacles(cx+i,cz+j).some(o=>Math.hypot(p.x-o.x,p.z-o.z)<o.r+.6)));}))continue;
    const ctx={...drakBuildWorldContext(owner,'field',position),actorBlocked:piece=>drakBuildObstacles(piece).some(o=>[position,observer].some(p=>Math.hypot(p.x-o.x,p.z-o.z)<o.r+.3))};
    const spread=oldSpread(ctx,ix,iz);if(spread<=.4)continue;
    const pieces=[];
    const place=cmd=>{const p=planDrakBuild(cmd,pieces,ctx);if(!p.ok)return null;const piece={...p.piece,id:'plan-only-'+pieces.length};pieces.push(piece);return piece;};
    const a1=place({kind:'foundation',ix,iz});if(!a1)continue;
    const a2=place({kind:'foundation',supportId:a1.id,edge:edgeList[n]});if(!a2)continue;
    // Opposite walls perpendicular to the adjacent platform direction; doorway
    // on the outside edge. All socket locations must be within real reach.
    const first=edgeList[(n+1)%4],second=edgeList[(n+3)%4],entry=edgeList[(n+2)%4];
    if(!place({kind:'wall',supportId:a1.id,edge:first})||!place({kind:'wall',supportId:a1.id,edge:second}))continue;
    const doorway=place({kind:'doorway',supportId:a1.id,edge:entry});if(!doorway||!place({kind:'door',supportId:doorway.id})||!place({kind:'roof',supportId:a1.id}))continue;
    const margin=Math.min(100,...threats.map(m=>Math.min(...[position,observer].map(p=>Math.hypot(m.x-p.x,m.z-p.z)))-(MONSTERS[m.kind]?.aggroRange??0)));
    if(margin<8)continue;
    const score=margin-Math.hypot(x,z)*.12;
    if(!best||score>best.score)best={score,position,observer,spread,profile:drakFoundationProfile(ix,iz,ctx.ground),pieces:pieces.map(p=>({kind:p.kind,slot:p.slot,ix:p.ix,iz:p.iz,y:p.y,edge:p.edge,transform:drakBuildTransform(p)})),margin};
   }
  }
  assert.ok(best,'no clear authored sloping site with supported adjacent cell and reachable sockets');
  for(const [i,kit] of kits.entries())gear.bag[kit]=[3,2,1,1,1][i];
  await db.character.update({where:{id:row.id},data:{posX:best.position.x,posZ:best.position.z,hp:row.maxHp,drakGearJson:JSON.stringify(gear)}});
  a.character.drakGear=gear;a.qaSlots=[...kits,...Array(7).fill(null)];a.qaBuild3D=best;
  console.log(JSON.stringify({actualSlopedSite:best}));
 }finally{await db.$disconnect();}
}
export async function exerciseBuild3D(page,a,createActor,name,check,w,h,notch,context){
 const fixture=a.qaBuild3D;
 await page.addStyleTag({content:'#game-canvas{--mh-left:'+notch[0]+'px;--mh-right:'+notch[1]+'px;--mh-top:8px;--mh-bottom:'+(10+notch[2])+'px}'});
 await page.locator('canvas[data-engine]').waitFor({timeout:60000});
 await page.waitForFunction(()=>window.qaStore.getState().viewMode==='3d');
 const screenshot=label=>page.screenshot({path:'qa-evidence/'+label+'.png',timeout:45000});
 const group=page.getByRole('group',{name:'Construction placement'}),primary=page.getByRole('button',{name:'Place',exact:true}),status=group.locator('.drak-build-status');
 const control=label=>group.getByRole('button',{name:label,exact:true});
 const select=async kit=>{const slot=page.locator('.drak-construction-slot[data-item="'+kit+'"]');await slot.scrollIntoViewIfNeeded();await slot.tap({timeout:30000});await group.waitFor();};
 await page.evaluate(async()=>{const s=window.qaStore.getState(),room=s.room;window.qaBuildView=await import('/src/scene/drakBuildPreview.ts');window.qaBuildReceipts=[];window.qaBuildCommands=[];const send=room.send;room.send=function(type,...args){if(type==='drakPlace')window.qaBuildCommands.push(args[0]);return send.call(this,type,...args);};room.onMessage('drakBuildResult',v=>window.qaBuildReceipts.push(v));});
 const snap=()=>page.evaluate(()=>{const s=window.qaStore.getState(),room=s.room,p=room.state.players.get(room.sessionId);return {pos:{x:p.pos.x,z:p.pos.z},dead:p.dead,hp:p.hp,combat:p.drakInCombat,preview:window.qaBuildView.getBuildPreview(),direction:window.qaBuildView.getBuildAimDirection(),roomId:room.roomId,session:room.sessionId,slots:Array.from(room.state.structures).map(x=>({id:x.id,ownerId:x.ownerId,kind:x.buildKind,ix:x.ix,iz:x.iz,y:x.y,edge:x.edge,slot:x.slot,supportId:x.supportId}))};});
 const initial=await saved(a),initialState=await snap();
 check(fixture.spread>.4&&fixture.profile.high-fixture.profile.low<=1.2+1e-6,name+' genuine previously rejected authored slope',fixture.profile);
 check(Math.hypot(initialState.pos.x-fixture.position.x,initialState.pos.z-fixture.position.z)<.4&&!initialState.dead&&!initialState.combat,name+' joined at real unmodified field site',initialState.pos);
 // Second authenticated client joins the live room before construction; no
 // fake schema insertion or database preplacement. Only its starting position
 // is a test fixture, as with a player walking to the site.
 const other=await createActor(),{PrismaClient}=requireServer('@prisma/client'),db=new PrismaClient();
 try{await db.character.update({where:{id:other.character.id},data:{posX:fixture.observer.x,posZ:fixture.observer.z}});}finally{await db.$disconnect();}
 const {Client}=requireServer('colyseus.js'),observer=await new Client('ws://127.0.0.1:2567').joinOrCreate('world',{token:other.token,characterId:other.character.id,mapId:'field'});
 try{
 await until(()=>observer.state?.players?.get(observer.sessionId));
 check(observer.roomId===initialState.roomId,name+' second real client shares field room');
 const mode=page.getByRole('button',{name:'Change mode',exact:true});await mode.tap({timeout:30000});const dialog=page.getByRole('dialog',{name:'Choose gameplay mode'});await dialog.getByRole('button',{name:'Construction',exact:true}).tap({timeout:30000});await dialog.getByRole('button',{name:'Confirm mode'}).tap({timeout:30000});await dialog.waitFor({state:'hidden'});
 const cdp=await context.newCDPSession(page);
 const angle=d=>Math.atan2(d.x,d.z);
 const wrap=v=>Math.atan2(Math.sin(v),Math.cos(v));
 // Native touch drag through ScreenJoystick -> Scene camera. Read-only
 // observation of published direction; never setBuildAimDirection or lock.
 async function drag(dx){
  const x=dx>0?300:544,y=160;
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  for(let i=1;i<=5;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+dx*i/5,y}]});await sleep(35);}
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await page.waitForTimeout(300);
 }
 async function aimAt(target){
  const p=(await snap()).pos,d=Math.hypot(target.x-p.x,target.z-p.z),distance=Math.max(2,Math.min(6,Math.round(d)));
  let current=Number(await status.getAttribute('data-distance'));
  while(current!==distance){await control(current<distance?'Far':'Near').tap({timeout:30000});current+=current<distance?1:-1;}
  const want=Math.atan2(target.x-p.x,target.z-p.z);
  await page.waitForFunction(()=>!!window.qaBuildView.getBuildAimDirection(),null,{timeout:30000});
  for(let i=0;i<12;i++){
   const now=angle((await snap()).direction),delta=wrap(want-now);
   if(Math.abs(delta)<.055)break;
   const dx=Math.sign(-delta)*Math.max(16,Math.min(220,Math.abs(delta)/.005));
   await drag(dx);
  }
  const actual=angle((await snap()).direction);
  check(Math.abs(wrap(want-actual))<.10,name+' real camera aligned to '+target.x+','+target.z,{want,actual,distance});
 }
 async function aimPiece(expected){
  await aimAt(expected.transform);
  await page.waitForFunction(e=>{const p=window.qaBuildView.getBuildPreview();return p?.piece.kind===e.kind&&p.piece.ix===e.ix&&p.piece.iz===e.iz;},expected,{timeout:30000});
 }
 async function valid(expected){
  await page.waitForFunction(e=>{const p=window.qaBuildView.getBuildPreview();return p?.valid&&p.piece.slot===e.slot&&document.querySelector('.drak-build-status')?.getAttribute('data-valid')==='true'&&!document.querySelector('.drak-build-confirm')?.disabled;},expected,{timeout:30000});
  const p=(await snap()).preview;
  check(p.valid&&p.piece.slot===expected.slot&&Math.abs(p.piece.y-expected.y)<1e-5,name+' green preview aligned '+expected.slot,p);
  check(await status.getAttribute('data-locked')==='false',name+' normal unlocked 3D aim '+expected.slot);
  return p.piece;
 }
 const placed=[];
 async function confirm(expected,label){
  const preview=await valid(expected),before=await saved(a),count=await page.evaluate(()=>window.qaBuildReceipts.length);
  await primary.tap({timeout:30000});
  await page.waitForFunction(n=>window.qaBuildReceipts.length>n,count,{timeout:30000});
  const receipt=await page.evaluate(n=>window.qaBuildReceipts[n],count);
  check(receipt.ok===true,name+' authoritative '+label+' placement receipt',receipt);assert.ok(receipt.ok,JSON.stringify(receipt));
  const persisted=await until(async()=>{const v=await saved(a);return v.revision===before.revision+1?v:null;});
  const kit=kits[['foundation','wall','doorway','door','roof'].indexOf(expected.kind)];
  check((persisted.bag[kit]??0)===(before.bag[kit]??0)-1&&receipt.gearRevision===persisted.revision,name+' exactly one saved '+label+' kit debit');
  const remote=await until(()=>Array.from(observer.state.structures??[]).find(p=>p.id===receipt.structureId));
  const local=await until(async()=>(await snap()).slots.find(p=>p.id===receipt.structureId));
  check(local.slot===preview.slot&&local.ix===preview.ix&&local.iz===preview.iz&&Math.abs(local.y-preview.y)<1e-5&&local.edge===(preview.edge??""),name+' authoritative transform matches green preview '+label,local);
  check(remote.slot===local.slot&&Math.abs(remote.y-local.y)<1e-5&&remote.ownerId===a.character.id,name+' second client sees '+label+' transform');
  placed.push(local);
  // Wait for receipt, authoritative gear revision and replication to settle.
  await page.waitForFunction(rev=>window.qaStore.getState().characters.find(c=>c.id===window.qaStore.getState().characterId).drakGear.revision===rev&&!document.querySelector('.drak-build-status')?.textContent.includes('Waiting for saved placement'),persisted.revision,{timeout:30000});
  return local;
 }
 const [first,second,wall1,wall2,entry,door,roof]=fixture.pieces;
 await select(kits[0]);await aimPiece(first);await valid(first);await screenshot('01-green-sloped-foundation');
 // Cancel without spending, then retake the same site through camera control.
 await control('Cancel').tap({timeout:30000});await group.waitFor({state:'hidden'});check(JSON.stringify(await saved(a))===JSON.stringify(initial)&&await page.evaluate(()=>!window.qaBuildView.getBuildPreview()),name+' cancel spends nothing and clears ghost');
 await select(kits[0]);await aimPiece(first);await confirm(first,'foundation');
 await page.waitForFunction(()=>window.qaBuildView.getBuildPreview()?.valid===false,null,{timeout:30000});
 check(await primary.isDisabled()&&await status.getAttribute('data-reason')==='occupied',name+' occupied footprint red and disabled');await screenshot('02-red-occupied-foundation');
 const beforeReject=await saved(a),count=await page.evaluate(()=>window.qaBuildReceipts.length);
 // Negative protocol check ONLY: attempt the occupied slot with current
 // authoritative revision to prove server rejection cannot consume a kit.
 await page.evaluate(({first,rev})=>window.qaStore.getState().room.send('drakPlace',{placement:{kind:'foundation',ix:first.ix,iz:first.iz},gearRevision:rev,requestId:'qa-occupied-rejection'}),{first,rev:beforeReject.revision});
 await page.waitForFunction(n=>window.qaBuildReceipts.length>n,count,{timeout:30000});
 const rejection=await page.evaluate(n=>window.qaBuildReceipts[n],count);
 check(!rejection.ok&&rejection.reason==='occupied'&&JSON.stringify(await saved(a))===JSON.stringify(beforeReject),name+' server rejects occupied placement with no material loss',rejection);
 await aimPiece(second);await confirm(second,'snapped foundation');
 check(placed[0].y===placed[1].y&&Math.abs(placed[0].ix-placed[1].ix)+Math.abs(placed[0].iz-placed[1].iz)===1,name+' continuous adjacent foundations stay exactly level');
 await screenshot('03-aligned-foundations');
 await select(kits[1]);await aimPiece(wall1);
 // Explicitly exercise rotation, snap lock/unlock and distance without placing.
 const old=Number(await status.getAttribute('data-rotation'));
 await control('Rotate').tap({timeout:30000});await page.waitForFunction(n=>Number(document.querySelector('.drak-build-status')?.getAttribute('data-rotation'))===(n+1)%4,old);
 check(await status.getAttribute('data-rotation')===String((old+1)%4),name+' rotation changes selected edge');
 for(let i=0;i<3;i++)await control('Rotate').tap({timeout:30000});
 await valid(wall1);
 await control('Lock snap').tap({timeout:30000});await page.waitForFunction(()=>document.querySelector('.drak-build-status')?.getAttribute('data-locked')==='true');
 await control('Unlock snap').tap({timeout:30000});await page.waitForFunction(()=>document.querySelector('.drak-build-status')?.getAttribute('data-locked')==='false');
 check(true,name+' explicit lock/unlock retained (positive placements unlocked)');
 // Replicated-state damage/engagement projection, not claimed real server damage.
 const hp=(await snap()).hp;
 await page.evaluate(()=>{const s=window.qaStore.getState(),p=s.room.state.players.get(s.room.sessionId);p.hp=Math.max(1,p.hp-1);p.drakInCombat=true;});
 await page.waitForFunction(()=>document.querySelector('.drak-build-status')?.getAttribute('data-reason')==='unavailable');
 check(await mode.getAttribute('data-mode')==='construction'&&await group.count()===1&&await primary.isDisabled(),name+' damage/combat projection retains selected kit and pauses placement');
 await page.evaluate(hp=>{const s=window.qaStore.getState(),p=s.room.state.players.get(s.room.sessionId);p.hp=hp;p.drakInCombat=false;},hp);
 await aimPiece(wall1);await confirm(wall1,'wall');
 await aimPiece(wall2);await confirm(wall2,'opposite wall');
 await select(kits[2]);await aimPiece(entry);await confirm(entry,'doorway');
 await select(kits[3]);await aimPiece(door);await confirm(door,'door');
 await select(kits[4]);await aimPiece(roof);await confirm(roof,'supported ceiling-roof');
 await control('Cancel').tap({timeout:30000});await group.waitFor({state:'hidden'});
 check(placed.length===7&&placed[2].y===placed[3].y&&placed[5].supportId===placed[4].id&&placed[6].supportId===placed[0].id,name+' structural support IDs and alignment');
 // Turn to the finished structure using camera drag (no preview coordinates).
 await screenshot('04-completed-3d-structure');
 // Door protocol, walking and rendered Y use the real replicated room and normal native joystick.
 await page.evaluate(async()=>{window.qaHeading=(await import('/src/scene/drakHeading.ts')).drakHeading;window.qaDoorReceipts=[];window.qaStore.getState().room.onMessage('drakDoorResult',v=>window.qaDoorReceipts.push(v));});
 const modeDialog=page.getByRole('dialog',{name:'Choose gameplay mode'});await mode.tap({timeout:30000});await modeDialog.getByRole('button',{name:'Exploration',exact:true}).tap({timeout:30000});await modeDialog.getByRole('button',{name:'Confirm mode'}).tap({timeout:30000});await modeDialog.waitFor({state:'hidden'});
 async function pulseToward(target){
  const p=await snap(),dx=target.x-p.pos.x,dz=target.z-p.pos.z,d=Math.hypot(dx,dz);if(d<.4)return d;
  const heading=await page.evaluate(()=>window.qaHeading.degrees),yaw=-heading*Math.PI/180,c=Math.cos(yaw),t=Math.sin(yaw);
  const r=await page.locator('.virtual-joystick-base').boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2,rad=Math.min(42,r.height/2-5);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x+rad*(dx*c-dz*t)/d,y:y+rad*(dx*t+dz*c)/d}]});
  await sleep(Math.min(600,Math.max(100,d*180)));await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await sleep(180);return d;
 }
 async function walkTo(target){for(let i=0;i<45;i++){if(await pulseToward(target)<.4)return;}throw Error('walk failed '+JSON.stringify({target,actual:(await snap()).pos}));}
 async function doorChange(open){
  const id=placed[5].id,n=await page.evaluate(()=>window.qaDoorReceipts.length);
  await page.evaluate(({id,open})=>{const room=window.qaStore.getState().room,p=Array.from(room.state.structures).find(v=>v.id===id);room.send('drakDoor',{id,open,revision:p.revision});},{id,open});
  await page.waitForFunction(n=>window.qaDoorReceipts.length>n,n,{timeout:30000});
  const v=await page.evaluate(n=>window.qaDoorReceipts[n],n);assert.ok(v.ok,JSON.stringify(v));
  const peer=await until(()=>Array.from(observer.state.structures).find(p=>p.id===id&&p.doorOpen===open&&p.revision===v.revision));
  const db=new PrismaClient();try{const row=await db.drakStructure.findUniqueOrThrow({where:{id}});check(peer.doorOpen===open&&row.doorOpen===open&&row.revision===v.revision,name+' authoritative door '+(open?'open':'closed')+' replicated and saved',v);}finally{await db.$disconnect();}
 }
 const center=first.transform,next=second.transform,dx=(next.x-center.x)/4,dz=(next.z-center.z)/4;
 const sideX=-dz,sideZ=dx,sideSign=Math.sign((fixture.position.x-center.x)*sideX+(fixture.position.z-center.z)*sideZ)||1;
 const outside={x:entry.transform.x-dx*1.8,z:entry.transform.z-dz*1.8};
 await walkTo({x:center.x-dx*3.8+sideX*sideSign*3.3,z:center.z-dz*3.8+sideZ*sideSign*3.3});await walkTo(outside);
 await doorChange(false);for(let i=0;i<9;i++)await pulseToward(center);
 const blocked=(await snap()).pos,along=(blocked.x-entry.transform.x)*dx+(blocked.z-entry.transform.z)*dz;
 check(along<.15,name+' closed door prevents walking through doorway',{blocked,along});await screenshot('06-closed-door');
 await walkTo(outside);await doorChange(true);await walkTo(center);
 async function surfaceAt(target,expected,label){
  await page.waitForFunction(({target,expected})=>{const p=window.__drakQaVisualPosition;return p&&Math.hypot(p.x-target.x,p.z-target.z)<.65&&Math.abs(p.y-expected)<.08;},{target,expected},{timeout:30000});
  const p=await page.evaluate(()=>window.__drakQaVisualPosition);check(Math.abs(p.y-expected)<.08,name+' rendered feet '+label,p);await screenshot(label);
 }
 await surfaceAt(center,first.y,'07-first-foundation-walk');
 await walkTo(next);await surfaceAt(next,second.y,'08-adjacent-foundation-walk');
 const offDeck={x:next.x+dx*3,z:next.z+dz*3};await walkTo(offDeck);
 await page.waitForFunction(async()=>{const p=window.__drakQaVisualPosition;if(!p)return false;const {buildingSurfaceHeight}=await import('/src/scene/drakFoundationSurface.ts');return Math.abs(p.y-buildingSurfaceHeight(window.qaStore.getState().room,p.x,p.z))<.08;},null,{timeout:30000});
 const off=await page.evaluate(()=>window.__drakQaVisualPosition);check(Math.abs(off.y-drakTerrain.groundHeight('field',off.x,off.z))<.08,name+' rendered feet settle to terrain after leaving deck',off);await screenshot('09-off-foundation');
 await cdp.detach();
 const final=await saved(a);
 check(final.revision===initial.revision+7&&final.bag[kits[0]]===1&&kits.slice(1).every(k=>!final.bag[k]),name+' seven explicit placements, exact final saved inventory');
 const rowsDb=new PrismaClient();try{const rows=await rowsDb.drakStructure.findMany({where:{ownerId:a.character.id}});check(rows.length===7&&placed.every(p=>rows.some(r=>r.id===p.id&&r.slot===p.slot&&Math.abs(r.y-p.y)<1e-5)),name+' seven persisted database rows match client and observer');}finally{await rowsDb.$disconnect();}
 const previous=(await snap()).session;
 await page.evaluate(async()=>{await window.qaStore.getState().room.leave();});
 await page.reload({waitUntil:'domcontentloaded'});
 await page.evaluate(async ({a,final})=>{const {useStore}=await import('/src/store.ts');useStore.getState().setAuth(a.token,a.username,[{...a.character,drakGear:final}]);useStore.getState().dismissHint('tutorial-finger-done');localStorage.setItem('onboarded:'+a.character.name,'1');useStore.setState({characterId:a.character.id,viewMode:'3d'});window.qaStore=useStore;},{a,final});
 await page.locator('canvas[data-engine]').waitFor({timeout:60000});
 await page.waitForFunction(ids=>{const r=window.qaStore.getState().room;return r&&ids.every(id=>Array.from(r.state.structures).some(p=>p.id===id));},placed.map(p=>p.id),{timeout:60000});
 const rejoined=await page.evaluate(()=>{const s=window.qaStore.getState();return {session:s.room.sessionId,view:s.viewMode,rows:Array.from(s.room.state.structures).map(p=>({id:p.id,slot:p.slot,y:p.y}))};});
 check(previous!==rejoined.session&&rejoined.view==='3d'&&placed.every(p=>rejoined.rows.some(v=>v.id===p.id&&v.slot===p.slot&&Math.abs(v.y-p.y)<1e-5)),name+' authenticated fresh 3D reconnect retains structures',rejoined);
 check(JSON.stringify(await saved(a))===JSON.stringify(final),name+' reconnect retains exact saved gear');
 await screenshot('05-reconnected-3d-structure');
 }finally{await observer.leave().catch(()=>{});}
}
