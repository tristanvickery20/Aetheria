// INFRA-03: focused Render-hosted latency and game restart probe.
// Never run against production. Synthetic accounts only.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";
import { Client } from "colyseus.js";
const { PrismaClient } = createRequire(new URL("../server/package.json",import.meta.url))("@prisma/client");
const HTTP="http://127.0.0.1:2567",WS="ws://127.0.0.1:2567";
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const tag=randomBytes(5).toString("hex"),password="TestA9"+randomBytes(14).toString("hex");
let phase="isolation guard",server;
const rooms=new Set();
function guard(){
  // Report failed check names only; never print connection URLs or secrets.
  function check(ok,label){if(!ok){phase="isolation guard: "+label;throw Error("guard");}}
  check(process.env.DRAK_INFRA03_STAGE==="1","staging flag");
  check(process.env.RENDER==="true","Render runtime");
  check(process.env.RENDER_SERVICE_ID==="srv-dcgj8eugekts73f6faag","staging service identity");
  let u;
  try{u=new URL(process.env.DATABASE_URL);}catch{check(false,"URL format");}
  check(u.protocol==="postgresql:"||u.protocol==="postgres:","PostgreSQL scheme");
  check(u.pathname==="/drak","database name");
  const hash=createHash("sha256").update(u.hostname).digest("hex");
  check(hash==="72c977a19928715aca474e070acd922b95d04fdc8d270094f2d4de0c1a935528"||hash==="f8a425f36762ac8b9243dea83581d38132bf2f17c83455b3c5f9e3698c83962e","dedicated staging endpoint");
  check(["require","verify-full"].includes(u.searchParams.get("sslmode")),"TLS required");
  check(process.env.DRAK_PREVIEW_INVITE?.length>=16,"invite secret");
  check(process.env.JWT_SECRET?.length>=32,"JWT secret");
  check(!process.env.REDIS_URL,"no external Redis");
  console.log("[INFRA-04 PASS] isolated staging target verified");
}
async function waitFor(fn,timeout=15000){
  const deadline=Date.now()+timeout;
  while(Date.now()<deadline){if(await fn())return;await sleep(100);}
  throw Error("timeout");
}
function stats(values){
  const a=[...values].sort((x,y)=>x-y);
  const q=p=>Math.round(a[Math.ceil(p*a.length)-1]*100)/100;
  return {n:a.length,p50:q(.5),p95:q(.95),max:q(1)};
}
async function benchmark(){
  const db=new PrismaClient();
  // Static query only; never interpolate user input into raw SQL.
  const ping=client=>client.$queryRawUnsafe("SELECT 1");
  try{
    let t=performance.now();await ping(db);
    const first=Math.round((performance.now()-t)*100)/100,qs=[],txs=[];
    for(let i=0;i<30;i++){
      t=performance.now();await ping(db);qs.push(performance.now()-t);
      t=performance.now();await db.$transaction(async tx=>{await ping(tx);await ping(tx);});txs.push(performance.now()-t);
    }
    const query=stats(qs),transaction=stats(txs);
    console.log(JSON.stringify({infra03:"render_to_neon",firstQueryMs:first,query,transaction,provisionalGate:query.p95<=30&&transaction.p95<=100?"PASS":"REVIEW"}));
  }finally{await db.$disconnect();}
}
function migrate(){
  const direct=new URL(process.env.DATABASE_URL);
  direct.hostname=direct.hostname.replace("-pooler.",".");
  direct.searchParams.delete("pgbouncer");
  for(const action of ["deploy","status"])execFileSync("corepack",["pnpm","--filter","@game/server","exec","prisma","migrate",action],{stdio:"ignore",timeout:120000,env:{...process.env,DATABASE_URL:direct.toString()}});
  console.log("[INFRA-03 PASS] Prisma deploy and status");
}
async function launch(){
  server=spawn(process.execPath,["packages/server/dist/index.js"],{stdio:"ignore",env:{...process.env,PORT:"2567",NODE_ENV:"production",ENFORCE_HTTPS:"false",DRAK_CI_SMOKE:"0",DEV_BOTS:"0"}});
  await waitFor(async()=>{
    if(server.exitCode!==null||server.signalCode!==null)throw Error("server exited");
    try{return (await fetch(HTTP+"/health",{signal:AbortSignal.timeout(1000)})).ok;}catch{return false;}
  },45000);
}
async function stop(){
  const old=server;
  for(const room of [...rooms]){await room.leave();rooms.delete(room);}
  if(!old||old.exitCode!==null||old.signalCode!==null)return;
  old.kill("SIGTERM");
  try{await waitFor(()=>old.exitCode!==null||old.signalCode!==null,15000);}
  catch{old.kill("SIGKILL");throw Error("stop timeout");}
  assert.equal(old.exitCode,0);
}
async function req(path,body,token){
  const r=await fetch(HTTP+path,{method:body===undefined?"GET":"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(10000)});
  assert.equal(r.ok,true);return r.json();
}
async function createAccount(suffix){
  const username="infra_"+tag+suffix;
  const reg=await req("/api/auth/register",{username,password,inviteCode:process.env.DRAK_PREVIEW_INVITE});
  assert.ok(reg.token);
  const c=await req("/api/auth/characters",{name:username,job:"fighter",appearance:{race:"elf"}},reg.token);
  assert.ok(c.character.id);return {username,id:c.character.id,token:reg.token};
}
async function login(a){
  const r=await req("/api/auth/login",{username:a.username,password});
  assert.ok(r.token);a.token=r.token;
  const c=r.characters.find(x=>x.id===a.id);assert.ok(c);return c;
}
async function connect(a,roomId){
  const client=new Client(WS),opts={token:a.token,characterId:a.id,mapId:"field"};
  const r=roomId?await client.joinById(roomId,opts):await client.joinOrCreate("world",opts);
  rooms.add(r);await waitFor(()=>r.state?.players?.get(r.sessionId));return r;
}
async function pair(a,b){
  const first=await connect(a),second=await connect(b,first.roomId);
  await waitFor(()=>first.state.players.get(second.sessionId)?.name===b.username&&second.state.players.get(first.sessionId)?.name===a.username);
  return {first,second};
}
function gear(r,sid){try{return JSON.parse(r.state.players.get(sid)?.drakVisualGearJson??"");}catch{return null;}}
try{
  guard();phase="direct database timings";await benchmark();
  phase="database migrations";migrate();
  phase="first server start";await launch();const firstPid=server.pid;
  phase="two synthetic players";const a=await createAccount("a"),b=await createAccount("b");await login(a);await login(b);
  const {first,second}=await pair(a,b);
  phase="persist gear mutation";
  const path="/api/auth/characters/"+a.id+"/drak-gear";
  const before=(await req(path,undefined,a.token)).gear;assert.equal(before.slots.off_hand,"shield");
  const changed=(await req(path,{revision:before.revision,command:{kind:"unequip",slot:"off_hand"}},a.token)).gear;
  assert.equal(changed.bag.shield,1);
  await waitFor(()=>gear(first,first.sessionId)?.revision===changed.revision&&gear(second,first.sessionId)?.revision===changed.revision);
  phase="graceful game process restart";await stop();await launch();assert.notEqual(server.pid,firstPid);
  phase="durable gear and peer reconnect";const saved=await login(a);await login(b);assert.deepEqual(saved.drakGear,changed);
  const again=await pair(a,b);
  await waitFor(()=>gear(again.first,again.first.sessionId)?.revision===changed.revision&&gear(again.second,again.first.sessionId)?.revision===changed.revision);
  assert.equal(gear(again.first,again.first.sessionId).slots.off_hand,undefined);
  await stop();console.log("[INFRA-03 PASS] two clients, saved gear, graceful server restart, login and peer reconnect");
}catch{
  console.error("[INFRA-03 FAIL] "+phase);
  try{await stop();}catch{server?.kill("SIGKILL");}
  process.exitCode=1;
}
