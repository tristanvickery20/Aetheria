// Independent QA harness. Never target a hosted server or real campaign.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { once } from 'node:events';
const root=resolve('candidate'), http='http://127.0.0.1:2567';
assert.equal(process.env.QA_DISPOSABLE,'1');
assert.equal(process.env.DATABASE_URL,'postgresql://drak_ci:drak_ci_ephemeral@127.0.0.1:5432/drak_ci?schema=public');
assert.equal(process.env.REDIS_URL,'redis://127.0.0.1:6379');
assert.equal(process.env.PORT,'2567');
assert.ok(process.env.JWT_SECRET && process.env.DRAK_PREVIEW_INVITE);
const requireBrowser=createRequire(resolve('qa-browser/package.json'));
const {chromium,webkit,devices}=requireBrowser('playwright');
const requireServer=createRequire(resolve(root,'packages/server/package.json'));
const {PrismaClient}=requireServer('@prisma/client');
const db=new PrismaClient();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let server;
async function start(entry='packages/server/dist/index.js',extra={}){
  assert.ok(!server);
  server=spawn(process.execPath,[entry],{cwd:root,env:{...process.env,...extra},stdio:'inherit'});
  for(let i=0;i<60;i++){
    if(server.exitCode!==null)throw Error('Server exited before health');
    try{if((await fetch(http+'/health',{signal:AbortSignal.timeout(1000)})).ok)return;}catch{}
    await sleep(1000);
  }
  throw Error('Health timeout');
}
async function stop(signal='SIGTERM'){
  if(!server)return;
  const child=server;server=undefined;
  if(child.exitCode!==null||child.signalCode!==null)return;
  const ended=once(child,'exit');
  child.kill(signal);
  const kill=setTimeout(()=>child.kill('SIGKILL'),15000);
  try{await ended;}finally{clearTimeout(kill);}
}
async function run(path,extra={}){
  const child=spawn(process.execPath,[path],{cwd:root,env:{...process.env,...extra},stdio:'inherit'});
  const kill=setTimeout(()=>child.kill('SIGKILL'),240000);
  try{const [code]=await once(child,'exit');assert.equal(code,0,path+' failed');}finally{clearTimeout(kill);}
}
async function post(path,body,token){
  const r=await fetch(http+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
  assert.ok(r.ok,path+' HTTP '+r.status);
  return r.json();
}
async function seed(){
  const username='qa'+randomBytes(4).toString('hex'),password='Qa9'+randomBytes(10).toString('hex');
  const {token}=await post('/api/auth/register',{username,password,inviteCode:process.env.DRAK_PREVIEW_INVITE});
  const {character}=await post('/api/auth/characters',{name:username,job:'fighter',appearance:{race:'elf'},starterId:'fighter_greatsword'},token);
  const {gear}=await post('/api/auth/characters/'+character.id+'/drak-gear',{revision:character.drakGear.revision,command:{kind:'unequip',slot:'main_hand'}},token);
  assert.equal(gear.bag.greatsword,1);
  return {username,password,id:character.id,gear};
}
async function browserCheck(engine,options,fixture,label){
  const browser=await engine.launch();
  try{
    const context=await browser.newContext({...options,locale:'en-US'});
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(http,{waitUntil:'domcontentloaded'});
    await page.getByPlaceholder('username').fill(fixture.username);
    await page.locator('input[type=password]').fill(fixture.password);
    await page.locator('form button:not([type=button])').click();
    await page.getByRole('button',{name:'Enter game',exact:true}).click({timeout:30000});
    const bar=page.getByRole('button',{name:'Switch (B)',exact:true});
    await bar.waitFor({timeout:60000});
    await page.locator('canvas').first().waitFor({state:'visible'});
    await bar.click();
    await page.getByRole('button',{name:'Auto',exact:true}).waitFor();
    await page.getByRole('button',{name:'Auto',exact:true}).click();
    await sleep(1000);
    assert.deepEqual(errors,[],label+' uncaught browser exceptions');
    await page.screenshot({path:'qa-evidence/'+label+'.png'});
    await context.close();
    console.log('[PASS] browser login, game canvas and hotbar override: '+label);
  }finally{await browser.close();}
}
async function snapshot(){
  const chars=await db.character.findMany({orderBy:{id:'asc'},select:{id:true,drakGearJson:true,petsJson:true}});
  const structures=await db.drakStructure.findMany({orderBy:{id:'asc'}});
  return {chars,structures:JSON.parse(JSON.stringify(structures))};
}
async function verifyAccount(fixture){
  const {characters}=await post('/api/auth/login',{username:fixture.username,password:fixture.password});
  const found=characters.find(c=>c.id===fixture.id);
  assert.ok(found,'character missing after server restart');
  assert.deepEqual(found.drakGear,fixture.gear);
}
try{
  await mkdir('qa-evidence',{recursive:true});
  await start();
  await run('packages/client/drak-baseline-smoke.mjs');
  await stop();
  if(process.env.QA_TAMING==='1'){
    for(const animal of ['chicken','wolf']){
      await start('packages/server/drak-taming-ci-server.mjs',{DRAK_TAME_FIXTURE:animal});
      await run('packages/client/drak-taming-smoke.mjs',{DRAK_TAME_FIXTURE:animal});
      await stop();
    }
  }
  await start();
  const desktop=await seed(),mobile=await seed();
  await browserCheck(chromium,{viewport:{width:1440,height:900}},desktop,'chromium-before');
  await browserCheck(webkit,devices['iPhone 13'],mobile,'webkit-before');
  await sleep(1500);
  const before=await snapshot();
  assert.ok(before.structures.length>0,'baseline must create structures');
  if(process.env.QA_TAMING==='1')assert.ok(before.chars.some(c=>JSON.parse(c.petsJson||'[]').some(p=>p.kind==='wolf'))&&before.chars.some(c=>JSON.parse(c.petsJson||'[]').some(p=>p.kind==='chicken')),'both completed tame species required');
  await stop();
  await start();
  assert.deepEqual(await snapshot(),before,'committed gear, pet roster or structures changed after graceful restart');
  await verifyAccount(desktop);
  await browserCheck(chromium,{viewport:{width:1440,height:900}},desktop,'chromium-after');
  await browserCheck(webkit,devices['iPhone 13'],mobile,'webkit-after');
  const committed=await snapshot();
  await stop('SIGKILL');
  await start();
  assert.deepEqual(await snapshot(),committed,'committed state changed after process kill');
  await verifyAccount(mobile);
  console.log('[PASS] committed gear, pet roster and structures survive graceful restart and process kill; character reload succeeds');
}finally{await stop();await db.$disconnect();}
