import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
const {chromium,webkit}=createRequire(process.env.QA_BROWSER_PACKAGE)('playwright');
const base='http://127.0.0.1:2567',ui='http://127.0.0.1:5173';
const diagnostic=process.env.QA_DIAGNOSTIC==='1';
const report=(name,event,data={})=>console.log(JSON.stringify({name,event,...data}));
const scheme=url=>{try{return new URL(url).protocol}catch{return 'invalid'}};
assert.equal(process.env.QA_DISPOSABLE,'1');
assert.equal(process.env.DATABASE_URL,'postgresql://drak_ci:drak_ci_ephemeral@127.0.0.1:5432/drak_ci?schema=public');
await mkdir('qa-evidence',{recursive:true});
const failures=[];
function check(ok,label,details={}){console.log(JSON.stringify({check:label,pass:!!ok,...details}));if(!ok)failures.push(label);}
async function post(path,body,token){const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});assert.ok(r.ok,path+' '+r.status);return r.json();}
async function actor(){const username='qa'+randomBytes(5).toString('hex'),password='TestA9!'+randomBytes(12).toString('hex');const reg=await post('/api/auth/register',{username,password,inviteCode:process.env.DRAK_PREVIEW_INVITE});const {character}=await post('/api/auth/characters',{name:username,job:'fighter',appearance:{race:'elf'}},reg.token);return {username,token:reg.token,character};}
async function measure(page){return page.evaluate(()=>{const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height};};const q=s=>document.querySelector(s),row=q('.drak-actions .drak-slot-row'),rr=rect(row);const boxes={};for(const s of ['.drak-player','.drak-target','.drak-rail','.drak-menu-launcher','.drak-inventory-launcher','.drak-mobile-minimap','.drak-minimap-surface','.drak-minimap-clear','.drak-joystick','.drak-attack','.drak-utility-toggle','.drak-utility','.drak-actions','.drak-compass','.drak-place-overlay'])boxes[s]=rect(q(s));return {mobile:matchMedia('(hover: none) and (pointer: coarse) and (orientation: landscape) and (min-width: 568px) and (min-height: 300px)').matches,viewport:[innerWidth,innerHeight],row:rr,scroll:row.scrollLeft,max:row.scrollWidth-row.clientWidth,slots:[...row.querySelectorAll('.drak-slot')].map(e=>{const r=rect(e);return {...r,full:r.x>=rr.x-.5&&r.right<=rr.right+.5,hit:document.elementFromPoint(r.x+r.w/2,r.y+r.h/2)?.closest('.drak-slot')===e};}),boxes};});}
const overlap=(a,b)=>a&&b&&Math.min(a.right,b.right)-Math.max(a.x,b.x)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)>1;
async function run(engine,name,w,h,touch,notch){
 const browser=await engine.launch(engine===chromium?{args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']}:{});let context,page,errors=[];
 browser.on('disconnected',()=>report(name,'browser-disconnected'));
 try{context=await browser.newContext({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch,deviceScaleFactor:1,locale:'en-US'});page=await context.newPage();page.setDefaultTimeout(12000);
 page.on('pageerror',e=>{errors.push(e.message);report(name,'pageerror',{message:e.message,stack:e.stack});});
 page.on('crash',()=>report(name,'page-crash'));page.on('close',()=>report(name,'page-close'));
 page.on('websocket',ws=>{report(name,'websocket-open',{protocol:scheme(ws.url())});ws.on('close',()=>report(name,'websocket-close',{protocol:scheme(ws.url())}));ws.on('socketerror',e=>report(name,'websocket-error',{protocol:scheme(ws.url()),kind:typeof e}));});
 page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')report(name,'console',{kind:m.type(),location:scheme(m.location().url),text:m.text().replace(/(wss?:\/\/[^\s]+|Bearer\s+[^\s]+|[A-Za-z0-9_-]{30,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,})/g,'[redacted]').slice(0,350)});});
 if(diagnostic)await page.addInitScript(()=>{const original=window.WebSocket;window.WebSocket=new Proxy(original,{construct(target,args,newTarget){const u=args[0];let protocol='invalid';try{protocol=new URL(String(u),location.href).protocol}catch{};try{return Reflect.construct(target,args,newTarget)}catch(e){console.error('QA_WS_CONSTRUCT_FAILURE '+JSON.stringify({type:typeof u,tag:Object.prototype.toString.call(u),protocol,stack:new Error().stack}));throw e;}}});});
 const a=await actor();
 await page.goto(ui,{waitUntil:'domcontentloaded'});await page.evaluate(async a=>{const {useStore}=await import('/src/store.ts');useStore.getState().setAuth(a.token,a.username,[a.character]);useStore.setState({characterId:a.character.id,viewMode:'2d'});window.qaStore=useStore;window.qaCamera=0;window.addEventListener('drak-camera-drag',()=>window.qaCamera++);},a);
 await page.locator('.drak-actions .drak-slot-row').waitFor({timeout:60000});
 await page.waitForTimeout(800);
 if(diagnostic){
  await page.waitForTimeout(1500);await page.screenshot({path:'qa-evidence/'+name+'-diagnostic.png'});
  const state=await page.evaluate(()=>{const s=window.qaStore.getState();return {joined:!!s.room,player:!!s.room?.state?.players?.get(s.room?.sessionId)};});
  check(state.joined&&state.player,name+' joined real world',state);
  check(errors.length===0,name+' diagnostic no uncaught exceptions',{errors});
  await page.evaluate(async()=>{await window.qaStore.getState().room?.leave();});return;
 }
 if(process.env.QA_SUITE==='webkit-crash'&&process.env.QA_REV==='baseline'){
  const inventory=page.getByRole('button',{name:'Inventory',exact:true}).first();const menu=page.getByRole('button',{name:'Menu',exact:true}).first();
  await page.screenshot({path:'qa-evidence/'+name+'-initial.png'});
  await page.locator('.drak-utility-toggle button').tap();const buttons=page.locator('.drak-utility .drak-touch-button');
  for(let n=0;n<4;n++){for(const b of await buttons.all()){await b.scrollIntoViewIfNeeded();await b.evaluate(e=>e.getBoundingClientRect().width);}await page.screenshot({path:'qa-evidence/'+name+'-tools-'+n+'.png'});}
  await page.locator('.drak-utility-toggle button').tap();await inventory.tap();await page.locator('.drak-world-inventory').waitFor();await page.getByRole('button',{name:'Close inventory'}).click();await menu.tap();await page.getByRole('dialog').first().waitFor();
  check(true,name+' baseline equivalent Tools/inventory/menu traversal');
  // Baseline has the separately proven SDK error. Keep logging it, and
  // explicitly distinguish expected baseline transport errors from any others.
  check(errors.every(e=>e==="Wrong protocol for WebSocket '[object Object]'"),name+' baseline has no OTHER page errors',{errors});return;
 }
 const mobileExpected=touch&&process.env.QA_REV==='candidate';
 if(mobileExpected){await page.addStyleTag({content:'#game-canvas{--mh-left:'+Math.max(10,notch[0])+'px;--mh-right:'+Math.max(10,notch[1])+'px;--mh-top:8px;--mh-bottom:'+(10+notch[2])+'px}'});await page.evaluate(()=>{const s=window.qaStore.getState(),m=[...s.room.state.monsters.values()].find(m=>m.kind==='wolf'&&!m.dead);if(m)s.setTarget(m.id);});}
 let m=await measure(page);console.log(JSON.stringify({name,phase:'initial',...m}));
 await page.screenshot({path:'qa-evidence/'+name+'-initial.png'});
 check(m.slots.length===12,name+' twelve assignments');
 if(mobileExpected){
 check(m.mobile,name+' coarse landscape query');
 check(m.slots.filter(x=>x.full).length===4,name+' four full slots');
 check(m.slots.slice(0,4).every(x=>x.w>=44&&x.h>=44&&x.hit),name+' first four hit targets');
 const controls=['.drak-menu-launcher','.drak-inventory-launcher','.drak-joystick','.drak-attack','.drak-utility-toggle'];
 for(const s of controls){const b=m.boxes[s];check(b&&b.x>=notch[0]-.5&&b.right<=w-notch[1]+.5&&b.bottom<=h-notch[2]+.5&&b.w>=44&&b.h>=44,name+' safe target '+s,{b});}
 for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++)check(!overlap(m.boxes[controls[i]],m.boxes[controls[j]]),name+' nonoverlap '+controls[i]+' '+controls[j]);
 if(engine===chromium){const cdp=await context.newCDPSession(page);const r=m.row;for(let n=0;n<4;n++){const y=Math.round(r.y+r.h/2),x=Math.round(r.right-12);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=10;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:Math.round(x-(r.w-24)*i/10),y}]});await page.waitForTimeout(15);}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(450);}m=await measure(page);check(m.slots.at(-1).full&&m.scroll>0,name+' native touch swipe reaches slot 12',{scroll:m.scroll,max:m.max});}
 else{await page.locator('.drak-actions .drak-slot-row').evaluate(e=>e.scrollLeft=e.scrollWidth);await page.waitForTimeout(400);m=await measure(page);check(m.slots.at(-1).full,name+' WebKit scroll access (programmatic, not native swipe)',{scroll:m.scroll,max:m.max});}
 await page.screenshot({path:'qa-evidence/'+name+'-last.png'});
 // CORE-02B: observe existing room commands without changing their behavior.
 const launcher=page.getByRole('button',{name:'Change mode',exact:true});
 const snapshot=await page.evaluate(()=>{const s=window.qaStore.getState(),room=s.room;window.qaModeCommands=[];const send=room.send;room.send=function(type,...args){window.qaModeCommands.push(type);return send.call(this,type,...args);};const gear=s.characters.find(c=>c.id===s.characterId).drakGear;return JSON.stringify(gear);});
 const initial=await launcher.boundingBox();check(initial&&initial.width>=44&&initial.height>=44&&initial.x>=notch[0]&&initial.x+initial.width<=w-notch[1]&&initial.y+initial.height<=h-notch[2],name+' mode 44px safe area',{initial});
 m=await measure(page);const mb={x:initial.x,y:initial.y,right:initial.x+initial.width,bottom:initial.y+initial.height};check(mb.x>=m.row.right&&!overlap(mb,m.row),name+' mode right of hotbar');for(const selector of controls)check(!overlap(mb,m.boxes[selector]),name+' mode separate '+selector);
 check(await launcher.getAttribute('data-mode')==='exploration',name+' starts exploration');
 const dialog=page.getByRole('dialog',{name:'Choose gameplay mode'});
 await launcher.tap();await dialog.waitFor();check(await dialog.evaluate(e=>e.matches(':modal')),name+' native modal blocks background actions');
 for(const b of await dialog.locator('button').all()){const r=await b.boundingBox();check(r&&r.width>=44&&r.height>=44&&r.x>=notch[0]&&r.x+r.width<=w-notch[1]&&r.y+r.height<=h-notch[2],name+' mode dialog target '+await b.innerText(),{r});}
 await dialog.getByRole('button',{name:'Taming',exact:true}).tap();check(await launcher.getAttribute('data-mode')==='exploration',name+' choosing not confirmation');
 await dialog.getByRole('button',{name:'Cancel',exact:true}).tap();await dialog.waitFor({state:'hidden'});check(await launcher.getAttribute('data-mode')==='exploration',name+' cancel preserves mode');
 await launcher.tap();await dialog.getByRole('button',{name:'Construction',exact:true}).tap();await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});check(await launcher.getAttribute('data-mode')==='exploration',name+' Escape preserves mode');
 for(const [label,mode] of [['Combat','combat'],['Construction','construction'],['Taming','taming'],['Exploration','exploration']]){
  const before=await launcher.getAttribute('data-mode');await launcher.tap();await dialog.getByRole('button',{name:label,exact:true}).tap();check(await launcher.getAttribute('data-mode')===before,name+' '+mode+' draft only');await dialog.getByRole('button',{name:'Confirm mode'}).tap();await dialog.waitFor({state:'hidden'});
  check(await launcher.getAttribute('data-mode')===mode,name+' '+mode+' confirmed');
  const row=page.locator('.drak-actions .drak-slot-row');check(await row.getAttribute('aria-label')===(mode==='combat'?'Ability slots':'Exploration quickbar'),name+' '+mode+' existing projection');
  m=await measure(page);check(m.slots.length===12&&m.slots.filter(x=>x.full).length===4,name+' '+mode+' retains four full slots');
  check(await page.locator('.drak-place-overlay').count()===0,name+' '+mode+' no automatic placement');
 }
 const afterModes=await page.evaluate(()=>{const s=window.qaStore.getState();return {gear:JSON.stringify(s.characters.find(c=>c.id===s.characterId).drakGear),commands:window.qaModeCommands,camera:window.qaCamera};});
 check(afterModes.gear===snapshot,name+' gear and inventory unchanged');check(!afterModes.commands.some(c=>['attack','drakSubdue','feedAnimal','drakPlace','drakFood','drakRecovery','drakCastSpell','drakActionSurge','drakOffHand','skill','pickup','useItem','toggleFly','mount','biomeSpell'].includes(c)),name+' no gameplay commands on switching',{commands:afterModes.commands});
 // Real server combat still governs action validation; a local incoming-state simulation
 // verifies presentation does not auto-switch. Restore the projected value immediately.
 const prior=await page.evaluate(()=>{const s=window.qaStore.getState(),me=s.room.state.players.get(s.room.sessionId);const old=me.drakInCombat;me.drakInCombat=!old;return old;});await page.waitForTimeout(400);check(await launcher.getAttribute('data-mode')==='exploration',name+' combat projection cannot auto-switch mode');await page.evaluate(old=>{const s=window.qaStore.getState();s.room.state.players.get(s.room.sessionId).drakInCombat=old;},prior);

 const map=page.locator('.drak-mobile-minimap canvas');const initialCamera=await page.evaluate(()=>window.qaCamera);await map.tap({position:{x:45,y:45}});await page.locator('.drak-minimap-clear').waitFor();const wp=await page.evaluate(()=>window.qaStore.getState().waypoint);check(wp&&Math.abs(wp.x)<3&&Math.abs(wp.z)<3,name+' map center sets scaled waypoint',{wp});
 const cameraBefore=await page.evaluate(()=>window.qaCamera);await page.screenshot({path:'qa-evidence/'+name+'-waypoint.png'});const waypoint=await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(e=>e.className.includes('left-1/2')&&e.title);const r=b?.getBoundingClientRect();const t=document.querySelector('.drak-target')?.getBoundingClientRect();return {cancel:r&&{x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom},target:t&&{x:t.x,y:t.y,right:t.right,bottom:t.bottom}};});check(!overlap(waypoint.cancel,waypoint.target),name+' floating waypoint cancel does not cover target',waypoint);const afterPin=await measure(page);for(const selector of ['.drak-menu-launcher','.drak-inventory-launcher']){const b=afterPin.boxes[selector];check(b&&await page.evaluate(({selector,b})=>document.elementFromPoint(b.x+b.w/2,b.y+b.h/2)?.closest(selector)===document.querySelector(selector),{selector,b}),name+' waypoint leaves '+selector+' reachable');}check(await page.locator('.drak-floating-waypoint-cancel').count()===1&&!await page.locator('.drak-floating-waypoint-cancel').isVisible(),name+' redundant floating cancel hidden');const clearBox=await page.locator('.drak-minimap-clear').boundingBox();check(clearBox&&clearBox.width>=44&&clearBox.height>=44,name+' minimap clear 44px',{clearBox});
 await page.locator('.drak-minimap-clear').tap();check(await page.evaluate(()=>window.qaStore.getState().waypoint===null),name+' map clear');check(await page.evaluate(()=>window.qaCamera)===initialCamera,name+' map tap does not emit camera drag');
 await page.locator('.drak-utility-toggle button').tap();m=await measure(page);await page.screenshot({path:'qa-evidence/'+name+'-tools.png'});check(!overlap(m.boxes['.drak-utility'],m.boxes['.drak-actions']),name+' tools not covering actions');
 const tools=m.boxes['.drak-utility'];for(const s of ['.drak-menu-launcher','.drak-inventory-launcher','.drak-attack','.drak-utility-toggle','.drak-target'])check(!overlap(tools,m.boxes[s]),name+' tools separate '+s,{tools,other:m.boxes[s]});
 if(engine===chromium&&w===568&&h===320){
 const panel=page.locator('.drak-utility');const r=await panel.boundingBox();const before=await panel.evaluate(e=>({top:e.scrollTop,max:e.scrollHeight-e.clientHeight}));
 check(before.max>0,name+' Tools overflow exists',before);
 const cdp=await context.newCDPSession(page);const x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height-12),distance=Math.max(24,r.height-24);
 for(let n=0;n<4;n++){await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=12;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:Math.round(y-distance*i/12)}]});await page.waitForTimeout(16);}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(300);}
 const after=await panel.evaluate(e=>({top:e.scrollTop,max:e.scrollHeight-e.clientHeight}));check(after.top>before.top&&after.top>=after.max-2,name+' native vertical Tools swipe reaches end',{before,after});const last=panel.locator('.drak-touch-button').last();check(await last.evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===e;}),name+' last tool reachable after native swipe');
 }
 const toolButtons=page.locator('.drak-utility .drak-touch-button');check(await toolButtons.count()>=4,name+' utility actions retained');for(const b of await toolButtons.all()){await b.scrollIntoViewIfNeeded();const hit=await b.evaluate(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===e};});check(hit.w>=44&&hit.h>=44&&hit.hit,name+' tool reachable '+await b.getAttribute('aria-label'),hit);}
 await page.locator('.drak-utility-toggle button').tap();await page.locator('.drak-inventory-launcher').tap();await page.locator('.drak-world-inventory').waitFor({timeout:12000});check(true,name+' actual inventory tap');await page.getByRole('button',{name:'Close inventory'}).click({timeout:12000});await page.locator('.drak-world-inventory').waitFor({state:'hidden',timeout:12000});
 const tip=page.locator('.drak-tutorial-tip');await tip.waitFor({timeout:12000});const buttons=tip.locator('button');for(const b of await buttons.all()){const hit=await b.evaluate(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===e};});check(hit.w>=44&&hit.h>=44&&hit.hit,name+' tutorial action target',hit);}
 await page.locator('.drak-menu-launcher').tap();await page.getByRole('dialog').first().waitFor();await page.screenshot({path:'qa-evidence/'+name+'-menu.png'});
 await page.getByRole('dialog').first().locator('button').first().tap();await page.getByRole('dialog').first().waitFor({state:'hidden',timeout:12000});
 const progress=tip.locator('.drak-tutorial-progress');const beforeStep=await progress.innerText();await tip.locator('button').nth(1).tap();await page.waitForFunction(previous=>{const el=document.querySelector('.drak-tutorial-progress');return el&&el.textContent!==previous;},beforeStep,{timeout:12000});check((await progress.innerText())!==beforeStep,name+' real tutorial Next advances');
 await tip.locator('button').first().tap();await tip.waitFor({state:'hidden',timeout:12000});check(await page.evaluate(()=>window.qaStore.getState().dismissedHints.includes('tutorial-finger-done')),name+' real tutorial Skip persists dismissal');

 }else{check(await page.locator('.drak-mobile-mode-launcher').count()===0,name+' desktop mobile selector absent');check(!m.boxes['.drak-mobile-minimap'],name+' no mobile map');check(m.slots.filter(x=>x.full).length===12,name+' desktop twelve visible');check(await page.locator('.drak-rail button:visible').count()===5,name+' desktop five rail shortcuts');await page.evaluate(()=>window.qaStore.getState().setWaypoint({x:0,z:0,label:'QA waypoint',icon:'📍'}));const floating=page.locator('button[title*="Cancel route"]');await floating.waitFor();check(await floating.isVisible(),name+' desktop floating waypoint visible');await floating.click();check(await page.evaluate(()=>window.qaStore.getState().waypoint===null),name+' desktop waypoint clear');await page.keyboard.press('b');await page.getByRole('button',{name:'Auto',exact:true}).waitFor();await page.getByRole('button',{name:'Auto',exact:true}).click();}
 check(errors.length===0,name+' no uncaught exceptions',{errors});
 }catch(e){failures.push(name+' runtime '+e.message);report(name,'runtime-error',{message:e.message,stack:e.stack,errors});try{if(page&&!page.isClosed()){report(name,'final-state',await page.evaluate(()=>({body:document.body.innerText.slice(0,1000),joined:!!window.qaStore?.getState().room})));await page.screenshot({path:'qa-evidence/'+name+'-failure.png'});}}catch{}}
 finally{try{if(page&&!page.isClosed())await page.evaluate(async()=>{await window.qaStore?.getState().room?.leave();});}catch(e){report(name,'leave-failed',{message:e.message});}await context?.close().catch(()=>{});await browser.close().catch(()=>{});}
}
const layouts=[[568,320,0,0,0],[667,375,0,0,0],[844,390,47,47,21],[932,430,59,59,21],[844,390,47,0,21],[844,390,0,47,21]];
const suite=process.env.QA_SUITE;
if(suite.startsWith('webkit-single-')){const i=Number(suite.split('-').at(-1));assert.ok(Number.isInteger(i)&&i>=0&&i<layouts.length);const [w,h,l,r,b]=layouts[i];await run(webkit,suite+'-'+w+'x'+h+'-'+l+'-'+r,w,h,true,[l,r,b]);}
else if(diagnostic){for(const [w,h,l,r,b] of layouts.slice(0,2))await run(webkit,process.env.QA_REV+'-webkit-'+w+'x'+h,w,h,true,[l,r,b]);}
else if(suite==='desktop')await run(chromium,process.env.QA_REV+'-desktop',1440,900,false,[0,0,0]);
else {const engine=suite.startsWith('webkit')?webkit:chromium;const group=Number(suite.split('-')[1]);for(const [w,h,l,r,b] of layouts.slice(group*2,group*2+2))await run(engine,suite+'-'+w+'x'+h+'-'+l+'-'+r,w,h,true,[l,r,b]);}
console.log(JSON.stringify({summary:failures}));if(failures.length)process.exitCode=1;
