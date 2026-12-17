import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {randomBytes} from 'node:crypto';
import {mkdir} from 'node:fs/promises';
const {chromium}=createRequire(process.env.QA_BROWSER_PACKAGE)('playwright');
const {Client}=createRequire(new URL('../../packages/client/package.json',import.meta.url))('colyseus.js');
const base='http://127.0.0.1:2567',ui='http://127.0.0.1:5173';
assert.equal(process.env.QA_DISPOSABLE,'1');assert.equal(process.env.DATABASE_URL,'postgresql://drak_ci:drak_ci_ephemeral@127.0.0.1:5432/drak_ci?schema=public');
await mkdir('qa-evidence',{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function post(path,body,token){const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});assert.ok(r.ok,path+' '+r.status);return r.json();}
async function actor(){const username='qa'+randomBytes(5).toString('hex'),password='TestA9!'+randomBytes(12).toString('hex');const {token}=await post('/api/auth/register',{username,password,inviteCode:process.env.DRAK_PREVIEW_INVITE});const {character}=await post('/api/auth/characters',{name:username,job:'fighter',appearance:{race:'elf'}},token);return {username,token,character};}
const {PrismaClient}=createRequire(new URL('../../packages/server/package.json',import.meta.url))('@prisma/client');
const db=new PrismaClient();
const a=await actor(),bots=[];
try{
 const row=await db.character.findUniqueOrThrow({where:{id:a.character.id}}),gear=JSON.parse(row.drakGearJson);
 Object.assign(gear.bag,{wood_axe:1,iron_pickaxe:1,berry:3,timber_foundation_kit:2,wood_log:10,stone_chunk:10});
 await db.character.update({where:{id:row.id},data:{drakGearJson:JSON.stringify(gear),posX:0,posZ:0}});
 a.character.drakGear=gear;
 a.slots=[gear.slots.main_hand,'wood_axe','iron_pickaxe','berry','timber_foundation_kit','wood_axe','iron_pickaxe','berry','wood_axe','iron_pickaxe','berry',null];
 for(let i=0;i<5;i++){const b=await actor();bots.push(b);}
}finally{await db.$disconnect();}
const rooms=[],timers=[];
let browser;
try{
 for(const b of bots){const room=await new Client('ws://127.0.0.1:2567').joinOrCreate('world',{token:b.token,characterId:b.character.id,mapId:'field'});rooms.push(room);}
 const probeRoom=rooms[0];const samples=[];let seq=0;const sent=new Map();
 probeRoom.onMessage('drakPerfReply',v=>{const at=sent.get(v.seq);if(at===undefined)return;sent.delete(v.seq);samples.push({...v,rtt:performance.now()-at});});
 for(const [i,room] of rooms.entries()){let n=0;timers.push(setInterval(()=>{const t=n++%80;const mx=t<20?.25:t<40?-.25:0,mz=t>=40&&t<60?.25:t>=60?-.25:0;room.send('input',{mx,mz,rotY:Math.atan2(mx,mz),seq:n});},50));}
 timers.push(setInterval(()=>{const s=++seq;sent.set(s,performance.now());probeRoom.send('drakPerfProbe',s);},2000));
 browser=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const context=await browser.newContext({viewport:{width:844,height:390},hasTouch:true,isMobile:true,deviceScaleFactor:1});
 const page=await context.newPage();page.setDefaultTimeout(30000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 let received=0,sentBytes=0,framesIn=0,framesOut=0;const bytes=p=>typeof p==='string'?Buffer.byteLength(p):p.length;
 page.on('websocket',ws=>{ws.on('framereceived',e=>{received+=bytes(e.payload);framesIn++;});ws.on('framesent',e=>{sentBytes+=bytes(e.payload);framesOut++;});});
 const start=performance.now();await page.goto(ui,{waitUntil:'domcontentloaded'});
 await page.evaluate(async a=>{localStorage.setItem('settings',JSON.stringify({ambient:false,shadows:false,particles:false,highQuality:false,performanceOverlay:true}));localStorage.setItem('drak.quickbar.v1.'+a.character.id,JSON.stringify(a.slots));const {useStore}=await import('/src/store.ts');useStore.getState().setAuth(a.token,a.username,[a.character]);useStore.setState({characterId:a.character.id,viewMode:'3d'});window.qaStore=useStore;},a);
 await page.locator('.drak-explore-slot').first().waitFor({timeout:120000});
 await page.locator('#game-canvas canvas').first().waitFor({timeout:120000});
 const joinMs=performance.now()-start;
 const toast=page.locator('.drak-onboarding-toast');if(await toast.isVisible()){await toast.locator('.drak-onboarding-skip').tap();await toast.waitFor({state:'hidden'});}
 const tip=page.locator('.drak-tutorial-tip');if(await tip.isVisible()){await tip.locator('button').first().tap();await tip.waitFor({state:'hidden'});}
 await page.waitForFunction(()=>window.qaStore.getState().room.state.players.size===6,{},{timeout:30000});
 const cdp=await context.newCDPSession(page);await cdp.send('Performance.enable');
 const heap=async()=>{const {metrics}=await cdp.send('Performance.getMetrics');return Object.fromEntries(metrics.filter(x=>['JSHeapUsedSize','JSHeapTotalSize','Nodes','Documents','TaskDuration','ScriptDuration'].includes(x.name)).map(x=>[x.name,x.value]));};
 const profile=async(label)=>{
  await sleep(3000);
  await page.evaluate(()=>{window.__qaProfile={context:0,slots:0,slotMs:0,mutations:0,frames:[],last:0};const p=window.__qaProfile;const obs=new MutationObserver(rs=>p.mutations+=rs.length);obs.observe(document.querySelector('.drak-actions'),{attributes:true,childList:true,characterData:true,subtree:true});p.stopObserver=()=>obs.disconnect();function frame(t){if(window.__qaProfile!==p||p.done)return;if(p.last)p.frames.push(t-p.last);p.last=t;requestAnimationFrame(frame);}requestAnimationFrame(frame);});
  const before=await heap(),wire0={received,sentBytes,framesIn,framesOut},at=performance.now();
  await sleep(12000);
  const result=await page.evaluate(()=>{const p=window.__qaProfile;p.done=true;p.stopObserver();const arr=p.frames.sort((a,b)=>a-b);const sum=arr.reduce((a,b)=>a+b,0);return {context:p.context,slots:p.slots,slotMs:p.slotMs,mutations:p.mutations,frames:arr.length,fps:arr.length*1000/sum,p95:arr[Math.floor((arr.length-1)*.95)],max:arr.at(-1),stalls250:arr.filter(x=>x>250).length,overlay:document.querySelector('.drak-perf-overlay')?.textContent,players:window.qaStore.getState().room.state.players.size};});
  const after=await heap(),elapsed=performance.now()-at;
  console.log(JSON.stringify({profile:label,elapsed,joinMs,...result,heapBefore:before,heapAfter:after,wire:{received:received-wire0.received,sent:sentBytes-wire0.sentBytes,framesIn:framesIn-wire0.framesIn,framesOut:framesOut-wire0.framesOut}}));
  assert.ok(result.context>0&&result.slots>=0&&result.frames>0&&result.players===6);
  await page.screenshot({path:'qa-evidence/'+label+'.png'});
 };
 await profile('3d-idle-exploration');
 // Actual touch mode change and movement, then return to exploration. No direct gameplay mutation.
 const mode=async m=>{await page.getByRole('button',{name:'Change mode',exact:true}).tap();const d=page.getByRole('dialog',{name:'Choose gameplay mode'});await d.getByRole('button',{name:m,exact:true}).tap();await d.getByRole('button',{name:'Confirm mode'}).tap();await d.waitFor({state:'hidden'});};
 for(const m of ['Combat','Construction','Taming','Exploration'])await mode(m);
 await page.evaluate(()=>window.qaStore.setState({viewMode:'2d'}));
 await page.locator('.drak-perf-overlay').waitFor({state:'hidden'});
 await profile('2d-idle-exploration');
 const sorted=samples.map(x=>x.tick.p95).sort((a,b)=>a-b);
 console.log(JSON.stringify({server:{samples:samples.length,players:samples.at(-1)?.players,maxRollingTickP95:Math.max(...sorted),maxRollingTick:Math.max(...samples.map(x=>x.tick.max)),rttP95:samples.map(x=>x.rtt).sort((a,b)=>a-b)[Math.floor((samples.length-1)*.95)],gapP95Max:Math.max(...samples.map(x=>x.gap.p95)),gapMax:Math.max(...samples.map(x=>x.gap.max))},errors}));
 assert.ok(samples.length>=5,'server probe samples');assert.ok(samples.some(x=>x.players===6),'six player room');assert.ok(samples.every(x=>x.tick.p95<50),'rolling server tick p95 gate');assert.deepEqual(errors,[]);
 await page.evaluate(async()=>await window.qaStore.getState().room.leave());
}finally{if(browser)await browser.close();for(const t of timers)clearInterval(t);for(const r of rooms)try{await r.leave();}catch{}}
