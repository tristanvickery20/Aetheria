import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {seedExploration,exerciseExploration,explorationGeometry} from './core02d-exploration.mjs';
import {seedConstruction,exerciseConstruction} from './core02e-construction.mjs';
import {seedTaming,exerciseTaming} from './core02f-taming.mjs';
import {seedCrafting,exerciseCrafting} from './core02h-crafting.mjs';
import {seedContextual,exerciseContextual} from './core02jc-actions.mjs';
import {seedUnified,exerciseUnified,exercisePlaceArtwork} from './core02jd-inventory.mjs';
import {seedBuild3D,exerciseBuild3D} from './core02je-build3d.mjs';
import {exerciseTame3D} from './core02jf-tame3d.mjs';
import {seedDamage,exerciseDamage} from './core02jg-damage.mjs';
const {chromium,webkit}=createRequire(process.env.QA_BROWSER_PACKAGE)('playwright');
const base='http://127.0.0.1:2567',ui='http://127.0.0.1:5173';
const diagnostic=process.env.QA_DIAGNOSTIC==='1';
const actorClass=process.env.QA_CLASS??'fighter';
assert.ok(['fighter','wizard','novice'].includes(actorClass));
const report=(name,event,data={})=>console.log(JSON.stringify({name,event,...data}));
const scheme=url=>{try{return new URL(url).protocol}catch{return 'invalid'}};
assert.equal(process.env.QA_DISPOSABLE,'1');
assert.equal(process.env.DATABASE_URL,'postgresql://drak_ci:drak_ci_ephemeral@127.0.0.1:5432/drak_ci?schema=public');
await mkdir('qa-evidence',{recursive:true});
const failures=[];
function check(ok,label,details={}){console.log(JSON.stringify({check:label,pass:!!ok,...details}));if(!ok)failures.push(label);}
async function post(path,body,token){const r=await fetch(base+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});assert.ok(r.ok,path+' '+r.status);return r.json();}
async function actor(){const username='qa'+randomBytes(5).toString('hex'),password='TestA9!'+randomBytes(12).toString('hex');const reg=await post('/api/auth/register',{username,password,inviteCode:process.env.DRAK_PREVIEW_INVITE});const {character}=await post('/api/auth/characters',{name:username,job:actorClass,appearance:{race:'elf'}},reg.token);return {username,token:reg.token,character};}
async function measure(page){return page.evaluate(()=>{const rect=e=>{if(!e)return null;const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height};};const q=s=>document.querySelector(s),row=q('.drak-actions .drak-slot-row'),rr=rect(row);const boxes={};for(const s of ['.drak-player','.drak-target','.drak-rail','.drak-menu-launcher','.drak-inventory-launcher','.drak-mobile-minimap','.drak-minimap-surface','.drak-minimap-clear','.drak-joystick','.drak-attack','.drak-utility-toggle','.drak-utility','.drak-actions','.drak-compass','.drak-place-overlay'])boxes[s]=rect(q(s));return {mobile:matchMedia('(hover: none) and (pointer: coarse) and (orientation: landscape) and (min-width: 568px)').matches,viewport:[innerWidth,innerHeight],row:rr,scroll:row.scrollLeft,max:row.scrollWidth-row.clientWidth,slots:[...row.querySelectorAll('.drak-slot')].map(e=>{const r=rect(e);return {...r,full:r.x>=rr.x-.5&&r.right<=rr.right+.5,hit:document.elementFromPoint(r.x+r.w/2,r.y+r.h/2)?.closest('.drak-slot')===e,hitElement:document.elementFromPoint(r.x+r.w/2,r.y+r.h/2)?.className};}),boxes};});}
const overlap=(a,b)=>a&&b&&Math.min(a.right,b.right)-Math.max(a.x,b.x)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.y,b.y)>1;

async function combatGeometry(page,name,w,h,notch){
 const controls=await page.evaluate(()=>{
  const sels=['.drak-attack .drak-primary','.drak-combat-ability','.drak-mobile-mode-launcher','.drak-actions .drak-slot-row','.drak-joystick'];
  return sels.flatMap(s=>[...document.querySelectorAll(s)].map(e=>{const r=e.getBoundingClientRect();const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {s,x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height,hit:e.contains(hit),label:e.getAttribute('aria-label'),inset:s.includes('ability')?getComputedStyle(e,'::before').top:null};}));
 });
 const primary=controls.find(x=>x.s==='.drak-attack .drak-primary'),arc=controls.filter(x=>x.s==='.drak-combat-ability');
 check(primary&&primary.w>=64&&primary.w<=72&&primary.h>=64&&primary.h<=72,name+' circular primary 64–72px',primary);
 check(arc.length===(actorClass==='wizard'?5:2),name+' correct class arc count',{arc});
 for(const x of arc){check(x.w>=44&&x.h>=44&&x.inset==='5px'&&x.hit&&x.x>=notch[0]&&x.right<=w-notch[1]+.5&&x.bottom<=h-notch[2]+.5,name+' ability target and circle '+x.label,x);
 for(const y of controls.filter(y=>y!==x))check(!overlap(x,y),name+' ability separate '+x.label+' '+(y.label??y.s),{x,y});}
 await page.screenshot({path:'qa-evidence/'+name+'-combat.png'});
}
async function exerciseCombat(page,context,engine,name,w,h,notch){
 const primary=page.locator('.drak-attack .drak-primary');
 const state=await page.evaluate(()=>{const s=window.qaStore.getState(),room=s.room;const target=[...room.state.monsters.values()].find(m=>m.kind==='wolf'&&!m.dead);if(!target)throw Error('no living wolf');if(!window.qaCombatCommands){window.qaCombatCommands=[];const send=room.send;room.send=function(type,...args){window.qaCombatCommands.push({type,payload:args[0]});return send.call(this,type,...args);};}window.qaStick=[];window.addEventListener('virtual-stick',e=>window.qaStick.push(e.detail));s.setTarget(null);return {targetId:target.id};});
 if(actorClass!=='novice'){
  await page.locator('.drak-mobile-mode-launcher').tap();const dialog=page.getByRole('dialog',{name:'Choose gameplay mode'});await dialog.getByRole('button',{name:'Combat',exact:true}).tap();await dialog.getByRole('button',{name:'Confirm mode'}).tap();await dialog.waitFor({state:'hidden'});
 }
 await page.waitForTimeout(350);
 check(await primary.isDisabled(),name+' primary disabled without selection');
 if(actorClass==='wizard')check(await page.locator('.drak-combat-ability:disabled').count()===5,name+' wizard spells disabled without target');
 await page.evaluate(id=>window.qaStore.getState().setTarget(id),state.targetId);
 await page.waitForTimeout(350);check(await primary.isEnabled(),name+' selected living target enables primary');
 const count=()=>page.evaluate(()=>window.qaCombatCommands.filter(x=>x.type==='attack').length);
 const initial=await count();
 if(engine===chromium){
  const cdp=await context.newCDPSession(page),stick=await page.locator('.drak-joystick').boundingBox(),p=await primary.boundingBox();
  const l={x:Math.round(stick.x+stick.width*.7),y:Math.round(stick.y+stick.height*.5),id:1},r={x:Math.round(p.x+p.width/2),y:Math.round(p.y+p.height/2),id:2};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[l]});
  await page.waitForTimeout(120);
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[l,r]});
  await page.waitForTimeout(100);
  // CDP touchEnd lists fingers to release, NOT fingers remaining.
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[r]});
  await page.waitForTimeout(150);
  const held=await page.evaluate(()=>window.qaStick.at(-1));
  check(held&&Math.hypot(held.x,held.y)>.05,name+' primary second thumb does not release joystick',{held});
  check(await count()===initial+1,name+' primary dispatches before movement thumb release');
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
  await cdp.detach();
  await page.waitForTimeout(250);
  const released=await page.evaluate(()=>window.qaStick.at(-1));check(released&&Math.hypot(released.x,released.y)===0,name+' joystick resets on owning touch release',{released});
 }else await primary.tap();
 check(await count()===initial+1,name+' primary sends exactly one command');
 const sent=await page.evaluate(()=>window.qaCombatCommands.filter(x=>x.type==='attack').at(-1));check(sent?.payload?.targetId===state.targetId,name+' selected target forwarded unchanged',{sent});
 // Pointer-cancel/off-control release must not replay a command.
 const beforeCancel=await count();
 await primary.evaluate(e=>{const q=e.getBoundingClientRect(),x=q.x+q.width/2,y=q.y+q.height/2;const p={pointerId:734,pointerType:'touch',button:0,bubbles:true,clientX:x,clientY:y};e.dispatchEvent(new PointerEvent('pointerdown',p));e.dispatchEvent(new PointerEvent('pointercancel',p));e.dispatchEvent(new PointerEvent('pointerup',p));});
 check(await count()===beforeCancel,name+' canceled combat gesture dispatches nothing');
 if(actorClass==='wizard'){
  const spell=page.getByRole('button',{name:'Combat: Fire Bolt',exact:true});
  check(await page.getByRole('button',{name:'Combat: Missile II',exact:true}).isDisabled()&&await page.getByRole('button',{name:'Combat: Missile III',exact:true}).isDisabled(),name+' unavailable higher spell slots visibly disabled');
  await spell.tap();
  const spells=await page.evaluate(()=>window.qaCombatCommands.filter(x=>x.type==='drakCastSpell'));
  check(spells.length===1&&spells[0].payload.spellId==='fire_bolt'&&spells[0].payload.targetId===state.targetId&&spells[0].payload.slot===0,name+' wizard actual existing spell command',spells);
 }else if(actorClass==='fighter'){
  check(await page.getByRole('button',{name:'Combat: Off-hand attack',exact:true}).isDisabled(),name+' offhand disabled without eligible dual attack');
  // Local incoming-state projection: server integration CI separately tests
  // actual Fighter recovery, attack, preferred gear and bonus-action rules.
  const prior=await page.evaluate(()=>{const s=window.qaStore.getState(),m=s.room.state.players.get(s.room.sessionId);const old=m.drakBonusReadyAt;m.drakBonusReadyAt=Date.now()+2500;return old;});
  await page.waitForTimeout(250);check(await page.locator('.drak-combat-countdown').count()>=1,name+' fighter bonus cooldown visible');
  await page.evaluate(old=>{const s=window.qaStore.getState();s.room.state.players.get(s.room.sessionId).drakBonusReadyAt=old;},prior);
 }
 if(actorClass!=='novice')await combatGeometry(page,name+'-active',w,h,notch);
}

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
 const explorationCase=name.endsWith('-gather')?'gather':name.endsWith('-npc')?'npc':null;
 const constructionCase=name.startsWith('construction-');
 const tamingCase=name.startsWith('taming-')?name.split('-')[1]:null;
 const craftingCase=name.startsWith('crafting-');
 const contextualCase=name.startsWith('contextual-');
 const unifiedCase=name.startsWith('unified-');
 const build3dCase=name==='build3d-chromium';
 const tame3dCase=name.startsWith('tame3d-')?name.split('-')[1]:null;
 if(explorationCase)await seedExploration(a,explorationCase);
 if(constructionCase||(touch&&(name.startsWith('hud-viewport-')||name.startsWith('hud-visual-3d-'))))await seedConstruction(a);
 if(tamingCase||tame3dCase)await seedTaming(a,tamingCase||tame3dCase);
 if(craftingCase)await seedCrafting(a);
 if(contextualCase&&touch)await seedContextual(a,name);
 if(unifiedCase){if(name==='unified-place')await seedConstruction(a);else await seedUnified(a,name);}
 if(build3dCase)await seedBuild3D(a);
 if(name==='damage2d')await seedDamage(a);
 check(a.character.job===actorClass,name+' real character class '+actorClass);
 await page.goto(ui,{waitUntil:'domcontentloaded'});await page.evaluate(async ({a,visual3d})=>{const {useStore}=await import('/src/store.ts');if(a.qaSlots)localStorage.setItem('drak.quickbar.v1.'+a.character.id,JSON.stringify(a.qaSlots));useStore.getState().setAuth(a.token,a.username,[a.character]);if(visual3d){useStore.getState().dismissHint('tutorial-finger-done');localStorage.setItem('onboarded:'+a.character.name,'1');}useStore.setState({characterId:a.character.id,viewMode:visual3d?'3d':'2d'});window.qaStore=useStore;window.qaCamera=0;window.addEventListener('drak-camera-drag',()=>window.qaCamera++);},{a,visual3d:name.startsWith('hud-visual-3d-')||name.startsWith('contextual-visual-')||build3dCase||!!tame3dCase});
 await page.locator('.drak-actions .drak-slot-row').first().waitFor({timeout:60000});
 await page.waitForTimeout(800);
 if(name==='damage2d'){await exerciseDamage(page,a,name,check);check(errors.length===0,name+' no uncaught exceptions',{errors});return;}
 if(tame3dCase){await exerciseTame3D(page,a,actor,tame3dCase,name,check,w,h,notch,context);check(errors.length===0,name+' no uncaught exceptions',{errors});return;}
 if(build3dCase){await exerciseBuild3D(page,a,actor,name,check,w,h,notch,context);check(errors.length===0,name+' no uncaught exceptions',{errors});return;}
 if(unifiedCase){if(name==='unified-place')await exercisePlaceArtwork(page,a,name,check,w,h,notch);else await exerciseUnified(page,a,name,check,w,h,notch,touch,context,engine===chromium);check(errors.length===0,name+' no uncaught exceptions',{errors});return;}
 if(contextualCase){await exerciseContextual(page,a,name,check,w,h,notch,touch);check(errors.length===0,name+' no uncaught exceptions',{errors});return;}
 if(name.startsWith('hud-visual-3d-')){
  await page.addStyleTag({content:'#game-canvas{--mh-left:'+Math.max(10,notch[0])+'px;--mh-right:'+Math.max(10,notch[1])+'px;--mh-top:8px;--mh-bottom:'+(10+notch[2])+'px}'});
  await page.locator('canvas[data-engine]').waitFor({timeout:60000});await page.waitForTimeout(3000);
  check(await page.evaluate(()=>window.qaStore.getState().viewMode==='3d'&&!!document.querySelector('canvas[data-engine]')),name+' actual Three.js world canvas');
  const launcher=page.getByRole('button',{name:'Change mode',exact:true});const dialog=page.getByRole('dialog',{name:'Choose gameplay mode'});
  const choose=async mode=>{await launcher.tap({timeout:30000});await dialog.getByRole('button',{name:mode,exact:true}).tap();await dialog.getByRole('button',{name:'Confirm mode'}).tap();await dialog.waitFor({state:'hidden'});};
  const select=async kind=>{await page.evaluate(kind=>{const s=window.qaStore.getState(),room=s.room,me=room.state.players.get(room.sessionId);const m=[...room.state.monsters.values()].filter(m=>!m.dead&&(kind==='resource'?m.id.startsWith('rn1:'):m.kind===kind)).sort((a,b)=>Math.hypot(a.pos.x-me.pos.x,a.pos.z-me.pos.z)-Math.hypot(b.pos.x-me.pos.x,b.pos.z-me.pos.z))[0];if(!m)throw Error('No live '+kind+' target');s.setTarget(m.id);},kind);await page.locator('.drak-target').waitFor();if(kind==='wolf')await page.locator('.drak-target [data-gothic-meter="torpor"]').waitFor();await page.waitForTimeout(350);};
  const capture=async mode=>{await page.waitForTimeout(300);const m=await measure(page);check(m.slots.filter(x=>x.full).length===4&&m.boxes['.drak-target']&&!overlap(m.boxes['.drak-target'],m.boxes['.drak-player'])&&!overlap(m.boxes['.drak-target'],m.boxes['.drak-rail']),name+' '+mode+' four slots and target clear');await page.screenshot({path:'qa-evidence/'+name+'-'+mode+'.png',timeout:30000});};
  await select('resource');await capture('exploration');await choose('Combat');await select('wolf');await capture('combat');await choose('Taming');await page.locator('.drak-tame-primary').waitFor();await capture('taming');await choose('Construction');await select('resource');await page.locator('.drak-construction-slot[data-item="timber_foundation_kit"]').tap();await page.locator('.drak-build-arc').waitFor();await capture('construction');await page.getByRole('button',{name:'Cancel',exact:true}).tap();check(errors.length===0,name+' no uncaught 3D exceptions',{errors});return;
 }
 if(name.startsWith('hud-viewport-')){
  if(!touch){
   const m=await measure(page);
   check(!m.mobile&&m.slots.filter(x=>x.full).length===12,name+' desktop twelve visible assignments');
   check(await page.locator('.drak-mobile-mode-launcher,.drak-mobile-minimap').count()===0,name+' desktop mobile controls absent');
   check(await page.locator('.drak-utility-toggle').count()===1,name+' desktop Tools preserved');
   if(process.env.QA_SHARED_HUD==='1')check(await page.locator('canvas[data-legacy-minimap="visible"]').count()===1,name+' desktop 2D legacy minimap retained');
   await page.keyboard.press('b');await page.getByRole('button',{name:'Auto',exact:true}).waitFor();
   await page.getByRole('button',{name:'Auto',exact:true}).click();
   if(process.env.QA_SHARED_HUD==='1'){check(await page.locator('.drak-compass').isVisible(),name+' desktop compass preserved');check(await page.getByRole('button',{name:'Short rest',exact:true}).isVisible(),name+' desktop short rest preserved');check(await page.getByRole('button',{name:'Long rest',exact:true}).isVisible(),name+' desktop long rest preserved');}
   await page.screenshot({path:'qa-evidence/'+name+'-desktop.png'});
   check(errors.length===0,name+' no uncaught errors',{errors});return;
  }
  // Simulate real iPhone safe areas without pretending to emulate browser chrome.
  await page.addStyleTag({content:'#game-canvas{--mh-left:'+Math.max(10,notch[0])+'px;--mh-right:'+Math.max(10,notch[1])+'px;--mh-top:8px;--mh-bottom:'+(10+notch[2])+'px}'});
  const launcher=page.getByRole('button',{name:'Change mode',exact:true});
  await launcher.waitFor();
  for(const height of [h,250,280,299,300,390]){
   await page.setViewportSize({width:w,height});
   await page.waitForFunction(h=>Math.abs(document.getElementById('game-canvas').getBoundingClientRect().height-h)<1,height);
   await page.waitForTimeout(180);
   const label=name+' '+w+'x'+height;
   let m=await measure(page);
   check(m.mobile&&m.viewport[1]===height,label+' compact layout active',m);
   check(m.slots.length===12&&m.slots.filter(x=>x.full).length===4,label+' twelve assigned, four visible');
   check(m.slots.slice(0,4).every(x=>x.w>=44&&x.h>=44&&x.hit),label+' four hit targets');
   check(await page.locator('.drak-utility-toggle,.drak-utility').count()===0,label+' no standalone Tools');
   check(await page.getByRole('button',{name:'Switch (B)',exact:true}).count()===0,label+' no desktop switch');
   check(await launcher.getAttribute('data-mode')==='exploration',label+' confirmed mode preserved across resize');
   if(process.env.QA_SHARED_HUD==='1')check(await page.locator('canvas[data-legacy-minimap="hidden"]').count()===1,label+' duplicate 2D map drawing disabled');
   if(process.env.QA_SHARED_HUD==='1'){check(!await page.locator('.drak-compass').isVisible()&&!await page.locator('.drak-player .drak-build-toggle').isVisible()&&!await page.locator('.drak-quests').isVisible(),label+' redundant HUD hidden');check(await page.locator('.drak-actions .drak-mode-switch').count()===0,label+' rest row removed');check(await page.locator('.drak-survival-meter').count()===3,label+' live survival meters retained');}
   for(const selector of ['.drak-mobile-minimap','.drak-menu-launcher','.drak-inventory-launcher','.drak-joystick','.drak-attack']){
    const b=m.boxes[selector];check(b&&b.w>=44&&b.h>=44&&b.x>=notch[0]-.5&&b.right<=w-notch[1]+.5&&b.bottom<=height-notch[2]+.5,label+' visible safe '+selector,{b});
   }
   if(height===250||height===390){
    await page.evaluate(()=>window.qaStore.getState().setWaypoint({x:0,z:0,label:'QA waypoint',icon:'📍'}));
    await page.locator('.drak-minimap-clear').waitFor();
    if(process.env.QA_SHARED_HUD==='1')check(!await page.locator('.drak-floating-waypoint-cancel').isVisible()&&!await page.locator('.drak-minimap-label').isVisible(),label+' waypoint banner removed but clear retained');
    await launcher.tap();const dialog=page.getByRole('dialog',{name:'Choose gameplay mode'});
    await dialog.getByRole('button',{name:'Combat',exact:true}).tap();await dialog.getByRole('button',{name:'Confirm mode'}).tap();
    await dialog.waitFor({state:'hidden'});
    await page.locator('.drak-combat-arc').waitFor();
    const bounds=await page.evaluate(()=>{
     const rect=e=>{const r=e.getBoundingClientRect();return {name:e.className,x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};};
     return [...document.querySelectorAll('.drak-combat-ability,.drak-attack .drak-primary,.drak-minimap-clear,.drak-minimap-surface,.drak-mobile-mode-launcher,.drak-actions .drak-slot-row,.drak-joystick,.drak-inventory-launcher,.drak-menu-launcher')].map(rect);
    });
    const arc=bounds.filter(x=>String(x.name).includes('drak-combat-ability'));
    check(arc.length===5,label+' wizard arc retained',{arc});
    for(const x of arc){check(x.w>=44&&x.h>=44&&x.hit&&x.x>=notch[0]-.5&&x.right<=w-notch[1]+.5&&x.bottom<=height-notch[2]+.5,label+' reachable arc target',x);for(const y of bounds.filter(y=>y!==x))check(!overlap(x,y),label+' nonoverlapping arc targets',{x,y});}
    const clear=bounds.find(x=>String(x.name).includes('drak-minimap-clear'));
    check(clear&&clear.w>=44&&clear.h>=44&&clear.hit,label+' reachable route clear',{clear});
    await page.locator('.drak-minimap-clear').tap();
    await launcher.tap();await dialog.getByRole('button',{name:'Exploration',exact:true}).tap();await dialog.getByRole('button',{name:'Confirm mode'}).tap();await dialog.waitFor({state:'hidden'});
   }
  }
  await page.setViewportSize({width:390,height:844});await launcher.waitFor({state:'detached'});
  check(await page.locator('.drak-mobile-minimap').count()===0,name+' portrait retains prior layout');
  await page.setViewportSize({width:w,height:h});await launcher.waitFor();
  check(await launcher.getAttribute('data-mode')==='exploration',name+' restores mobile mode on rotation');
  // Check the second arc affected by the short-height CSS, without placing
  // any structures or repeating accepted gameplay transactions.
  await page.setViewportSize({width:w,height:250});
  const tip=page.locator('.drak-tutorial-tip');
  await tip.waitFor({state:'visible'});
  await tip.locator('button').first().tap();await tip.waitFor({state:'hidden'});
  const toast=page.locator('.drak-onboarding-toast');await toast.waitFor({state:'visible'});
  const onboarding=await page.evaluate(()=>{
   const bounds=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};};
   return {toast:bounds(document.querySelector('.drak-onboarding-toast')),close:bounds(document.querySelector('.drak-onboarding-skip')),row:bounds(document.querySelector('.drak-actions .drak-slot-row'))};
  });
  check(!overlap(onboarding.toast,onboarding.row),name+' onboarding toast above hotbar at 250px',onboarding);
  check(onboarding.close.w>=44&&onboarding.close.h>=44&&onboarding.close.hit,name+' onboarding close reachable',onboarding.close);
  const withToast=await measure(page);
  check(withToast.slots.slice(0,4).every(x=>x.hit),name+' all four slots reachable with onboarding visible',withToast.slots.slice(0,4));
  await page.locator('.drak-onboarding-skip').tap();await toast.waitFor({state:'hidden'});
  let sharedAnchors=null;
  const readSharedAnchors=()=>page.evaluate(()=>Object.fromEntries(['.drak-joystick','.drak-actions .drak-slot-row','.drak-mobile-mode-launcher','.drak-mobile-minimap','.drak-inventory-launcher','.drak-menu-launcher'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return [s,[r.x,r.y,r.width,r.height]];})));
  const checkSharedAnchors=async mode=>{const actual=await readSharedAnchors();check(sharedAnchors&&Object.keys(actual).every(k=>actual[k].every((v,i)=>Math.abs(v-sharedAnchors[k][i])<1)),name+' shared anchor geometry '+mode,{actual,expected:sharedAnchors});};
  if(process.env.QA_GOTHIC==='1'){
   await page.setViewportSize({width:w,height:390});await page.waitForTimeout(200);
   const skin=await page.evaluate(async()=>{const b=document.querySelector('.drak-mobile-mode-launcher');const s=getComputedStyle(b.querySelector('span'),'::before');const raw=s.backgroundImage;const url=raw.match(/^url\([\"']?(.*?)[\"']?\)$/)?.[1];if(!url)return {raw,loaded:false};const im=new Image();im.src=url;try{await im.decode();return {raw,loaded:im.naturalWidth===192&&im.naturalHeight===192};}catch{return {raw,loaded:false}}});
   check(skin.loaded,name+' supplied icon atlas decoded',skin);
   if(process.env.QA_SHARED_HUD==='1'){
    await page.evaluate(()=>{const s=window.qaStore.getState(),room=s.room;const m=[...room.state.monsters.values()].find(m=>m.id.startsWith('rn1:')&&!m.dead);if(!m)throw Error('No live resource target');s.setTarget(m.id);});await page.locator('.drak-target').waitFor();
    check(await page.locator('.drak-target .drak-name').innerText()!=='',name+' real exploration target');
    const m=await measure(page);check(!overlap(m.boxes['.drak-target'],m.boxes['.drak-player'])&&!overlap(m.boxes['.drak-target'],m.boxes['.drak-rail']),name+' selected target clear of navigation');
    sharedAnchors=await readSharedAnchors();await page.locator('.drak-menu-launcher').tap();const menu=page.getByRole('dialog').filter({has:page.locator('.drak-menu-recovery')});await menu.waitFor();
    check(await menu.getByRole('button',{name:'Short rest',exact:true}).isVisible()&&await menu.getByRole('button',{name:'Long rest',exact:true}).isVisible(),name+' both rests in menu');
    await page.screenshot({path:'qa-evidence/'+name+'-rest-menu.png'});
    await page.evaluate(()=>{const s=window.qaStore.getState(),room=s.room;window.qaRestCommands=[];const send=room.send;room.send=function(type,...args){if(type==='drakRecovery')window.qaRestCommands.push(args[0]);return send.call(this,type,...args);};});
    for(const [kind,label] of [['short','Short rest'],['long','Long rest']]){
     const button=menu.getByRole('button',{name:label,exact:true});await button.scrollIntoViewIfNeeded();
     const before=await page.evaluate(()=>{const s=window.qaStore.getState(),me=s.room.state.players.get(s.room.sessionId);return {hp:me.hp,maxHp:me.maxHp,rest:me.drakRestKind,x:me.pos.x,z:me.pos.z};});
     await page.evaluate(()=>{window.qaRestFeedback=[];if(!window.qaRestFeedbackHook){const s=window.qaStore.getState();window.qaRestFeedbackHook=s.room.onMessage('drakRestFeedback',v=>window.qaRestFeedback.push(v.text));}});
     await button.tap();await page.waitForFunction(kind=>window.qaRestCommands?.includes(kind),kind);check(true,name+' actual '+kind+' rest command routed',before);
     await page.waitForFunction(kind=>{const s=window.qaStore.getState(),me=s.room.state.players.get(s.room.sessionId);return me.drakRestKind===kind||window.qaRestFeedback.length>0;},kind);
     const result=await page.evaluate(()=>{const s=window.qaStore.getState(),me=s.room.state.players.get(s.room.sessionId);return {active:me.drakRestKind,feedback:window.qaRestFeedback.slice()};});
     check(result.active===kind||result.feedback.some(t=>typeof t==='string'&&t.length>0),name+' actual '+kind+' server disposition',result);
     const cancel=menu.getByRole('button',{name:'Cancel '+label,exact:true});
     if(result.active===kind||await cancel.isVisible()){await cancel.waitFor();await cancel.tap();await page.waitForFunction(()=>window.qaRestCommands.includes('cancel'));await page.waitForFunction(()=>!window.qaStore.getState().room.state.players.get(window.qaStore.getState().room.sessionId).drakRestKind);check(true,name+' authoritative '+kind+' cancellation');}
     else check(!result.active,name+' server rejected '+kind+' without phantom rest',result);
    }
    await menu.locator('.drak-mobile-menu-scroll > div:first-child button').first().tap();await menu.waitFor({state:'hidden'});
    await page.evaluate(()=>window.qaStore.getState().setTarget(null));await page.locator('.drak-target').waitFor({state:'hidden'});check(true,name+' no target card with cleared selection');
    await page.evaluate(()=>{const s=window.qaStore.getState();s.setTarget([...s.room.state.monsters.values()].find(m=>m.id.startsWith('rn1:')&&!m.dead).id);});await page.locator('.drak-target').waitFor();
   }
   await page.screenshot({path:'qa-evidence/'+name+'-exploration-gothic.png'});
   await launcher.tap();const dlg=page.getByRole('dialog',{name:'Choose gameplay mode'});await dlg.getByRole('button',{name:'Combat',exact:true}).tap();await dlg.getByRole('button',{name:'Confirm mode'}).tap();await dlg.waitFor({state:'hidden'});await page.locator('.drak-combat-arc').waitFor();if(process.env.QA_SHARED_HUD==='1'){await page.evaluate(()=>{const s=window.qaStore.getState();const m=[...s.room.state.monsters.values()].find(m=>m.kind==='wolf'&&!m.dead);if(!m)throw Error('No live wolf');s.setTarget(m.id);});await page.locator('.drak-target [data-gothic-meter="torpor"]').waitFor();await checkSharedAnchors('combat');check(await page.locator('.drak-actions .drak-slot[title="Rest available in Menu"]').count()===2,name+' combat rest positions empty without remap');check(await page.locator('.drak-target [data-gothic-meter="torpor"]').isVisible(),name+' live wolf target');}
   await page.screenshot({path:'qa-evidence/'+name+'-combat-gothic.png'});
   await launcher.tap();await dlg.getByRole('button',{name:'Taming',exact:true}).tap();await dlg.getByRole('button',{name:'Confirm mode'}).tap();await dlg.waitFor({state:'hidden'});await page.locator('.drak-tame-arc').waitFor();if(process.env.QA_SHARED_HUD==='1'){await page.waitForFunction(()=>document.querySelector('.drak-tame-status')?.getAttribute('data-creature')==='Wolf');check(await page.locator('.drak-target').isVisible(),name+' taming selected wolf target');check(await page.locator('.drak-tame-primary[aria-label="Subdue"]').count()===1,name+' awake wolf subdue primary retained');await checkSharedAnchors('taming');}
   await page.screenshot({path:'qa-evidence/'+name+'-taming-gothic.png'});if(process.env.QA_SHARED_HUD==='1')await page.evaluate(()=>{const s=window.qaStore.getState();s.setTarget([...s.room.state.monsters.values()].find(m=>m.id.startsWith('rn1:')&&!m.dead).id);});
   await page.setViewportSize({width:w,height:250});
  }
  await launcher.tap();const dialog=page.getByRole('dialog',{name:'Choose gameplay mode'});
  await dialog.getByRole('button',{name:'Construction',exact:true}).tap();
  await dialog.getByRole('button',{name:'Confirm mode'}).tap();await dialog.waitFor({state:'hidden'});
  await page.locator('.drak-construction-slot[data-item="timber_foundation_kit"]').tap();
  const group=page.getByRole('group',{name:'Construction placement'});await group.waitFor();
  const constructionBounds=await page.evaluate(()=>['.drak-build-button','.drak-build-status','.drak-mobile-mode-launcher','.drak-actions .drak-slot-row','.drak-joystick','.drak-mobile-minimap','.drak-menu-launcher','.drak-inventory-launcher'].flatMap(s=>[...document.querySelectorAll(s)].map(e=>{const r=e.getBoundingClientRect();return {s,x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};})));
  const buildButtons=constructionBounds.filter(x=>x.s==='.drak-build-button');
  check(buildButtons.length===6,name+' six compact construction controls at 250px');
  for(const x of buildButtons){check(x.w>=44&&x.h>=44&&x.hit&&x.x>=notch[0]-.5&&x.right<=w-notch[1]+.5&&x.bottom<=250-notch[2]+.5,name+' construction control reachable',x);for(const y of constructionBounds.filter(y=>y!==x))check(!overlap(x,y),name+' construction target clear of '+y.s,{x,y});}
  if(process.env.QA_GOTHIC==='1'){await page.screenshot({path:'qa-evidence/'+name+'-construction-short-gothic.png'});await page.setViewportSize({width:w,height:390});await page.waitForTimeout(200);await page.screenshot({path:'qa-evidence/'+name+'-construction-gothic.png'});}
  if(process.env.QA_SHARED_HUD==='1'){check(await page.locator('.drak-target').isVisible(),name+' construction target card retained');await checkSharedAnchors('construction');const m=await measure(page);const disabled=await page.locator('.drak-build-button:disabled').first().evaluate(e=>({opacity:Number(getComputedStyle(e).opacity),disabled:e.disabled}));check(disabled.disabled&&disabled.opacity>=.75,name+' disabled construction controls readable');check(m.slots.filter(x=>x.full).length===4&&m.slots.slice(0,4).every(x=>x.hit),name+' construction strip still four reachable slots');}
  await group.getByRole('button',{name:'Cancel',exact:true}).tap();await group.waitFor({state:'hidden'});
  check(await group.count()===0,name+' preview cancellation retained');
  check(errors.length===0,name+' no uncaught errors',{errors});
  return;
 }
 if(craftingCase){await page.addStyleTag({content:'#game-canvas{--mh-left:'+Math.max(8,notch[0])+'px;--mh-right:'+Math.max(8,notch[1])+'px;--mh-bottom:'+Math.max(8,notch[2])+'px}'});await exerciseCrafting(page,a,name,check,w,h,notch,touch);check(errors.length===0,name+' no uncaught exceptions',{errors});return;}
 if(tamingCase){await page.addStyleTag({content:'#game-canvas{--mh-left:'+Math.max(10,notch[0])+'px;--mh-right:'+Math.max(10,notch[1])+'px;--mh-top:8px;--mh-bottom:'+(10+notch[2])+'px}'});await exerciseTaming(page,a,tamingCase,name,check,w,h,notch);check(errors.length===0,name+' no uncaught exceptions',{errors});return;}
 if(constructionCase){await page.addStyleTag({content:'#game-canvas{--mh-left:'+Math.max(10,notch[0])+'px;--mh-right:'+Math.max(10,notch[1])+'px;--mh-top:8px;--mh-bottom:'+(10+notch[2])+'px}'});await exerciseConstruction(page,a,name,check,w,h,notch);check(errors.length===0,name+' no uncaught exceptions',{errors});return;}
 if(explorationCase){await page.addStyleTag({content:'#game-canvas{--mh-left:'+Math.max(10,notch[0])+'px;--mh-right:'+Math.max(10,notch[1])+'px;--mh-top:8px;--mh-bottom:'+(10+notch[2])+'px}'});await exerciseExploration(page,a,explorationCase,name,check);check(errors.length===0,name+' no uncaught exceptions',{errors});return;}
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
 if(actorClass==='novice'){const rows=page.locator('.drak-actions .drak-slot-row');check(await rows.count()===2,name+' legacy ability and item rows retained');check(await page.getByLabel('Item slots',{exact:true}).locator('.drak-slot').count()===12,name+' legacy item slots retained');}
 await page.screenshot({path:'qa-evidence/'+name+'-initial.png'});
 check(m.slots.length===12,name+' twelve assignments');
 if(mobileExpected){
 check(m.mobile,name+' coarse landscape query');
 check(m.slots.filter(x=>x.full).length===4,name+' four full slots');
 check(m.slots.slice(0,4).every(x=>x.w>=44&&x.h>=44&&x.hit),name+' first four hit targets');
 if(actorClass!=='novice')await explorationGeometry(page,name,check);
 const controls=['.drak-menu-launcher','.drak-inventory-launcher','.drak-joystick','.drak-attack'];
 check(await page.locator('.drak-utility-toggle,.drak-utility').count()===0,name+' no standalone mobile Tools');
 for(const s of controls){const b=m.boxes[s];check(b&&b.x>=notch[0]-.5&&b.right<=w-notch[1]+.5&&b.bottom<=h-notch[2]+.5&&b.w>=44&&b.h>=44,name+' safe target '+s,{b});}
 for(let i=0;i<controls.length;i++)for(let j=i+1;j<controls.length;j++)check(!overlap(m.boxes[controls[i]],m.boxes[controls[j]]),name+' nonoverlap '+controls[i]+' '+controls[j]);
 if(engine===chromium){const cdp=await context.newCDPSession(page);const r=m.row;for(let n=0;n<4;n++){const y=Math.round(r.y+r.h/2),x=Math.round(r.right-12);await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=10;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:Math.round(x-(r.w-24)*i/10),y}]});await page.waitForTimeout(15);}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(450);}m=await measure(page);check(m.slots.at(-1).full&&m.scroll>0,name+' native touch swipe reaches slot 12',{scroll:m.scroll,max:m.max});}
 else{await page.locator('.drak-actions .drak-slot-row').evaluate(e=>e.scrollLeft=e.scrollWidth);await page.waitForTimeout(400);m=await measure(page);check(m.slots.at(-1).full,name+' WebKit scroll access (programmatic, not native swipe)',{scroll:m.scroll,max:m.max});}
 await page.screenshot({path:'qa-evidence/'+name+'-last.png'});
 if(actorClass!=='novice'){
 // CORE-02B: observe existing room commands without changing their behavior.
 const launcher=page.getByRole('button',{name:'Change mode',exact:true});
 const snapshot=await page.evaluate(()=>{const s=window.qaStore.getState(),room=s.room;window.qaModeCommands=[];window.qaCombatCommands=[];const send=room.send;room.send=function(type,...args){window.qaModeCommands.push(type);window.qaCombatCommands.push({type,payload:args[0]});return send.call(this,type,...args);};const gear=s.characters.find(c=>c.id===s.characterId).drakGear;return JSON.stringify(gear);});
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
  check(await page.locator('.drak-place-overlay,.drak-build-arc').count()===0,name+' '+mode+' no automatic placement');
  if(mode==='combat')await combatGeometry(page,name,w,h,notch);else check(await page.locator('.drak-combat-arc').count()===0,name+' no arc in '+mode);
  check(await page.locator('.drak-exploration-arc').count()===(mode==='exploration'?1:0),name+' exploration actions only in confirmed exploration');
  check(await page.locator('.drak-tame-arc').count()===(mode==='taming'?1:0),name+' taming actions only in confirmed taming');
 }
 const afterModes=await page.evaluate(()=>{const s=window.qaStore.getState();return {gear:JSON.stringify(s.characters.find(c=>c.id===s.characterId).drakGear),commands:window.qaModeCommands,camera:window.qaCamera};});
 check(afterModes.gear===snapshot,name+' gear and inventory unchanged');check(!afterModes.commands.some(c=>['attack','drakSubdue','feedAnimal','drakPlace','drakFood','drakRecovery','drakCastSpell','drakActionSurge','drakOffHand','skill','pickup','useItem','toggleFly','mount','biomeSpell'].includes(c)),name+' no gameplay commands on switching',{commands:afterModes.commands});
 // Real server combat still governs action validation; a local incoming-state simulation
 // verifies presentation does not auto-switch. Restore the projected value immediately.
 const prior=await page.evaluate(()=>{const s=window.qaStore.getState(),me=s.room.state.players.get(s.room.sessionId);const old=me.drakInCombat;me.drakInCombat=!old;return old;});await page.waitForTimeout(400);check(await launcher.getAttribute('data-mode')==='exploration',name+' combat projection cannot auto-switch mode');await page.evaluate(old=>{const s=window.qaStore.getState();s.room.state.players.get(s.room.sessionId).drakInCombat=old;},prior);

 }
 const map=page.locator('.drak-mobile-minimap canvas');const initialCamera=await page.evaluate(()=>window.qaCamera);await map.tap({position:{x:45,y:45}});await page.locator('.drak-minimap-clear').waitFor();const wp=await page.evaluate(()=>window.qaStore.getState().waypoint);check(wp&&Math.abs(wp.x)<3&&Math.abs(wp.z)<3,name+' map center sets scaled waypoint',{wp});
 const cameraBefore=await page.evaluate(()=>window.qaCamera);await page.screenshot({path:'qa-evidence/'+name+'-waypoint.png'});const waypoint=await page.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(e=>e.className.includes('left-1/2')&&e.title);const r=b?.getBoundingClientRect();const t=document.querySelector('.drak-target')?.getBoundingClientRect();return {cancel:r&&{x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom},target:t&&{x:t.x,y:t.y,right:t.right,bottom:t.bottom}};});check(!overlap(waypoint.cancel,waypoint.target),name+' floating waypoint cancel does not cover target',waypoint);const afterPin=await measure(page);for(const selector of ['.drak-menu-launcher','.drak-inventory-launcher']){const b=afterPin.boxes[selector];check(b&&await page.evaluate(({selector,b})=>document.elementFromPoint(b.x+b.w/2,b.y+b.h/2)?.closest(selector)===document.querySelector(selector),{selector,b}),name+' waypoint leaves '+selector+' reachable');}check(await page.locator('.drak-floating-waypoint-cancel').count()===1&&!await page.locator('.drak-floating-waypoint-cancel').isVisible(),name+' redundant floating cancel hidden');const clearBox=await page.locator('.drak-minimap-clear').boundingBox();check(clearBox&&clearBox.width>=44&&clearBox.height>=44,name+' minimap clear 44px',{clearBox});
 await page.locator('.drak-minimap-clear').tap();check(await page.evaluate(()=>window.qaStore.getState().waypoint===null),name+' map clear');check(await page.evaluate(()=>window.qaCamera)===initialCamera,name+' map tap does not emit camera drag');
 // Utilities now live inside the existing menu, not a separate overlay.
 await page.locator('.drak-menu-launcher').tap();const utilities=page.getByRole('group',{name:'World utilities'});await utilities.waitFor();
 const toolButtons=utilities.locator('button');check(await toolButtons.count()>=4,name+' menu utility actions retained');
 for(const tool of await toolButtons.all()){
  await tool.scrollIntoViewIfNeeded();
  const hit=await tool.evaluate(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===e};});
  check(hit.w>=44&&hit.h>=44&&hit.hit,name+' menu utility reachable '+await tool.getAttribute('aria-label'),hit);
 }
 if(actorClass==='fighter')check(await utilities.getByRole('button',{name:'Subdue',exact:true}).count()===0,name+' native mobile Subdue now lives in confirmed Taming');
 if(actorClass==='novice'){
  await utilities.getByRole('button',{name:'auto-pot',exact:true}).tap();
  const auto=page.locator('h3').filter({hasText:/auto/i});await auto.waitFor();check(await auto.isVisible(),name+' legacy auto-potion configuration reachable');
  await auto.locator('..').locator('button').tap();
 }
 await page.evaluate(()=>{window.qaRecenter=0;window.addEventListener('drak-camera-recenter',()=>window.qaRecenter++);});
 await utilities.getByRole('button',{name:'Camera',exact:true}).tap();
 await utilities.waitFor({state:'hidden'});check(await page.evaluate(()=>window.qaRecenter)===1,name+' Menu camera invokes existing action exactly once');
 await page.locator('.drak-inventory-launcher').tap();
 const inventory=actorClass==='novice'?page.getByRole('dialog').filter({has:page.getByRole('button',{name:'Close',exact:true})}):page.locator('.drak-world-inventory');
 await inventory.waitFor({timeout:12000});
 check(await page.evaluate(()=>window.qaStore.getState().inventoryOpen),name+' actual inventory tap');
 if(actorClass==='novice')check(await inventory.getByText('Bag',{exact:true}).isVisible(),name+' legacy Bag rendered');
 await inventory.getByRole('button',{name:actorClass==='novice'?'Close':'Close inventory',exact:true}).click({timeout:12000});
 await inventory.waitFor({state:'hidden',timeout:12000});
 check(!await page.evaluate(()=>window.qaStore.getState().inventoryOpen),name+' inventory closed');
 const tip=page.locator('.drak-tutorial-tip');await tip.waitFor({timeout:12000});const buttons=tip.locator('button');for(const b of await buttons.all()){const hit=await b.evaluate(e=>{const r=e.getBoundingClientRect();return {w:r.width,h:r.height,hit:document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===e};});check(hit.w>=44&&hit.h>=44&&hit.hit,name+' tutorial action target',hit);}
 await page.locator('.drak-menu-launcher').tap();await page.getByRole('dialog').first().waitFor();await page.screenshot({path:'qa-evidence/'+name+'-menu.png'});
 await page.getByRole('dialog').first().locator('button').first().tap();await page.getByRole('dialog').first().waitFor({state:'hidden',timeout:12000});
 const progress=tip.locator('.drak-tutorial-progress');const beforeStep=await progress.innerText();await tip.locator('button').nth(1).tap();await page.waitForFunction(previous=>{const el=document.querySelector('.drak-tutorial-progress');return el&&el.textContent!==previous;},beforeStep,{timeout:12000});check((await progress.innerText())!==beforeStep,name+' real tutorial Next advances');
 await tip.locator('button').first().tap();await tip.waitFor({state:'hidden',timeout:12000});check(await page.evaluate(()=>window.qaStore.getState().dismissedHints.includes('tutorial-finger-done')),name+' real tutorial Skip persists dismissal');
 await exerciseCombat(page,context,engine,name,w,h,notch);

 }else{check(await page.locator('.drak-mobile-mode-launcher').count()===0,name+' desktop mobile selector absent');check(!m.boxes['.drak-mobile-minimap'],name+' no mobile map');check(m.slots.filter(x=>x.full).length===12,name+' desktop twelve visible');check(await page.locator('.drak-combat-arc').count()===0,name+' desktop no circular ability projection');await page.locator('.drak-utility-toggle button').click();check(await page.locator('.drak-utility .drak-touch-button').count()>=4,name+' desktop Tools preserved');await page.locator('.drak-utility-toggle button').click();check(await page.locator('.drak-rail button:visible').count()===5,name+' desktop five rail shortcuts');await page.evaluate(()=>window.qaStore.getState().setWaypoint({x:0,z:0,label:'QA waypoint',icon:'📍'}));const floating=page.locator('button[title*="Cancel route"]');await floating.waitFor();check(await floating.isVisible(),name+' desktop floating waypoint visible');await floating.click();check(await page.evaluate(()=>window.qaStore.getState().waypoint===null),name+' desktop waypoint clear');if(actorClass!=='novice'){await page.keyboard.press('b');await page.getByRole('button',{name:'Auto',exact:true}).waitFor();await page.getByRole('button',{name:'Auto',exact:true}).click();}}
 check(errors.length===0,name+' no uncaught exceptions',{errors});
 }catch(e){failures.push(name+' runtime '+e.message);report(name,'runtime-error',{message:e.message,stack:e.stack,errors});try{if(page&&!page.isClosed()){report(name,'final-state',await page.evaluate(()=>({body:document.body.innerText.slice(0,1000),joined:!!window.qaStore?.getState().room})));await page.screenshot({path:'qa-evidence/'+name+'-failure.png'});}}catch{}}
 finally{try{if(page&&!page.isClosed())await page.evaluate(async()=>{await window.qaStore?.getState().room?.leave();});}catch(e){report(name,'leave-failed',{message:e.message});}await context?.close().catch(()=>{});await browser.close().catch(()=>{});}
}
const layouts=[[568,320,0,0,0],[667,375,0,0,0],[844,390,47,47,21],[932,430,59,59,21],[844,390,47,0,21],[844,390,0,47,21]];
const suite=process.env.QA_SUITE;
console.log(JSON.stringify({actorClass,suite}));
if(suite==='damage2d')await run(chromium,suite,844,390,true,[47,47,21]);
else if(suite.startsWith('tame3d-'))await run(chromium,suite,844,390,true,[47,47,21]);
else if(suite==='build3d-chromium')await run(chromium,suite,844,390,true,[47,47,21]);
else if(suite.startsWith('unified-')){if(suite.endsWith('desktop'))await run(chromium,suite,1440,900,false,[0,0,0]);else await run(suite.endsWith('webkit')?webkit:chromium,suite,844,390,true,[47,47,21]);}
else if(suite.startsWith('contextual-')){if(suite.endsWith('desktop'))await run(chromium,suite,1440,900,false,[0,0,0]);else await run(suite.endsWith('webkit')?webkit:chromium,suite,844,390,true,[47,47,21]);}
else if(suite.startsWith('hud-visual-3d-'))await run(chromium,suite,844,390,true,[47,47,21]);
else if(suite.startsWith('hud-viewport-')){if(suite.endsWith('desktop'))await run(chromium,suite,1440,900,false,[0,0,0]);else await run(suite.endsWith('webkit')?webkit:chromium,suite,844,260,true,[47,47,21]);}
else if(suite.startsWith('crafting-')){const engine=suite.includes('webkit')?webkit:chromium;if(suite==='crafting-desktop')await run(engine,suite,1440,900,false,[0,0,0]);else{const [w,h,l,r,b]=engine===webkit?layouts[2]:layouts[0];await run(engine,suite+'-'+w+'x'+h,w,h,true,[l,r,b]);}}
else if(suite.startsWith('taming-')){const engine=suite.endsWith('webkit')?webkit:chromium;const [w,h,l,r,b]=engine===webkit?layouts[2]:layouts[0];await run(engine,suite+'-'+w+'x'+h+'-'+l+'-'+r,w,h,true,[l,r,b]);}
else if(suite.startsWith('construction-')){const engine=suite.includes('webkit')?webkit:chromium;const group=Number(suite.split('-').at(-1));assert.ok(Number.isInteger(group)&&group>=0&&group<=2);for(let i=group*2;i<group*2+2;i++){const spec=process.env.QA_CONSTRUCTION_CASES;const focus=spec?Object.fromEntries(spec.split(',').map(s=>s.split(':')))[i]:'full';if(!focus)continue;process.env.QA_CONSTRUCTION_FOCUS=focus;const [w,h,l,r,b]=layouts[i];await run(engine,suite+'-'+w+'x'+h+'-'+l+'-'+r,w,h,true,[l,r,b]);}}
else if(suite.startsWith('exploration-')){const engine=suite.endsWith('webkit')?webkit:chromium;await run(engine,suite+'-gather',844,390,true,[47,47,21]);await run(engine,suite+'-npc',667,375,true,[0,0,0]);}
else if(suite.startsWith('webkit-single-')){const i=Number(suite.split('-').at(-1));assert.ok(Number.isInteger(i)&&i>=0&&i<layouts.length);const [w,h,l,r,b]=layouts[i];await run(webkit,suite+'-'+w+'x'+h+'-'+l+'-'+r,w,h,true,[l,r,b]);}
else if(diagnostic){for(const [w,h,l,r,b] of layouts.slice(0,2))await run(webkit,process.env.QA_REV+'-webkit-'+w+'x'+h,w,h,true,[l,r,b]);}
else if(suite==='desktop')await run(chromium,process.env.QA_REV+'-desktop',1440,900,false,[0,0,0]);
else {const engine=suite.startsWith('webkit')?webkit:chromium;const group=Number(suite.split('-')[1]);for(const [w,h,l,r,b] of layouts.slice(group*2,group*2+2))await run(engine,suite+'-'+w+'x'+h+'-'+l+'-'+r,w,h,true,[l,r,b]);}
console.log(JSON.stringify({summary:failures}));if(failures.length)process.exitCode=1;
