// Real authenticated clients against a disposable local production-mode server.
// Only initial fixture inventory and position are seeded; all feed operations
// go through the ordinary room message, real persistence and replication.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {createRequire} from "node:module";
import {spawn} from "node:child_process";
import {fileURLToPath} from "node:url";
import {Client} from "colyseus.js";
import {MONSTERS,DRAK_TAME_FEED_MS,DRAK_TAME_REACH} from "@game/shared";

const HTTP="http://127.0.0.1:2567", WS="ws://127.0.0.1:2567";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const rooms=new Set(),tag=randomBytes(4).toString("hex");
const password="TameA9"+randomBytes(12).toString("hex");
const requireServer=createRequire(new URL("../server/package.json",import.meta.url));
const {PrismaClient}=requireServer("@prisma/client");
assert.equal(process.env.DRAK_CI_SMOKE,"1");
assert.ok(process.env.DATABASE_URL?.includes("127.0.0.1:5432/drak_ci?"),"disposable database required");
assert.ok(process.env.DRAK_PREVIEW_INVITE,"invite required");
const db=new PrismaClient();
const fixture=process.env.DRAK_TAME_FIXTURE??"chicken";
assert.ok(fixture==="chicken"||fixture==="wolf");
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const managed=process.env.DRAK_TAME_MANAGED_SERVER==="1";
let server=null;
async function startServer(){
 assert.ok(managed&&process.env.DRAK_CI_SMOKE==="1");
 server=spawn(process.execPath,[fileURLToPath(new URL("../server/drak-taming-ci-server.mjs",import.meta.url))],{stdio:"inherit",env:process.env});
 server.on("error",e=>console.error("[CI server spawn]",e));
 await waitFor("new server health",async()=>{
  if(server.exitCode!==null||server.signalCode!==null)throw Error("server exited during startup");
  try{return (await fetch(HTTP+"/health",{signal:AbortSignal.timeout(1000)})).ok;}catch{return false;}
 },20000);
}
async function stopServer(){
 const p=server;server=null;
 if(!p||p.exitCode!==null||p.signalCode!==null)return;
 const done=new Promise(resolve=>p.once("exit",resolve));
 p.kill("SIGKILL");await done;
}
async function crashRestart(){
 assert.ok(managed,"restart requires disposable managed server");
 rooms.clear(); // sockets belonged to the process being killed, not new rooms
 await stopServer();await startServer();
}
async function checkCompletedLife(a,id,petId,food,quantity){
 const saved=await row(a),pets=JSON.parse(saved.petsJson);
 assert.equal(pets.length,1);assert.equal(pets[0].id,petId);
 assert.equal(JSON.parse(saved.drakGearJson).bag[food],quantity);
 const life=await db.drakTamingSpawn.findUniqueOrThrow({where:{id}});
 assert.equal(life.consumed,true);assert.equal(life.stateJson,null);
}
async function verifyRestoredLife(owner,peer,id,kind,subdued=false){
 await waitFor("same durable creature on both restarted clients",()=>owner.state.monsters.has(id)&&peer.state.monsters.has(id));
 const m=owner.state.monsters.get(id);
 assert.equal(m.kind,kind);
 if(subdued)assert.ok(m.drakSubdued&&m.drakTameProgress>0);
 assert.equal(Array.from(owner.state.monsters.values()).filter(x=>x.kind===kind&&Math.hypot(x.pos.x,x.pos.z)<12&&!x.dead).length,1,"restoration must not clone the authored animal");
}
// Joining resolves before the first Colyseus schema patch arrives.
const self=r=>r.state?.players?.get(r.sessionId);
async function waitFor(label,predicate,ms=12000){
 const until=Date.now()+ms;
 while(Date.now()<until){const v=await predicate();if(v)return v;await sleep(80);}
 throw Error("Timed out: "+label);
}
async function post(path,body,token){
 const r=await fetch(HTTP+path,{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
 assert.ok(r.ok,path+" HTTP "+r.status);return r.json();
}
async function account(suffix){
 const name="tame_"+tag+suffix;
 const a=await post("/api/auth/register",{username:name,password,inviteCode:process.env.DRAK_PREVIEW_INVITE});
 const c=await post("/api/auth/characters",{name,job:"fighter",appearance:{race:"elf"}},a.token);
 return {token:a.token,id:c.character.id};
}
async function connect(a,id){
 const c=new Client(WS),opts={token:a.token,characterId:a.id,mapId:"field"};
 const r=id?await c.joinById(id,opts):await c.joinOrCreate("world",opts);
 rooms.add(r);await waitFor("initial world state and own player",()=>r.state?.monsters&&self(r));return r;
}
async function leave(r,peer){
 const sid=r.sessionId;await r.leave();rooms.delete(r);
 if(peer)await waitFor("disconnected player removed",()=>!peer.state.players.has(sid));
}
async function row(a){return db.character.findUniqueOrThrow({where:{id:a.id}});}
async function seed(a,position){
 const current=await row(a),gear=JSON.parse(current.drakGearJson);
 const next={...gear,preferredWeapon:gear.slots.main_hand,bag:{...gear.bag,berry:5}};
 await db.character.update({where:{id:a.id},data:{posX:position.x,posZ:position.z,hp:current.maxHp,drakGearJson:JSON.stringify(next)}});
 return next;
}
const seqs=new WeakMap();
function input(r,mx,mz){
 const seq=(seqs.get(r)??0)+1;seqs.set(r,seq);
 r.send("input",{mx,mz,rotY:0,seq});
}
async function approach(r,id){
 const until=Date.now()+15000;
 try{
  while(Date.now()<until){
   const p=self(r),m=r.state.monsters.get(id);
   assert.ok(p&&!p.dead&&m&&!m.dead,"player or animal died while approaching");
   const d=dist(p.pos,m.pos);
   if(d<1.6){input(r,0,0);await sleep(150);if(dist(self(r).pos,r.state.monsters.get(id).pos)<DRAK_TAME_REACH)return;}
   else {input(r,(m.pos.x-p.pos.x)/d,(m.pos.z-p.pos.z)/d);await sleep(100);}
  }
  throw Error("Could not reach animal "+id);
 }finally{input(r,0,0);}
}
function receiver(r){
 const results=[];r.onMessage("drakTameResult",m=>results.push(m));return results;
}
async function feed(r,results,id,revision){
 const before=results.length;r.send("feedAnimal",{monsterId:id,gearRevision:revision});
 const receipt=await waitFor("feed result",()=>results.length>before?results[before]:null);
 const p=self(r),m=r.state.monsters.get(id);
 console.log("[tame receipt]",JSON.stringify({receipt,actor:{hp:p?.hp,dead:p?.dead,combat:p?.drakInCombat,position:p?.pos},target:m?{hp:m.hp,dead:m.dead,position:m.pos}:null}));
 return receipt;
}
async function firstFeed(r,results,id,revision){
 // The animal may take one ordinary wander step before the first feed.
 // Retry only explicitly rejected range/visibility attempts, never a debit.
 for(let i=0;i<5;i++){
  await approach(r,id);
  const receipt=await feed(r,results,id,revision);
  if(receipt.ok)return receipt;
  if(!["range","unavailable"].includes(receipt.reason))throw Error("Unexpected first feed rejection: "+JSON.stringify(receipt));
  await sleep(1100);
 }
 throw Error("Initial feed never reached live eligibility");
}
async function main(){
 const a=await account("a"),b=await account("b");
 let peer=await connect(b);
 let roomId=peer.roomId;
 let lastCandidates=[];
 const target=await waitFor("authored chicken",()=>{
  const ms=Array.from(peer.state.monsters.values()).filter(m=>!m.dead);
  const safe=ms.filter(m=>m.kind==="chicken"&&m.hp===m.maxHp)
   .map(m=>({m,margin:Math.min(200,...ms.filter(h=>MONSTERS[h.kind]?.aggroRange>0).map(h=>dist(h.pos,m.pos)-MONSTERS[h.kind].aggroRange))}))
   .sort((a,b)=>b.margin-a.margin);
  lastCandidates=safe.map(({m,margin})=>({id:m.id,x:m.pos.x,z:m.pos.z,margin}));
  // Authored chickens have roughly 0–5m of clearance beyond actual hostile
  // aggro, not 12m. Select the safest eligible live animal rather than
  // requiring a buffer this map does not provide.
  return safe[0]?.margin>1.5?safe[0].m:null;
 }).catch(e=>{console.error("[taming animal selection]",JSON.stringify(lastCandidates));throw e;});
 const id=target.id,initial={x:target.pos.x,z:target.pos.z};
 assert.ok(Math.hypot(initial.x,initial.z)<12,"expected isolated village fixture chicken");
 const ag=await seed(a,initial);
 let owner=await connect(a,roomId);
 await waitFor("peer observes owner",()=>peer.state.players.has(owner.sessionId));
 let ar=receiver(owner);
 const first=await firstFeed(owner,ar,id,ag.revision);
 assert.equal(first.ok,true);assert.ok(Math.abs(first.progress-1/3)<1e-6);assert.equal(first.petId,null);
 let saved=await row(a),gear=JSON.parse(saved.drakGearJson);
 assert.equal(gear.bag.berry,4);assert.equal(gear.preferredWeapon,ag.preferredWeapon);assert.equal(saved.petsJson,"[]");
 const settled=owner.state.monsters.get(id);
 assert.ok(settled&&!settled.dead);
 const rapid=await feed(owner,ar,id,first.gearRevision);assert.deepEqual(rapid,{ok:false,monsterId:id,reason:"digesting"});
 // Isolate replay validation from the intentional two-requests-per-second gate.
 await sleep(1100);
 const stale=await feed(owner,ar,id,ag.revision);assert.deepEqual(stale,{ok:false,monsterId:id,reason:"stale"});
 if(managed){
  const life=await db.drakTamingSpawn.findUniqueOrThrow({where:{id}});
  assert.equal(JSON.parse(life.stateJson).attempt.feeds,1);
  // A second explicit field creation must fail while the first owns the
  // persistent field, even though it uses a different authenticated account.
  const third=await account("c");
  await assert.rejects(new Client(WS).create("world",{token:third.token,characterId:third.id,mapId:"field"}));
  assert.ok(owner.state.monsters.has(id)&&peer.state.monsters.has(id));
  console.log("[PASS] second field room rejected by durable lease");
  await crashRestart();
  owner=await connect(a);roomId=owner.roomId;peer=await connect(b,roomId);ar=receiver(owner);
  await verifyRestoredLife(owner,peer,id,"chicken");
  assert.equal(JSON.parse((await row(a)).drakGearJson).bag.berry,4);
  assert.equal((await row(a)).petsJson,"[]");
 }
 await leave(peer,owner);
 const restoredPos=owner.state.monsters.get(id).pos;
 const bg=await seed(b,{x:restoredPos.x,z:restoredPos.z});
 peer=await connect(b,roomId);
 const br=receiver(peer);
 await approach(peer,id);
 const denied=await feed(peer,br,id,bg.revision);
 assert.deepEqual(denied,{ok:false,monsterId:id,reason:"busy"});
 assert.equal(JSON.parse((await row(b)).drakGearJson).bag.berry,5);
 await sleep(DRAK_TAME_FEED_MS+150);
 await approach(owner,id);
 const second=await feed(owner,ar,id,first.gearRevision);
 assert.equal(second.ok,true);assert.ok(Math.abs(second.progress-2/3)<1e-6);
 await sleep(DRAK_TAME_FEED_MS+150);
 await approach(owner,id);
 const last=await feed(owner,ar,id,second.gearRevision);
 assert.equal(last.ok,true,JSON.stringify(last));assert.equal(last.progress,1);assert.ok(last.petId);
 await waitFor("exact animal removed for both peers",()=>!owner.state.monsters.has(id)&&!peer.state.monsters.has(id));
 saved=await row(a);gear=JSON.parse(saved.drakGearJson);
 const pets=JSON.parse(saved.petsJson);
 assert.equal(gear.bag.berry,2);assert.equal(gear.revision,ag.revision+3);
 assert.equal(gear.preferredWeapon,ag.preferredWeapon);
 assert.equal(pets.length,1);assert.equal(pets[0].id,last.petId);assert.equal(pets[0].kind,"chicken");
 assert.equal((await row(b)).petsJson,"[]");
 assert.equal((await feed(owner,ar,id,last.gearRevision)).ok,false);
 assert.equal((await feed(peer,br,id,bg.revision)).ok,false);
 await leave(owner,peer);
 owner=await connect(a,roomId);
 await waitFor("ownership restored after reconnect",()=>JSON.parse(self(owner)?.petsJson??"[]").some(p=>p.id===last.petId));
 assert.deepEqual(JSON.parse((await row(a)).petsJson),pets);
 assert.equal(JSON.parse((await row(a)).drakGearJson).bag.berry,2);
 // Existing legacy breed/release cannot mutate the migrated roster.
 owner.send("releasePet",{petId:last.petId});
 await sleep(250);
 assert.deepEqual(JSON.parse(self(owner).petsJson),pets);
 await leave(owner,peer);
 assert.deepEqual(JSON.parse((await row(a)).petsJson),pets);
 if(managed){
  await checkCompletedLife(a,id,last.petId,"berry",2);
  await crashRestart();owner=await connect(a);peer=await connect(b,owner.roomId);
  assert.equal(owner.state.monsters.has(id),false);assert.equal(peer.state.monsters.has(id),false);
  await waitFor("completed chicken ownership survives process restart",()=>JSON.parse(self(owner)?.petsJson??"[]").some(p=>p.id===last.petId));
  await checkCompletedLife(a,id,last.petId,"berry",2);
  assert.equal((await feed(owner,receiver(owner),id,last.gearRevision)).ok,false);
  console.log("[PASS] chicken partial claim and completed ownership survive real process restart");
 }
 console.log("[PASS] real feeding, digestion, stale/replay rejection, competing owner exclusion, preserved gear, peer despawn and saved roster after reconnect/logout");
}

async function seedWolf(a,position){
 const current=await row(a),gear=JSON.parse(current.drakGearJson);
 // Valid disposable Fighter equipment and XP, not modified combat rolls.
 // Join reconciliation remains responsible for level and actual health.
 const next={...gear,grip:"one",preferredWeapon:"warhammer",slots:{...gear.slots,main_hand:"warhammer",off_hand:"shield",chest:"plate"},bag:{...gear.bag,wolf_meat:5}};
 await db.character.update({where:{id:a.id},data:{exp:2700,posX:position.x,posZ:position.z,hp:current.maxHp,drakGearJson:JSON.stringify(next)}});
 return next;
}
async function wolfMain(){
 const a=await account("a"),b=await account("b");
 const ag=await seedWolf(a,{x:1,z:0});
 const bg=await seedWolf(b,{x:15,z:0});
 let owner=await connect(a);
 let roomId=owner.roomId;
 let peer=await connect(b,roomId);
 await waitFor("both Fighter clients ready",()=>self(owner)?.drakRulesLevel===4&&self(peer)?.drakRulesLevel===4&&peer.state.players.has(owner.sessionId));
 const target=await waitFor("real fixture wolf",()=>Array.from(owner.state.monsters.values()).find(m=>m.kind==="wolf"&&!m.dead&&Math.hypot(m.pos.x,m.pos.z)<12));
 const id=target.id,initialHp=target.hp,initialExp=self(owner).exp;
 let ar=receiver(owner);const subdue=[],combat=[];
 owner.onMessage("drakSubdueResult",m=>subdue.push(m));
 owner.onMessage("drakCombatFeedback",m=>combat.push(m));
 const awake=await feed(owner,ar,id,ag.revision);
 assert.equal(awake.ok,false);assert.equal(awake.reason,"awake");
 assert.equal(JSON.parse((await row(a)).drakGearJson).bag.wolf_meat,5);
 let checkedRecovery=false;
 async function knockOut(){
  for(let i=0;i<20;i++){
   await approach(owner,id);
   const n=subdue.length;
   owner.send("drakSubdue",{monsterId:id});
   const receipt=await waitFor("nonlethal action result",()=>subdue[n]);
   console.log("[wolf strike]",JSON.stringify(receipt));
   if(!receipt.ok){
    assert.ok(["action_recovering","range","line_of_sight","busy","draw_weapon"].includes(receipt.reason),JSON.stringify(receipt));
    await sleep(1400);continue;
   }
   assert.ok(Number.isInteger(receipt.natural)&&receipt.natural>=1&&receipt.natural<=20);
   assert.equal(owner.state.monsters.get(id).hp,initialHp,"nonlethal attack must preserve HP");
   if(!checkedRecovery){
    const before=combat.length;
    owner.send("attack",{targetId:id});
    await waitFor("ordinary attack shares subdue recovery",()=>combat.slice(before).some(m=>m.reason==="action_recovering"));
    checkedRecovery=true;
   }
   if(receipt.subdued){
    await waitFor("peer sees unconscious wolf",()=>owner.state.monsters.get(id)?.drakSubdued&&peer.state.monsters.get(id)?.drakSubdued&&!self(owner).drakInCombat);
    assert.equal(owner.state.monsters.get(id).hp,initialHp);
    assert.equal(self(owner).exp,initialExp);
    assert.equal(self(owner).drakOffHandUntil,0);
    return;
   }
   await sleep(1400);
  }
  throw Error("Wolf did not become unconscious after twenty real attack attempts");
 }
 await knockOut();
 const first=await feed(owner,ar,id,ag.revision);
 assert.equal(first.ok,true,JSON.stringify(first));assert.equal(first.petId,null);
 assert.ok(first.progress>0&&first.progress<1);
 assert.equal(JSON.parse((await row(a)).drakGearJson).bag.wolf_meat,4);
 await waitFor("peer sees first feed affinity",()=>peer.state.monsters.get(id)?.drakTameProgress>0);
 // Let the donor's actual real-time torpor drain wake the animal. No clock
 // override, forced state or artificial time acceleration.
 await waitFor("wolf wakes and loses affinity",()=>{const m=owner.state.monsters.get(id);return m&&!m.drakSubdued&&m.drakTameProgress===0;},48000);
 const woke=await feed(owner,ar,id,first.gearRevision);
 assert.deepEqual(woke,{ok:false,monsterId:id,reason:"awake"});
 assert.equal(JSON.parse((await row(a)).drakGearJson).bag.wolf_meat,4);
 await knockOut();
 // Bring second owner into reach only once the wolf is unconscious.
 const pos=owner.state.monsters.get(id).pos;
 await leave(peer,owner);
 const peerGear=await seedWolf(b,{x:pos.x,z:pos.z});
 peer=await connect(b,roomId);
 const br=receiver(peer);
 await approach(peer,id);
 assert.deepEqual(await feed(peer,br,id,peerGear.revision),{ok:false,monsterId:id,reason:"busy"});
 assert.equal(JSON.parse((await row(b)).drakGearJson).bag.wolf_meat,5);
 const beforePos={...owner.state.monsters.get(id).pos};
 let beforeHP=self(owner).hp;
 let revision=first.gearRevision,last;
 for(let i=0;i<3;i++){
  await approach(owner,id);
  last=await feed(owner,ar,id,revision);
  assert.equal(last.ok,true,JSON.stringify(last));revision=last.gearRevision;
  if(i<2){
   assert.equal(last.petId,null);
   assert.ok(last.progress>0&&last.progress<1);
   if(i===0){
    assert.deepEqual(await feed(owner,ar,id,revision),{ok:false,monsterId:id,reason:"digesting"});
    if(managed){
     const life=await db.drakTamingSpawn.findUniqueOrThrow({where:{id}});
     assert.ok(JSON.parse(life.stateJson).wolf.affinity>0);
     await crashRestart();owner=await connect(a);roomId=owner.roomId;peer=await connect(b,roomId);ar=receiver(owner);
     await verifyRestoredLife(owner,peer,id,"wolf",true);
     beforeHP=self(owner).hp;
     assert.equal(JSON.parse((await row(a)).drakGearJson).bag.wolf_meat,3);
     assert.equal((await row(a)).petsJson,"[]");
     await approach(peer,id);
     assert.deepEqual(await feed(peer,receiver(peer),id,peerGear.revision),{ok:false,monsterId:id,reason:"busy"});
     assert.equal(JSON.parse((await row(b)).drakGearJson).bag.wolf_meat,5);
    }
   }
   await sleep(DRAK_TAME_FEED_MS+250);
   assert.equal(self(owner).hp,beforeHP,"unconscious wolf must not attack");
   assert.ok(dist(owner.state.monsters.get(id).pos,beforePos)<.01,"unconscious wolf must not wander");
  }
 }
 assert.equal(last.progress,1);assert.ok(last.petId);
 await waitFor("both peers see exact wolf removed",()=>!owner.state.monsters.has(id)&&!peer.state.monsters.has(id));
 const saved=await row(a),gear=JSON.parse(saved.drakGearJson),pets=JSON.parse(saved.petsJson);
 assert.equal(gear.revision,ag.revision+4);assert.equal(gear.bag.wolf_meat,1);
 assert.equal(gear.preferredWeapon,ag.preferredWeapon);assert.equal(saved.exp,initialExp);
 assert.equal(pets.length,1);assert.equal(pets[0].id,last.petId);assert.equal(pets[0].kind,"wolf");
 assert.equal((await row(b)).petsJson,"[]");
 assert.equal((await feed(owner,ar,id,revision)).ok,false);
 await leave(owner,peer);owner=await connect(a,roomId);
 await waitFor("wolf ownership reconnect",()=>JSON.parse(self(owner)?.petsJson??"[]").some(p=>p.id===last.petId));
 assert.deepEqual(JSON.parse((await row(a)).petsJson),pets);
 assert.equal(JSON.parse((await row(a)).drakGearJson).bag.wolf_meat,1);
 await leave(owner,peer);
 if(managed){
  await checkCompletedLife(a,id,last.petId,"wolf_meat",1);
  await crashRestart();owner=await connect(a);peer=await connect(b,owner.roomId);
  assert.equal(owner.state.monsters.has(id),false);assert.equal(peer.state.monsters.has(id),false);
  await waitFor("completed wolf ownership survives process restart",()=>JSON.parse(self(owner)?.petsJson??"[]").some(p=>p.id===last.petId));
  await checkCompletedLife(a,id,last.petId,"wolf_meat",1);
  assert.equal((await feed(owner,receiver(owner),id,revision)).ok,false);
  console.log("[PASS] wolf partial affinity and completed ownership survive real process restart");
 }
 console.log("[PASS] real D20 nonlethal combat, shared recovery, unconscious behavior, waking/affinity reset, exclusive feed, atomic wolf ownership and reconnect");
}

async function rangeMain(){
 assert.equal(fixture,"chicken");
 const a=await account("range"),b=await account("peer");
 const peer=await connect(b);
 const m=await waitFor("living chicken",()=>Array.from(peer.state.monsters.values()).find(m=>m.kind==="chicken"&&!m.dead));
 const id=m.id,initial={x:m.pos.x,z:m.pos.z};
 const gear=await seed(a,{x:initial.x,z:initial.z+35});
 let owner=await connect(a,peer.roomId),receipts=receiver(owner);
 const before=await row(a),distance=dist(self(owner).pos,owner.state.monsters.get(id).pos);
 assert.ok(distance>24,"exercise range before LOS maximum");
 const rejected=await feed(owner,receipts,id,gear.revision);
 assert.equal(rejected.ok,false);assert.equal(rejected.reason,"range");assert.equal(rejected.monsterId,id);
 assert.ok(Number.isFinite(rejected.distance)&&rejected.distance>DRAK_TAME_REACH&&Math.abs(rejected.distance-distance)<2,"authoritative rejection distance");
 const after=await row(a);assert.equal(after.drakGearJson,before.drakGearJson);assert.equal(after.petsJson,before.petsJson);
 console.log(JSON.stringify({check:"authoritative range rejection precedes LOS and reports actual distance",pass:true,distance:rejected.distance}));
 console.log(JSON.stringify({check:"rejected feed changes neither inventory nor ownership",pass:true}));
 await leave(owner,peer);
 const target=peer.state.monsters.get(id);
 const nearGear=await seed(a,{x:target.pos.x,z:target.pos.z});
 owner=await connect(a,peer.roomId);receipts=receiver(owner);
 const nearBefore=await row(a);
 let stale;
 for(let i=0;i<5;i++){
  await approach(owner,id);
  stale=await feed(owner,receipts,id,nearGear.revision+1);
  if(stale.reason==="stale")break;
  assert.ok(["range","line_of_sight"].includes(stale.reason),JSON.stringify(stale));await sleep(1100);
 }
 assert.deepEqual(stale,{ok:false,monsterId:id,reason:"stale"});
 const nearAfter=await row(a);assert.equal(nearAfter.drakGearJson,nearBefore.drakGearJson);assert.equal(nearAfter.petsJson,nearBefore.petsJson);
 console.log(JSON.stringify({check:"unrelated stale failure preserves original exact receipt and no debit",pass:true}));
}
try{if(managed)await startServer();if(process.env.DRAK_TAME_RANGE_ONLY==="1")await rangeMain();else if(fixture==="wolf")await wolfMain();else await main();}catch(e){console.error(e);process.exitCode=1;}
finally{for(const r of rooms)try{await r.leave();}catch{}await stopServer();await db.$disconnect();}
process.exit(process.exitCode??0);
