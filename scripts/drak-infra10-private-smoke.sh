# Run ONLY in the paid production service's existing Dashboard Shell while
# maintenance mode is enabled. Creates one disposable test account/character.
# Never prints a connection string, invite, password, token or real player name.
cd /opt/render/project/src/packages/client || exit 1
node --input-type=module <<'DRAK_INFRA10'
import assert from "node:assert/strict";
import {randomBytes} from "node:crypto";
import {createRequire} from "node:module";
import {Client} from "colyseus.js";
const require=createRequire(process.cwd()+"/../server/package.json");
const {PrismaClient}=require("@prisma/client");
let phase="guard",db,room,timer;
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const headers={"X-Forwarded-Proto":"https","Content-Type":"application/json"};
const port=process.env.PORT||"10000";
const base="http://127.0.0.1:"+port;
const ws="ws://127.0.0.1:"+port;
const stamp=()=>new Date().toISOString();
async function req(path,body,token){
  const r=await fetch(base+path,{method:body===undefined?"GET":"POST",headers:{...headers,...(token?{Authorization:"Bearer "+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error("HTTP "+r.status);
  return r.json();
}
async function waitFor(fn){const end=Date.now()+15000;while(Date.now()<end){if(fn())return;await sleep(100);}throw Error("state timeout");}
function visual(r){try{return JSON.parse(r.state.players.get(r.sessionId)?.drakVisualGearJson??"");}catch{return null;}}
async function connect(token,id){
  const r=await new Client(ws,{headers}).joinOrCreate("world",{token,characterId:id,mapId:"field"});
  room=r;
  for(const k of ["dailyReward","questUpdate","mail:unreadCount","drakPrivateGear","drakRestFeedback","combatEvent","fishing","damage","drakCombatFeedback"])r.onMessage(k,()=>{});
  await waitFor(()=>r.state?.players?.get(r.sessionId));
  return r;
}
try{
  assert.equal(process.env.RENDER_SERVICE_ID,"srv-dcc0jncipgvc738i6tjg");
  assert.equal(process.env.RENDER_GIT_COMMIT,"6fe7c8aa72bd0f154110a73184d50edb23fcaa89");
  assert.equal(process.env.NODE_ENV,"production");
  const url=new URL(process.env.DATABASE_URL);
  assert.equal(url.hostname,"ep-tiny-dust-bdnsxdgk.c-8.us-east-2.aws.neon.tech");
  assert.equal(url.pathname,"/drak");assert.ok(["require","verify-full"].includes(url.searchParams.get("sslmode")));
  assert.ok(process.env.REDIS_URL&&process.env.DRAK_PREVIEW_INVITE);
  timer=setTimeout(()=>{console.log("INFRA10 FAIL: timeout");process.exit(1);},120000);
  db=new PrismaClient();
  phase="baseline read-only verification";
  const ledger=await db.$queryRaw`SELECT count(*)::int AS n,count(*) FILTER (WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL)::int AS completed FROM "_prisma_migrations"`;
  assert.equal(ledger[0].n,14);assert.equal(ledger[0].completed,14);
  const existing=await db.character.findMany({orderBy:{id:"asc"}});
  assert.equal(existing.length,3);
  const usersBefore=await db.user.findMany({orderBy:{id:"asc"}});
  assert.equal(usersBefore.length,2);
  const existingIds=existing.map(x=>x.id);
  const before=JSON.stringify(existing);
  await req("/health");
  console.log(JSON.stringify({infra10:"prewrite",at:stamp(),originalCharacters:existing.length,migrations:14}));
  phase="register disposable account";
  const name="qa10_"+randomBytes(4).toString("hex"),password="TestA9!"+randomBytes(16).toString("hex");
  console.log(JSON.stringify({infra10:"first_possible_write",at:stamp()}));
  const reg=await req("/api/auth/register",{username:name,password,inviteCode:process.env.DRAK_PREVIEW_INVITE});assert.ok(reg.token);
  const created=await req("/api/auth/characters",{name,job:"fighter",appearance:{race:"elf"}},reg.token);
  const id=created.character.id;assert.ok(id);
  phase="authenticated login";
  const login=await req("/api/auth/login",{username:name,password});assert.ok(login.token);assert.ok(login.characters.some(c=>c.id===id));
  phase="join and equipment update";
  const r=await connect(login.token,id);
  phase="movement and authoritative field lease";
  const me=()=>r.state.players.get(r.sessionId);
  const start={x:me().pos.x,z:me().pos.z};
  let seq=0;
  try{
    for(let j=0;j<8;j++){r.send("input",{mx:0,mz:1,rotY:0,seq:++seq});await sleep(100);}
  }finally{r.send("input",{mx:0,mz:0,rotY:0,seq:++seq});}
  await waitFor(()=>Math.hypot(me().pos.x-start.x,me().pos.z-start.z)>0.1);
  const lease=await db.$queryRaw`SELECT count(*)::int AS n FROM "DrakFieldLease" WHERE id='field' AND "expiresAt">clock_timestamp()`;
  assert.equal(lease[0].n,1);
  phase="latency and tick probe";
  const replies=[];r.onMessage("drakPerfReply",x=>replies.push(x));
  const rtts=[];
  for(let j=0;j<3;j++){
    const sent=performance.now();r.send("drakPerfProbe",j);
    await waitFor(()=>replies.some(x=>x.seq===j));rtts.push(+(performance.now()-sent).toFixed(2));
    if(j<2)await sleep(1100);
  }
  const sqlMs=[];
  for(let j=0;j<5;j++){const sent=performance.now();await db.$queryRaw`SELECT 1`;sqlMs.push(+(performance.now()-sent).toFixed(2));}
  console.log(JSON.stringify({infra10:"perf",at:stamp(),loopbackRttMs:rtts,sqlMs,tick:replies.at(-1)?.tick,gap:replies.at(-1)?.gap,activeFieldLease:true}));
  phase="equipment update";
  const path="/api/auth/characters/"+id+"/drak-gear";
  const initial=(await req(path,undefined,login.token)).gear;assert.equal(initial.slots.off_hand,"shield");
  const changed=(await req(path,{revision:initial.revision,command:{kind:"unequip",slot:"off_hand"}},login.token)).gear;
  assert.equal(changed.bag.shield,1);assert.ok(!changed.slots.off_hand);
  await waitFor(()=>visual(r)?.revision===changed.revision);
  await r.leave();room=undefined;
  phase="fresh login and reconnect";
  const again=await req("/api/auth/login",{username:name,password});
  assert.ok(again.token);
  assert.deepEqual(again.characters.find(c=>c.id===id)?.drakGear,changed);
  const rejoined=await connect(again.token,id);
  await waitFor(()=>visual(rejoined)?.revision===changed.revision);
  assert.ok(!visual(rejoined).slots.off_hand);
  await rejoined.leave();room=undefined;
  phase="durable database and original characters";
  const saved=await db.character.findUnique({where:{id}});
  assert.ok(saved);
  const actual=typeof saved.drakGearJson==="string"?JSON.parse(saved.drakGearJson):saved.drakGearJson;
  assert.deepEqual(actual,changed);
  const originals=await db.character.findMany({where:{id:{in:existingIds}},orderBy:{id:"asc"}});
  assert.equal(JSON.stringify(originals),before);
  const usersAfter=await db.user.findMany({where:{id:{in:usersBefore.map(x=>x.id)}},orderBy:{id:"asc"}});
  assert.equal(JSON.stringify(usersAfter),JSON.stringify(usersBefore));
  console.log(JSON.stringify({infra10:"PASS",at:stamp(),login:true,movement:true,fieldLease:true,gearMutation:true,reconnect:true,dbGearMatched:true,originalCharactersUnchanged:existing.length,originalAccountsUnchanged:usersBefore.length,disposableCharacterRetained:true}));
}catch(e){console.log("INFRA10 FAIL: "+phase+" ("+e.name+( /^HTTP [0-9]+$/.test(e.message)?": "+e.message:"")+")");process.exitCode=1;}
finally{if(room)try{await room.leave();}catch{}if(db)await db.$disconnect();clearTimeout(timer);}
DRAK_INFRA10
