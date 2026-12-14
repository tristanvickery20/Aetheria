// Real authenticated clients against a disposable local production-mode server.
// Only initial fixture inventory and position are seeded; all feed operations
// go through the ordinary room message, real persistence and replication.
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {createRequire} from "node:module";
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
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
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
  throw Error("Could not reach chicken "+id);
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
 const roomId=peer.roomId;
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
 const ar=receiver(owner);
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
 await leave(peer,owner);
 const bg=await seed(b,{x:settled.pos.x,z:settled.pos.z});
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
 console.log("[PASS] real feeding, digestion, stale/replay rejection, competing owner exclusion, preserved gear, peer despawn and saved roster after reconnect/logout");
}
try{await main();}catch(e){console.error(e);process.exitCode=1;}
finally{for(const r of rooms)try{await r.leave();}catch{}await db.$disconnect();}
process.exit(process.exitCode??0);
