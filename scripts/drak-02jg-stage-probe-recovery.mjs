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
  check(process.env.RENDER_GIT_COMMIT==="6e77bfe17f9ba35dd3d1b3555e29605e1a965052","exact approved candidate");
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
async function verifyAssets(){
  const digest=b=>createHash("sha256").update(b).digest("hex");
  const dir="packages/client/dist";
  const pull=async path=>{
    const response=await fetch(HTTP+path,{headers:{...localHeaders,"Cache-Control":"no-cache"},signal:AbortSignal.timeout(20000)});
    assert.equal(response.status,200);
    const bytes=Buffer.from(await response.arrayBuffer());
    const local=readFileSync(dir+(path==="/" ? "/index.html":path));
    assert.equal(digest(bytes),digest(local),"served bytes must equal build");
    return {bytes,sha256:digest(bytes),cache:response.headers.get("cache-control"),etag:response.headers.get("etag"),type:response.headers.get("content-type")};
  };
  const index=await pull("/");
  const paths=[...new Set([...index.bytes.toString().matchAll(/(?:src|href)=["'](\/assets\/[^"']+\.(?:js|css))["']/g)].map(m=>m[1]))];
  assert.ok(paths.some(x=>x.endsWith(".js"))&&paths.some(x=>x.endsWith(".css")));
  const sw=await pull("/sw.js"),source=sw.bytes.toString();
  for(const path of paths){
    const a=await pull(path);
    assert.ok(source.includes(path.slice(1)),"precache must include current entry assets");
    console.log(JSON.stringify({infra02j001:"served_asset",path,sha256:a.sha256,cache:a.cache,etag:a.etag,type:a.type}));
  }
  assert.ok(source.includes("skipWaiting")&&source.includes("clientsClaim"));
  console.log(JSON.stringify({infra02j001:"service_worker",sha256:sw.sha256,cache:sw.cache,etag:sw.etag,indexSha256:index.sha256,indexCache:index.cache,precacheMatches:true,autoUpdateConfigured:true}));
}
async function realRedisChecks(){
  // Run the exact inherited test file against this authenticated staging Redis,
  // before any game process starts, in its separate logical database 15.
  const url=new URL(process.env.REDIS_URL);assert.equal(url.hostname,"127.0.0.1");assert.equal(url.port,"16379");url.pathname="/15";
  const tmp=mkdtempSync(join(tmpdir(),"drak-real-redis-"));
  const report=join(tmp,"results.json");
  const env={...process.env,TEST_REDIS_URL:url.toString(),DATABASE_URL:"postgresql://unused:unused@127.0.0.1:1/unused"};
  let check;
  try{
    execFileSync("corepack",["pnpm","--filter","@game/server","exec","vitest","run","src/__tests__/redis.test.ts","--reporter=json","--outputFile",report],{env,stdio:"ignore",timeout:90000});
    const result=JSON.parse(readFileSync(report,"utf8"));
    const real=result.testResults.flatMap(t=>t.assertionResults).filter(t=>t.fullName.includes("Redis pub/sub (real instance)"));
    assert.equal(real.length,4);assert.ok(real.every(t=>t.status==="passed"));
    console.log(JSON.stringify({infra02j001:"real_redis",passed:real.length,tests:real.map(t=>t.title),isolatedLogicalDb:15}));
  }finally{
    rmSync(tmp,{recursive:true,force:true});
  }
}
async function multiplayerSmoke(db){
  // Fixed, new staging-only test actors. Never reset owner or existing records.
  // On later free-tier cold starts retain the original evidence actors without
  // creating additional pairs or changing their saved state.
  const names=["qa02jg_smokea","qa02jg_smokeb"];
  const existing=await db.user.findMany({where:{username:{in:names}},select:{username:true,characters:{select:{name:true,drakGearJson:true}}}});
  if(existing.length){
    const prior=existing.length===2&&existing.every(u=>u.characters.length===1&&u.characters[0].name===u.username);
    const first=existing.find(u=>u.username===names[0]);
    let persisted=false;
    try{const g=JSON.parse(first.characters[0].drakGearJson);persisted=g.bag.shield===1&&!g.slots.off_hand;}catch{}
    console.log(JSON.stringify({infra02j001:"prior_smoke_actors",retained:existing.length,gearPersisted:persisted,rerun:false}));
    return {newRun:false,replication:null,reconnect:null,performance:null,priorActorsValid:prior&&persisted};
  }
  const pw="TestA9!"+createHash("sha256").update(process.env.DRAK_02I_TEST_PASSWORD).update("02jg-hosted-smoke").digest("hex").slice(0,40);
  async function create(username){
    const reg=await req("/api/auth/register",{username,password:pw,inviteCode:process.env.DRAK_PREVIEW_INVITE});
    const made=await req("/api/auth/characters",{name:username,job:"fighter",appearance:{race:"elf"}},reg.token);
    return {username,id:made.character.id,token:reg.token};
  }
  async function relog(a){
    const r=await req("/api/auth/login",{username:a.username,password:pw});a.token=r.token;
    const saved=r.characters.find(x=>x.id===a.id);assert.ok(saved);return saved;
  }
  phase="multiplayer create";const a=await create(names[0]),b=await create(names[1]);
  phase="multiplayer pair";const {first,second}=await pair(a,b);
  console.log(JSON.stringify({infra02j001:"peer_join",clients:2}));
  // Exercise previously verified equipment replication/reconnect before timing.
  phase="gear mutation";const path="/api/auth/characters/"+a.id+"/drak-gear",before=(await req(path,undefined,a.token)).gear;
  assert.equal(before.slots.off_hand,"shield");
  const changed=(await req(path,{revision:before.revision,command:{kind:"unequip",slot:"off_hand"}},a.token)).gear;
  assert.equal(changed.bag.shield,1);
  phase="gear peer replication";await waitFor(()=>gear(first,first.sessionId)?.revision===changed.revision&&gear(second,first.sessionId)?.revision===changed.revision,20000);
  console.log(JSON.stringify({infra02j001:"gear_peer",pass:true}));
  phase="leave and reconnect";await first.leave();rooms.delete(first);await second.leave();rooms.delete(second);
  const saved=await relog(a);await relog(b);assert.deepEqual(saved.drakGear,changed);
  const again=await pair(a,b);
  await waitFor(()=>gear(again.first,again.first.sessionId)?.revision===changed.revision&&gear(again.second,again.first.sessionId)?.revision===changed.revision,20000);
  console.log(JSON.stringify({infra02j001:"reconnect",pass:true}));
  // Same 2-second interval as approved browser profile. Log every reply and
  // distinguish missed samples from replication failure. Never crash the
  // running staging game solely because a diagnostic sample is late.
  phase="performance samples";
  const results=[],pending=new Map(),r=again.first;
  r.onMessage("drakPerfReply",v=>{const t=pending.get(v.seq);if(t===undefined)return;pending.delete(v.seq);const sample={seq:v.seq,rttMs:+(performance.now()-t).toFixed(2),tickP95:v.tick?.p95,gapP95:v.gap?.p95,players:v.players};results.push(sample);console.log(JSON.stringify({infra02j001:"perf_sample",...sample}));});
  await sleep(2000);
  for(let n=1;n<=6;n++){pending.set(n,performance.now());r.send("drakPerfProbe",n);await sleep(2000);}
  const deadline=Date.now()+10000;while(pending.size&&Date.now()<deadline)await sleep(100);
  const pass=results.length>=5&&pending.size===0&&results.every(v=>Number.isFinite(v.tickP95)&&v.tickP95<50&&v.players>=2);
  await again.first.leave();rooms.delete(again.first);await again.second.leave();rooms.delete(again.second);
  console.log(JSON.stringify({infra02j001:"multiplayer",clients:2,gearPeerReplication:true,reconnect:true,probes:results,missed:pending.size,performancePass:pass}));
  return {newRun:true,replication:true,reconnect:true,performance:pass};
}
try{
  guard();phase="memory guard";memorySetup();phase="local Redis";await localRedis();
  phase="four real Redis tests";await realRedisChecks();
  phase="database migrations";migrate();
  const db=new PrismaClient();
  try{
    const ledger=await db.$queryRaw`SELECT migration_name, finished_at IS NOT NULL AS finished, rolled_back_at IS NOT NULL AS rolled_back FROM "_prisma_migrations" ORDER BY migration_name`;
    assert.equal(ledger.length,14);assert.ok(ledger.every(m=>m.finished&&!m.rolled_back));
    const originals=await db.character.findMany({orderBy:{id:"asc"}}),ids=originals.map(c=>c.id);
    const users=await db.user.findMany({orderBy:{id:"asc"}}),uids=users.map(u=>u.id);
    const structures=JSON.stringify(await db.drakStructure.findMany({orderBy:{id:"asc"}}));
    const tames=JSON.stringify(await db.drakTamingSpawn.findMany({orderBy:{id:"asc"}}));
    phase="staging server";await launch(true);
    phase="served asset integrity";await verifyAssets();
    phase="existing owner account login and supplies";
    for(const username of ["qa02i_iphone","qa02i_pc"]){
      const account=await db.user.findUniqueOrThrow({where:{username},select:{characters:{select:{id:true,name:true}}}});
      assert.equal(account.characters.length,1);
      const login=await req("/api/auth/login",{username,password:process.env.DRAK_02I_TEST_PASSWORD});
      assert.ok(login.characters.some(x=>x.id===account.characters[0].id));
      const row=await db.character.findUniqueOrThrow({where:{id:account.characters[0].id}});
      const g=JSON.parse(row.drakGearJson),bag=g.bag;
      assert.ok((bag.wood_log??0)>=30&&(bag.stone_chunk??0)>=10&&(bag.berry??0)>=6&&(bag.wolf_meat??0)>=6);
      assert.ok(g.slots.main_hand==="warhammer"||bag.warhammer>=1);
      console.log(JSON.stringify({infra02j001:"owner_login",username,pass:true,wood:bag.wood_log,stone:bag.stone_chunk,berries:bag.berry,meat:bag.wolf_meat,level:row.level,exp:row.exp}));
    }
    let smoke;
    try{smoke=await multiplayerSmoke(db);}catch(e){console.error(JSON.stringify({infra02j001:"smoke_hold",phase,errorType:e?.name??"Error",location:String(e?.stack??"").match(/drak-02jg-stage-probe-recovery\.mjs:\d+:\d+/)?.[0]??null}));for(const room of [...rooms]){try{await room.leave();}catch{}rooms.delete(room);}smoke={newRun:true,replication:false,reconnect:false,performance:false};}
    phase="preservation verification";
    assert.equal(JSON.stringify(await db.character.findMany({where:{id:{in:ids}},orderBy:{id:"asc"}})),JSON.stringify(originals));
    assert.equal(JSON.stringify(await db.user.findMany({where:{id:{in:uids}},orderBy:{id:"asc"}})),JSON.stringify(users));
    assert.equal(JSON.stringify(await db.drakStructure.findMany({orderBy:{id:"asc"}})),structures);
    assert.equal(JSON.stringify(await db.drakTamingSpawn.findMany({orderBy:{id:"asc"}})),tames);
    await memoryReport("final_candidate");
    console.log(JSON.stringify({infra02j001:"preserved",characters:ids.length,accounts:uids.length,structures:true,taming:true}));
    if(smoke.newRun&&smoke.replication&&smoke.reconnect&&smoke.performance)console.log("[02J-INFRA-001 PASS] exact candidate, isolation, 14 migrations, real Redis, served assets, existing logins and supplies, multiplayer and persistence");
    else console.log(JSON.stringify({infra02j001:"HOLD_OR_RETAINED",smoke,reason:"new multiplayer/performance evidence incomplete or prior probe retained; no automatic QA clearance"}));
  }finally{await db.$disconnect();}
  phase="normal staging service";await new Promise(resolve=>server.once("exit",resolve));throw Error("server exited");
}catch{
  console.error("[02J-INFRA-001 FAIL] "+phase);await shutdown(1);
}
