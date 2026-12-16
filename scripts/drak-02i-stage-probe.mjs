// INFRA-03: focused Render-hosted latency and game restart probe.
// Never run against production. Synthetic accounts only.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { performance } from "node:perf_hooks";
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createConnection } from "node:net";
import { Client } from "colyseus.js";
const serverRequire=createRequire(new URL("../server/package.json",import.meta.url));
const { PrismaClient }=serverRequire("@prisma/client");
const { Redis }=serverRequire("ioredis");
const loopbackPort=process.env.PORT||"10000";
const HTTP="http://127.0.0.1:"+loopbackPort,WS="ws://127.0.0.1:"+loopbackPort;
const localHeaders={"X-Forwarded-Proto":"https"};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const tag=randomBytes(4).toString("hex"),password="TestA9!"+randomBytes(14).toString("hex");
let phase="isolation guard",server,redis,redisClient,redisDir,monitor,peak=0,memLimit=0,stopping=false;
let memoryPath="";
const MiB=1024*1024;
const originalPort=process.env.PORT||"10000";
const rooms=new Set();
function guard(){
  // Report failed check names only; never print connection URLs or secrets.
  function check(ok,label){if(!ok){phase="isolation guard: "+label;throw Error("guard");}}
  check(process.env.DRAK_INFRA03_STAGE==="1","staging flag");
  check(process.env.RENDER_GIT_COMMIT==="a0d475ccc0d3c4c1eb03758e84a510502ac19975","exact approved candidate");
  check(process.env.DRAK_02I_TEST_PASSWORD?.length>=20,"test password configured");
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
function memorySetup(){
  for(const [usage,limit] of [["/sys/fs/cgroup/memory.current","/sys/fs/cgroup/memory.max"],["/sys/fs/cgroup/memory/memory.usage_in_bytes","/sys/fs/cgroup/memory/memory.limit_in_bytes"]]){
    try{
      const n=Number(readFileSync(limit,"utf8").trim());
      if(n>=500*MiB&&n<=520*MiB){memoryPath=usage;memLimit=n;break;}
    }catch{}
  }
  assert.ok(memoryPath,"staging cgroup memory limit unavailable");
  console.log(JSON.stringify({infra05:"memory_limit",limitMiB:memLimit/MiB}));
  sampleMemory();
  monitor=setInterval(()=>{
    try{sampleMemory();}catch{
      console.error("[INFRA-05 FAIL] container memory safety threshold or measurement");
      void shutdown(1);
    }
  },250);
  monitor.unref();
}
function sampleMemory(){
  const n=Number(readFileSync(memoryPath,"utf8").trim());
  assert.ok(Number.isFinite(n)&&n>0);
  peak=Math.max(peak,n);
  assert.ok(n<Math.min(450*MiB,memLimit*.9),"container memory safety threshold");
  return n;
}
async function memoryReport(label){
  const used=sampleMemory(), info=await redisClient.info("memory");
  const get=key=>Number(info.match(new RegExp("^"+key+":([0-9]+)","m"))?.[1]||0);
  console.log(JSON.stringify({infra05:"memory",phase:label,containerMiB:+(used/MiB).toFixed(2),peakMiB:+(peak/MiB).toFixed(2),redisUsedMiB:+(get("used_memory")/MiB).toFixed(2),redisRssMiB:+(get("used_memory_rss")/MiB).toFixed(2),limitMiB:memLimit/MiB}));
}
async function localRedis(){
  assert.ok(!process.env.REDIS_URL);
  const secret=randomBytes(32).toString("hex"),port=16379;
  redisDir=mkdtempSync(join(tmpdir(),"drak-stage-redis-"));
  const conf=join(redisDir,"redis.conf");
  writeFileSync(conf,["bind 127.0.0.1","protected-mode yes","port "+port,"daemonize no","save \"\"","appendonly no","maxmemory 16mb","maxmemory-policy noeviction","requirepass "+secret,"dir "+redisDir,"loglevel warning"].join("\n")+"\n",{mode:0o600});
  redis=spawn(".infra05/redis-server",[conf],{stdio:"ignore",env:{PATH:process.env.PATH}});
  redis.on("error",()=>{console.error("[INFRA-05 FAIL] local Redis executable");void shutdown(1);});
  redis.on("exit",()=>{if(!stopping){console.error("[INFRA-05 FAIL] local Redis exited");void shutdown(1);}});
  await waitFor(()=>new Promise(resolve=>{
    const socket=createConnection({host:"127.0.0.1",port});
    socket.setTimeout(250);socket.once("connect",()=>{socket.destroy();resolve(true);});
    socket.once("error",()=>{socket.destroy();resolve(false);});
    socket.once("timeout",()=>{socket.destroy();resolve(false);});
  }),10000);
  const url="redis://:"+secret+"@127.0.0.1:"+port;
  redisClient=new Redis(url,{lazyConnect:true,enableOfflineQueue:false,maxRetriesPerRequest:1,retryStrategy:()=>null,connectTimeout:1000});
  redisClient.on("error",()=>{});
  await redisClient.connect();
  assert.equal(await redisClient.ping(),"PONG");
  const cfg=await redisClient.config("GET","bind","protected-mode","maxmemory","maxmemory-policy","appendonly");
  const values=Object.fromEntries(Array.from({length:cfg.length/2},(_,i)=>[cfg[i*2],cfg[i*2+1]]));
  assert.equal(values.bind,"127.0.0.1");assert.equal(values["protected-mode"],"yes");
  assert.equal(Number(values.maxmemory),16*MiB);assert.equal(values["maxmemory-policy"],"noeviction");assert.equal(values.appendonly,"no");
  process.env.REDIS_URL=url;
  console.log("[INFRA-05 PASS] authenticated loopback Redis, 16 MiB cap, no eviction or disk persistence");
  await memoryReport("redis_ready");
}
async function shutdown(code){
  if(stopping)return;
  stopping=true;clearInterval(monitor);
  try{await stop();}catch{server?.kill("SIGKILL");}
  if(redisClient){try{redisClient.disconnect();}catch{}}
  if(redis&&redis.exitCode===null&&redis.signalCode===null){
    redis.kill("SIGTERM");try{await waitFor(()=>redis.exitCode!==null||redis.signalCode!==null,3000);}catch{redis.kill("SIGKILL");}
  }
  if(redisDir)rmSync(redisDir,{recursive:true,force:true});
  // Existing Render start command has a legacy && fallback; never execute it.
  process.exit(code||1);
}
process.once("SIGTERM",()=>void shutdown(1));process.once("SIGINT",()=>void shutdown(1));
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
async function launch(final=false){
  server=spawn(process.execPath,["packages/server/dist/index.js"],{stdio:["ignore","pipe","pipe"],env:{...process.env,PORT:final?originalPort:"2567",NODE_ENV:"production",ENFORCE_HTTPS:final?"true":"false",DRAK_CI_SMOKE:"0",DEV_BOTS:"0"}});
  for(const stream of [server.stdout,server.stderr])stream.on("data",buf=>{const s=String(buf);for(const tag of ["server.listening","server.shutdown.complete","server.shutdown.timeout","server.scaleOut.initFailed","auth.redis.connectionError","[FATAL] REDIS_URL","[FATAL] JWT_SECRET","uncaughtException","unhandledRejection","EADDRINUSE","ENOMEM"])if(s.includes(tag))console.log("[INFRA-05 child] "+tag);});
  await waitFor(async()=>{
    if(server.exitCode!==null||server.signalCode!==null)throw Error("server exited");
    try{return (await fetch(HTTP+"/health",{headers:localHeaders,signal:AbortSignal.timeout(2000)})).ok;}catch{return false;}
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
  const r=await fetch(HTTP+path,{method:body===undefined?"GET":"POST",headers:{...localHeaders,"Content-Type":"application/json",...(token?{Authorization:"Bearer "+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(10000)});
  if(!r.ok){phase+=" "+path.replace(/\/characters\/[^/]+\//,"/characters/[id]/")+" HTTP "+r.status;throw Error("HTTP failure");}return r.json();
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
  const client=new Client(WS,{headers:localHeaders}),opts={token:a.token,characterId:a.id,mapId:"field"};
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
  guard();phase="memory guard";memorySetup();phase="local Redis";await localRedis();
  phase="database migrations";migrate();
  const verifyDb=new PrismaClient();
  try {
    const ledger=await verifyDb.$queryRaw`SELECT migration_name, finished_at IS NOT NULL AS finished, rolled_back_at IS NOT NULL AS rolled_back FROM "_prisma_migrations" ORDER BY migration_name`;
    assert.equal(ledger.length,14);assert.ok(ledger.every(m=>m.finished&&!m.rolled_back));
    assert.ok(ledger.some(m=>m.migration_name==="20261215112500_drak_taming_attempts"));
    assert.ok(ledger.some(m=>m.migration_name==="20261215133000_drak_field_lease"));
    console.log("[QA-05 PASS] isolated staging: 14 completed migrations");
  }finally{await verifyDb.$disconnect();}
  phase="staging server";await launch(true);const firstPid=server.pid;await memoryReport("server_ready");
  phase="two synthetic clients";const a=await createAccount("a"),b=await createAccount("b");
  const {first,second}=await pair(a,b);
  phase="durable gear mutation";
  const path="/api/auth/characters/"+a.id+"/drak-gear";
  const before=(await req(path,undefined,a.token)).gear;assert.equal(before.slots.off_hand,"shield");
  const changed=(await req(path,{revision:before.revision,command:{kind:"unequip",slot:"off_hand"}},a.token)).gear;
  assert.equal(changed.bag.shield,1);
  await waitFor(()=>gear(first,first.sessionId)?.revision===changed.revision&&gear(second,first.sessionId)?.revision===changed.revision);
  await memoryReport("gear_committed");
  phase="graceful restart";await stop();await launch(true);assert.notEqual(server.pid,firstPid);
  phase="reconnect persisted gear";const saved=await login(a);await login(b);assert.deepEqual(saved.drakGear,changed);
  const again=await pair(a,b);
  await waitFor(()=>gear(again.first,again.first.sessionId)?.revision===changed.revision&&gear(again.second,again.first.sessionId)?.revision===changed.revision);
  assert.equal(gear(again.first,again.first.sessionId).slots.off_hand,undefined);
  await memoryReport("two_players_reconnected");
  await again.first.leave();rooms.delete(again.first);await again.second.leave();rooms.delete(again.second);
  console.log("[QA-05 PASS] exact combined staging: two clients, persisted gear, graceful restart and reconnect");
  // Only freshly registered owner-test actors may be seeded. Existing
  // fixture accounts are authenticated and left untouched on redeployment.
  phase="owner test accounts";
  const db=new PrismaClient();
  try{
    const pw=process.env.DRAK_02I_TEST_PASSWORD;
    for(const username of ["qa02i_iphone","qa02i_pc"]){
      let account=await db.user.findUnique({where:{username},select:{id:true,characters:{select:{id:true,name:true}}}});
      let fresh=false,token,id;
      if(!account){
        const reg=await req("/api/auth/register",{username,password:pw,inviteCode:process.env.DRAK_PREVIEW_INVITE});
        token=reg.token;
        const made=await req("/api/auth/characters",{name:username,job:"fighter",appearance:{race:"elf"}},token);
        id=made.character.id;fresh=true;
        account=await db.user.findUniqueOrThrow({where:{username},select:{id:true,characters:{select:{id:true,name:true}}}});
      }else{
        const login=await req("/api/auth/login",{username,password:pw});
        token=login.token;id=login.characters.find(x=>x.name===username)?.id;
      }
      assert.ok(id&&account.characters.length===1&&account.characters[0].id===id&&account.characters[0].name===username);
      const row=await db.character.findUniqueOrThrow({where:{id}});
      assert.equal(row.userId,account.id);assert.equal(row.job,"fighter");
      if(fresh){
        const {readDrakGear}=await import("@game/shared");
        const g=JSON.parse(row.drakGearJson);
        const next=readDrakGear({...g,grip:"one",preferredWeapon:"warhammer",slots:{...g.slots,main_hand:"warhammer",off_hand:"shield",chest:"plate"},bag:{...g.bag,longsword:1,chain_mail:1,wood_axe:1,iron_pickaxe:1,wood_log:100,stone_chunk:80,iron_ore:20,berry:40,wolf_meat:30,arrows:30,bolts:30}});
        assert.ok(next);
        const updated=await db.character.updateMany({where:{id,userId:account.id,name:username,exp:0,drakGearJson:row.drakGearJson},data:{exp:2700,drakGearJson:JSON.stringify(next)}});
        assert.equal(updated.count,1);
      }
      const session=await req("/api/auth/login",{username,password:pw});
      assert.ok(session.characters.some(x=>x.id===id));
      console.log(JSON.stringify({infra02i:"owner_fixture",username,created:fresh,login:true}));
    }
  }finally{await db.$disconnect();}
  console.log("[02I-INFRA PASS] exact candidate, isolation, migrations, two-client restart persistence and owner fixture logins");
  phase="normal staging service";await new Promise(resolve=>server.once("exit",resolve));throw Error("server exited");
}catch{
  console.error("[INFRA-07 FAIL] "+phase);await shutdown(1);
}
