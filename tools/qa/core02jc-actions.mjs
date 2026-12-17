import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {seedConstruction} from './core02e-construction.mjs';
const base='http://127.0.0.1:2567';
const requireServer=createRequire(new URL('../../packages/server/package.json',import.meta.url));
export async function seedContextual(a,visual){
 await seedConstruction(a);
 assert.equal(process.env.QA_DISPOSABLE,'1');
 assert.equal(process.env.DATABASE_URL,'postgresql://drak_ci:drak_ci_ephemeral@127.0.0.1:5432/drak_ci?schema=public');
 const {PrismaClient}=requireServer('@prisma/client'),db=new PrismaClient();
 try{
  const row=await db.character.findUniqueOrThrow({where:{id:a.character.id}}),gear=JSON.parse(row.drakGearJson);
  gear.bag.wood_axe=1;gear.bag.berry=5;gear.bag.wolf_meat=5;
  // Real gear and kit fixture, no action or receipt mocked.
  await db.character.update({where:{id:a.character.id},data:{drakGearJson:JSON.stringify(gear),inventoryJson:JSON.stringify([{itemId:'hp_potion',qty:3}])}});
  a.character.drakGear=gear;a.qaSlots=['timber_foundation_kit','timber_wall_kit','wood_axe',gear.slots.main_hand,'berry','wolf_meat',...Array(6).fill(null)];
 }finally{await db.$disconnect();}
}
const saved=async a=>{const r=await fetch(base+'/api/auth/characters/'+a.character.id+'/drak-gear',{headers:{Authorization:'Bearer '+a.token}});assert.ok(r.ok);return (await r.json()).gear;};
const rect=e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height];};
export async function exerciseContextual(page,a,name,check,w,h,notch,touch){
 const visual=name.includes('visual');
 if(!touch){
  check(await page.locator('.drak-context-primary').count()===0,name+' desktop retains original action component');
  check(await page.locator('.drak-attack .drak-primary').isVisible(),name+' desktop attack retained');
  await page.keyboard.press('b');await page.getByRole('button',{name:'Auto',exact:true}).waitFor();await page.getByRole('button',{name:'Auto',exact:true}).click();
  check(await page.locator('.drak-actions .drak-slot-row .drak-slot').count()===12,name+' desktop 12 slots');
  check(await page.getByRole('button',{name:'Short rest',exact:true}).isVisible(),name+' desktop rest retained');return;
 }
 await page.addStyleTag({content:'#game-canvas{--mh-left:'+notch[0]+'px;--mh-right:'+notch[1]+'px;--mh-top:8px;--mh-bottom:'+(10+notch[2])+'px}'});
 const tip=page.locator('.drak-tutorial-tip');if(await tip.isVisible()){await tip.locator('button').first().tap();await tip.waitFor({state:'hidden'});}
 const toast=page.locator('.drak-onboarding-toast');if(await toast.isVisible()){await toast.locator('.drak-onboarding-skip').tap();await toast.waitFor({state:'hidden'});}
 if(visual){await page.locator('canvas[data-engine]').waitFor({timeout:60000});await page.waitForTimeout(2500);check(await page.evaluate(()=>window.qaStore.getState().viewMode==='3d'),name+' actual 3D scene');}
 await page.evaluate(async()=>{const s=window.qaStore.getState(),room=s.room;window.qaActionCommands=[];window.qaActionFeedback=[];window.qaBuildView=await import('/src/scene/drakBuildPreview.ts');const send=room.send;room.send=function(type,...args){if(['attack','drakPlace','drakSubdue','feedAnimal','drakCastSpell','pickup','useItem'].includes(type))window.qaActionCommands.push({type,payload:args[0]});return send.call(this,type,...args);};room.onMessage('drakCombatFeedback',v=>window.qaActionFeedback.push(v));s.setTarget(null);});
 const launch=page.getByRole('button',{name:'Change mode',exact:true}),dialog=page.getByRole('dialog',{name:'Choose gameplay mode'}),primary=page.locator('.drak-context-primary');
 const mode=async label=>{await launch.tap({timeout:30000});await dialog.getByRole('button',{name:label,exact:true}).tap();await dialog.getByRole('button',{name:'Confirm mode'}).tap();await dialog.waitFor({state:'hidden'});await page.waitForFunction(label=>document.querySelector('.drak-mobile-mode-launcher')?.getAttribute('data-mode')===label.toLowerCase(),label);};
 const select=async kind=>{const id=await page.evaluate(kind=>{const s=window.qaStore.getState(),room=s.room,p=room.state.players.get(room.sessionId);const m=[...room.state.monsters.values()].filter(m=>!m.dead&&(kind==='resource'?m.id.startsWith('rn1:'):m.kind===kind)).sort((a,b)=>Math.hypot(a.pos.x-p.pos.x,a.pos.z-p.pos.z)-Math.hypot(b.pos.x-p.pos.x,b.pos.z-p.pos.z))[0];if(!m)throw Error('No '+kind+' target');s.setTarget(m.id);return m.id;},kind);await page.locator('.drak-target').waitFor();await page.waitForTimeout(250);return id;};
 const modeIs=async value=>await launch.getAttribute('data-mode')===value;
 const snapshot=async(label,enabled)=>{const p=await primary.evaluate(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,disabled:e.disabled,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),opacity:Number(getComputedStyle(e).opacity),label:e.getAttribute('aria-label')};});check(await primary.count()===1&&p.label===label,name+' exactly one '+label+' primary',p);check(p.w===68&&p.h===68&&Math.abs(p.x-(w-notch[1]-68))<1&&Math.abs(p.y-(h-10-notch[2]-68))<1,name+' identical primary anchor '+label,p);check(p.hit,name+' '+label+' primary reachable',p);if(enabled!==undefined)check(p.disabled!==enabled,name+' '+label+' eligibility',p);if(p.disabled)check(p.opacity>=.75,name+' disabled primary legible',p);return p;};
 const circleGeometry=async label=>{const xs=await page.evaluate(()=>[...document.querySelectorAll('.drak-gothic-action,.drak-combat-ability')].filter(e=>e.getBoundingClientRect().width>0).map(e=>{const r=e.getBoundingClientRect();return {label:e.getAttribute('aria-label'),x:r.x,y:r.y,r:r.right,b:r.bottom,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};}));for(const x of xs){check(x.w>=44&&x.h>=44&&x.hit&&x.x>=notch[0]-.5&&x.r<=w-notch[1]+.5&&x.b<=h-notch[2]+.5,name+' '+label+' reachable '+x.label,x);for(const y of xs.filter(z=>z!==x))check(Math.min(x.r,y.r)-Math.max(x.x,y.x)<=1||Math.min(x.b,y.b)-Math.max(x.y,y.y)<=1,name+' '+label+' no overlap '+x.label+' / '+y.label);}};
 const screenshot=async label=>{if(visual)await page.screenshot({path:'qa-evidence/'+a.character.job+'-'+label+'.png',timeout:30000});};
 const cmds=()=>page.evaluate(()=>window.qaActionCommands.length);
 await snapshot('Interact');await select('resource');await snapshot('Gather');await circleGeometry('exploration');await screenshot('exploration');
 // Mode chosen by the player, not the kind of selected target.
 await mode('Combat');await snapshot('Attack');await select('wolf');await snapshot('Attack',true);await circleGeometry('combat');
 if(a.character.job==='wizard'){check(await page.locator('.drak-combat-ability[data-spell-art]').count()===5,name+' all wizard spells have mapped artwork');check(await page.locator('.drak-combat-ability[data-spell-art="missile"]').count()===3,name+' missile ranks preserved');}
 else check(await page.locator('.drak-combat-ability').count()>=2,name+' fighter class abilities retained');
 await screenshot('combat');
 await mode('Taming');await select('wolf');await snapshot('Subdue');await circleGeometry('taming');await screenshot('taming-subdue');
 await select('chicken');await snapshot('Feed');await screenshot('taming-feed');
 check(await page.locator('.drak-tame-button[aria-label="Inspect"]').count()===1,name+' explicit inspection retained');
 await page.getByRole('button',{name:'Cancel target',exact:true}).tap();await page.locator('.drak-target').waitFor({state:'hidden'});
 await mode('Construction');await snapshot('Place',false);const before=await saved(a),count=await cmds();
 await page.locator('.drak-construction-slot[data-item="timber_foundation_kit"]').tap();
 const group=page.getByRole('group',{name:'Construction placement'});await group.waitFor();
 await page.evaluate(d=>window.qaBuildView.setBuildAimDirection(d.x,d.z),a.qaBuildDirection);
 await snapshot('Place');await circleGeometry('construction');await screenshot('construction');
 check(await group.getByRole('button',{name:'Rotate',exact:true}).count()===1&&await group.getByRole('button',{name:'Lock snap',exact:true}).count()===1&&await group.getByRole('button',{name:'Near',exact:true}).count()===1&&await group.getByRole('button',{name:'Far',exact:true}).count()===1,name+' all five construction contextual controls retained');
 if(visual){check(await page.locator('canvas[data-engine]').count()===1,name+' genuine Three.js capture');return;}
 // Deterministic client projection tests: simulate schema transitions on the
 // disposable browser mirror only. No server mutation, no fake success receipt.
 const mark=await page.evaluate(()=>{const s=window.qaStore.getState(),p=s.room.state.players.get(s.room.sessionId);return {hp:p.hp,dead:p.dead,combat:p.drakInCombat};});
 const project=async patch=>{await page.evaluate(patch=>{const s=window.qaStore.getState(),p=s.room.state.players.get(s.room.sessionId);Object.assign(p,patch);},patch);await page.waitForTimeout(200);};
 const oldKit=await page.locator('.drak-construction-slot[aria-pressed="true"]').getAttribute('data-item');
 await launch.tap();await dialog.getByRole('button',{name:'Combat',exact:true}).tap();
 await project({drakInCombat:true,hp:Math.max(1,mark.hp-1)});
 check(await dialog.isVisible()&&await modeIs('construction'),name+' incoming damage/combat projection does not dismiss draft or change confirmed mode');
 await dialog.getByRole('button',{name:'Cancel',exact:true}).tap();await dialog.waitFor({state:'hidden'});
 check(await modeIs('construction')&&await group.count()===1&&await page.locator('.drak-construction-slot[aria-pressed="true"]').getAttribute('data-item')===oldKit,name+' kit and construction mode survive engagement');
 check(await primary.isDisabled(),name+' combat pauses Place under unchanged rule');
 await project({drakInCombat:mark.combat,hp:mark.hp});
 check(await group.count()===1&&await modeIs('construction'),name+' leaving combat restores selected controls');
 // Inventory interrupt cancels draft, not confirmed mode; unsafe preview cleared.
 await launch.tap();await dialog.getByRole('button',{name:'Taming',exact:true}).tap();
 await page.evaluate(()=>window.qaStore.getState().toggleInventory());await dialog.waitFor({state:'hidden'});
 check(await modeIs('construction'),name+' inventory interrupts only draft');
 await page.evaluate(()=>window.qaStore.setState({inventoryOpen:false,activeModal:null}));await launch.waitFor();await page.waitForFunction(()=>!document.querySelector('.drak-mobile-mode-launcher').disabled);
 await snapshot('Place',false);
 await launch.tap();await dialog.getByRole('button',{name:'Combat',exact:true}).tap();
 await project({dead:true,hp:0});await dialog.waitFor({state:'hidden'});
 check(await modeIs('construction')&&await launch.isDisabled(),name+' death cancels draft and disables launcher, retains manual mode');
 await project({dead:mark.dead,hp:mark.hp,drakInCombat:mark.combat});await page.waitForFunction(()=>!document.querySelector('.drak-mobile-mode-launcher').disabled);
 check(await modeIs('construction'),name+' respawn projection retains confirmed mode');
 // Native Escape/cancel and unexpected close must not commit a draft.
 await launch.tap();await dialog.getByRole('button',{name:'Combat',exact:true}).tap();await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});check(await modeIs('construction'),name+' native cancel preserves confirmed mode');
 await launch.tap();await dialog.getByRole('button',{name:'Taming',exact:true}).tap();await dialog.evaluate(d=>d.close());await dialog.waitFor({state:'hidden'});await page.waitForFunction(()=>document.querySelector('.drak-mobile-mode-launcher').getAttribute('aria-expanded')==='false');
 check(await modeIs('construction'),name+' native close reconciles draft');
 await mode('Exploration');await select('resource');await snapshot('Gather');
 for(const label of ['Combat','Taming','Construction','Exploration']){await mode(label);await project({drakInCombat:true});check(await modeIs(label.toLowerCase()),name+' confirmed '+label+' not overridden by combat');await project({drakInCombat:mark.combat});}
 check(await cmds()===count,name+' no action dispatched by mode changes or damage projection');
 const after=await saved(a);check(after.revision===before.revision&&after.bag.timber_foundation_kit===before.bag.timber_foundation_kit,name+' no inventory or kit consumption');
 // Short-landscape geometry specifically exercises the shared primary anchor.
 await page.setViewportSize({width:w,height:250});await page.waitForTimeout(250);const p=await primary.boundingBox();check(p&&p.width===68&&p.height===68&&Math.abs(p.y-(250-10-notch[2]-68))<1,name+' primary anchor retained at 250px',p);
}
