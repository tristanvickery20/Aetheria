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

const serverRequire=createRequire(new URL("../server/package.json",import.meta.url));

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
  if(!memoryPath){console.warn("[INFRA memory warning] no cgroup measurement");return;}
  console.log(JSON.stringify({infra05:"memory_limit",limitMiB:memLimit/MiB}));
  try{sampleMemory();}catch{console.warn("[INFRA memory warning] initial measurement");}
  monitor=setInterval(()=>{
    try{sampleMemory();}catch{console.warn("[INFRA memory warning] measurement/threshold");}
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
  try{await memoryReport("redis_ready");}catch{console.warn("[INFRA memory warning] Redis ready measurement");}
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
  process.exit(code);
}
process.once("SIGTERM",()=>void shutdown(0));process.once("SIGINT",()=>void shutdown(0));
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
  if(!old||old.exitCode!==null||old.signalCode!==null)return;
  old.kill("SIGTERM");
  try{await waitFor(()=>old.exitCode!==null||old.signalCode!==null,15000);}
  catch{old.kill("SIGKILL");throw Error("stop timeout");}
  console.log(JSON.stringify({infra02j001:"child_stopped",code:old.exitCode,signal:old.signalCode}));
}
// No routine acceptance checks may terminate the game. Only invalid isolation,
// required Redis/migration failure or actual child exit is fatal.
try{
  guard();phase="memory telemetry";memorySetup();
  phase="local Redis";await localRedis();
  phase="required migrations";migrate();
  phase="start game";await launch(true);
  console.log("[02J-INFRA-001 READY] exact application, isolated runtime; no startup test actors or preservation assertions");
  phase="normal service";
  const status=await new Promise(resolve=>server.once("exit",(code,signal)=>resolve({code,signal})));
  if(!stopping){console.error(JSON.stringify({infra02j001:"actual_child_exit",...status}));await shutdown(1);}
}catch(e){
  if(!stopping){console.error(JSON.stringify({infra02j001:"runtime_start_failure",phase,errorType:e?.name??"Error"}));await shutdown(1);}
}
