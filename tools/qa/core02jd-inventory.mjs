import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {seedCrafting} from './core02h-crafting.mjs';
const requireServer=createRequire(new URL('../../packages/server/package.json',import.meta.url));
const base='http://127.0.0.1:2567';
const read=async(a,kind='gear')=>{const r=await fetch(base+'/api/auth/characters/'+a.character.id+'/drak-'+kind,{headers:{Authorization:'Bearer '+a.token}});assert.ok(r.ok);return r.json();};
export async function seedUnified(a,name){
 await seedCrafting(a);
 const {PrismaClient}=requireServer('@prisma/client'),db=new PrismaClient();
 try{const row=await db.character.findUniqueOrThrow({where:{id:a.character.id}}),gear=JSON.parse(row.drakGearJson);
  gear.bag.berry=3;gear.bag.timber_foundation_kit=2;gear.bag.wood_axe=1;
  await db.character.update({where:{id:row.id},data:{drakGearJson:JSON.stringify(gear),hunger:45,hp:Math.max(1,row.maxHp-4),inventoryJson:JSON.stringify([{itemId:'hp_potion',qty:3}])}});
  a.character.drakGear=gear;
  if(name.endsWith('desktop'))a.qaSlots=[gear.slots.main_hand,...Array(11).fill(null)];
 }finally{await db.$disconnect();}
}
export async function exerciseUnified(page,a,name,check,w,h,notch,touch,context,isChromium){
 const act=async l=>{await l.scrollIntoViewIfNeeded();return touch?l.tap():l.click();};
 const capture=label=>page.screenshot({path:'qa-evidence/'+name+'-'+label+'.png',timeout:30000});
 const key='drak.quickbar.v1.'+a.character.id;
 const stored=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
 await page.addStyleTag({content:'#game-canvas{--mh-left:'+Math.max(10,notch[0])+'px;--mh-right:'+Math.max(10,notch[1])+'px;--mh-top:8px;--mh-bottom:'+(10+notch[2])+'px}'});
 const tip=page.locator('.drak-tutorial-tip');if(await tip.isVisible()){await act(tip.locator('button').first());await tip.waitFor({state:'hidden'});}
 const toast=page.locator('.drak-onboarding-toast');if(await toast.isVisible()){await act(toast.locator('.drak-onboarding-skip'));await toast.waitFor({state:'hidden'});}
 const root=page.getByRole('dialog',{name:'Character and inventory'}),strip=root.locator('.du-slot-row'),slot=i=>root.locator('[data-assign-slot="'+i+'"]'),bag=root.locator('.di-bag'),item=id=>bag.locator('[data-item="'+id+'"]').first();
 const open=async()=>{if(touch)await act(page.locator('.drak-inventory-launcher'));else await page.keyboard.press('i');await root.waitFor();await root.locator('.du-slot-row').waitFor();await root.getByRole('button',{name:'Close inventory',exact:true}).waitFor({state:'visible'});await page.waitForFunction(()=>!document.querySelector('.du-screen [aria-label="Close inventory"]')?.disabled);};
 const close=async()=>{await act(root.getByRole('button',{name:'Close inventory',exact:true}));await root.waitFor({state:'hidden'});};
 const tab=label=>act(root.getByRole('group',{name:'Inventory tabs'}).getByRole('button',{name:label,exact:true}));
 const gear0=(await read(a)).gear,k0=await read(a,'knowledge');
 check(await page.locator('.drak-actions .drak-slot[data-item=""]').count()===(touch?12:11),name+' gameplay starts empty or preserves saved assignment');
 await open();
 check(await root.locator('.di-slot').count()===13&&await root.locator('.di-model canvas').count()===1,name+' real character preview and 13 equipment slots');
 check(await root.locator('.du-essential').innerText().then(t=>t.includes('STR')&&t.includes('AC')),name+' live attributes and AC');
 const layout=await root.evaluate(e=>{const b=s=>{const r=e.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,r:r.right,b:r.bottom,w:r.width,h:r.height};};const row=e.querySelector('.du-slot-row'),rr=row.getBoundingClientRect();return {left:b('.du-character'),right:b('.di-bag'),strip:b('.du-slot-row'),screen:b('.du-screen'),full:[...row.children].filter(e=>{const r=e.getBoundingClientRect();return r.x>=rr.x-.5&&r.right<=rr.right+.5}).length,hit:[...row.children].slice(0,4).every(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))})};});
 check(layout.left.r<=layout.right.x&&layout.strip.y>=layout.right.b&&layout.full===(touch?4:12)&&layout.hit,name+' two panes and reachable assignment strip',layout);
 check(layout.screen.x>=notch[0]&&layout.screen.r<=w-notch[1]+.5&&layout.screen.b<=h-notch[2]+.5,name+' safe compact overlay',layout.screen);
 check(await root.locator('[data-assign-slot][data-item=""]').count()===(touch?12:11),name+' empty assignment slots retained');
 await page.locator('.di-model canvas').waitFor();await page.waitForTimeout(1000);
 if(touch)check(Math.abs((layout.strip.x+layout.strip.r)/2-w/2)<1,name+' hotbar centered beneath both panels',layout.strip);
 check(await item('hp_potion').count()===1&&await bag.locator('.di-items [data-item="hp_potion"]').count()===1,name+' healing potion in unified grid');
 await capture('inventory');
 await page.evaluate(()=>{const s=window.qaStore.getState(),room=s.room;window.qaUnified=[];const send=room.send;room.send=function(type,...args){if(['craft','drakFood','useItem','drakPlace','attack'].includes(type))window.qaUnified.push({type,payload:args[0]});return send.call(this,type,...args);};});
 const cmds=()=>page.evaluate(()=>window.qaUnified.length);
 // Tap assigns without equipping or consuming. Clear/swap are presentation only.
 await act(item('berry'));await act(slot(0));check((await stored())[0]==='berry',name+' tap assigns food');
 await act(item('wood_axe'));await act(slot(1));check((await stored())[1]==='wood_axe',name+' tap assigns tool');
 await act(slot(0));await act(slot(1));let v=await stored();check(v[0]==='wood_axe'&&v[1]==='berry',name+' swap occupied slots');
 await act(slot(1));await act(root.getByRole('button',{name:'Clear slot',exact:true}));check((await stored())[1]===null,name+' clear persists explicit null');
 // Touch drag handle uses actual touch events in Chromium; desktop drag uses native DnD.
 await act(item('berry'));
 if(touch&&isChromium){
  const cdp=await context.newCDPSession(page),src=await root.getByRole('button',{name:'Drag selected item to hotbar'}).boundingBox(),dst=await slot(2).boundingBox();
  const p={x:src.x+src.width/2,y:src.y+src.height/2},q={x:dst.x+dst.width/2,y:dst.y+dst.height/2};
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]});
  for(let i=1;i<=5;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:p.x+(q.x-p.x)*i/5,y:p.y+(q.y-p.y)*i/5}]});
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await cdp.detach();
 }else if(!touch){await item('berry').dragTo(slot(2));}
 else await act(slot(2));
 await page.waitForFunction(key=>JSON.parse(localStorage.getItem(key))[2]==='berry',key);
 check((await stored())[2]==='berry',name+(touch&&isChromium?' native touch drag assignment':touch?' WebKit tap alternative':' desktop drag assignment'));
 if(touch){
  if(isChromium){const cdp=await context.newCDPSession(page),r=await strip.boundingBox();const x=r.x+r.width-15,y=r.y+r.height/2;for(let n=0;n<3;n++){await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});for(let i=1;i<=5;i++){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:x-(r.width-30)*i/5,y}]});await page.waitForTimeout(25);}await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await page.waitForTimeout(300);}await cdp.detach();}
  else await strip.evaluate(e=>{e.scrollLeft=e.scrollWidth;});
  await page.waitForFunction(()=>{const r=document.querySelector('.du-slot-row'),s=r.querySelector('[data-assign-slot="11"]');return s.getBoundingClientRect().right<=r.getBoundingClientRect().right+.5;});
  check(await slot(11).evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),name+' last slot reachable');
 }
 await act(item('timber_foundation_kit'));await act(slot(11));check((await stored())[11]==='timber_foundation_kit',name+' assign slot twelve');
 check(JSON.stringify((await read(a)).gear)===JSON.stringify(gear0)&&await cmds()===0,name+' assignment swap clear consume no gear or actions');
 await capture('assigned');
 // Actual saved equip through existing API. Wizard and Fighter can both equip the held axe.
 await act(item('wood_axe'));await act(root.getByRole('button',{name:'Equip Main Hand',exact:true}));
 await page.waitForFunction(()=>{const s=window.qaStore.getState(),c=s.characters.find(c=>c.id===s.characterId);return c.drakGear.slots.main_hand==='wood_axe';});
 const equipped=(await read(a)).gear;check(equipped.slots.main_hand==='wood_axe'&&equipped.revision===gear0.revision+1,name+' authoritative equipped tool saved');
 // Actual consumption uses original food transaction.
 await act(item('berry'));await act(root.getByRole('button',{name:'Eat one',exact:true}));
 await page.waitForFunction(q=>{const s=window.qaStore.getState();return s.characters.find(c=>c.id===s.characterId).drakGear.bag.berry===q;},equipped.bag.berry-1);
 const fed=(await read(a)).gear;check(fed.bag.berry===2&&fed.revision===equipped.revision+1,name+' exactly one saved berry consumed');
 // Legacy potion stays separate from Drak gear; real supply count is authoritative.
 const potion=item('hp_potion');if(await potion.count()){
  await act(potion);await act(slot(3));check((await stored())[3]==='hp_potion',name+' legacy potion assignment');
  await act(potion);const drink=root.getByRole('button',{name:'Drink one',exact:true});
  if(await drink.isEnabled()){const before=await page.evaluate(()=>{const s=window.qaStore.getState(),p=s.room.state.players.get(s.room.sessionId);return {hp:p.hp,qty:[...p.inventory].filter(i=>i.itemId==='hp_potion').reduce((n,i)=>n+i.qty,0)};});await act(drink);await page.waitForFunction(q=>{const s=window.qaStore.getState(),p=s.room.state.players.get(s.room.sessionId);return [...p.inventory].filter(i=>i.itemId==='hp_potion').reduce((n,i)=>n+i.qty,0)===q;},before.qty-1);check(await page.evaluate(hp=>{const s=window.qaStore.getState();return s.room.state.players.get(s.room.sessionId).hp>hp;},before.hp),name+' real potion consumption and HP recovery');}
  else check(await page.evaluate(()=>{const s=window.qaStore.getState(),p=s.room.state.players.get(s.room.sessionId);return p.hp>=p.maxHp;}),name+' full health potion correctly disabled');
 }
 await tab('Crafting');await root.locator('.du-folders').waitFor();check(await root.locator('.du-character').isVisible()&&await strip.isVisible(),name+' character and hotbar retained in crafting');await capture('folders');
 await act(root.locator('[data-folder="tools"]'));const craft=root.getByRole('region',{name:'Gothic crafting'});await craft.locator('[data-recipe="recipe_wood_axe"]').waitFor();await act(craft.locator('[data-recipe="recipe_wood_axe"]'));
 check(await craft.locator('[data-material="wood_log"]').innerText().then(t=>t.includes('6 / 3')),name+' exact recipe material requirement');
 await act(craft.getByRole('button',{name:'Craft ×1',exact:true}));await act(craft.getByRole('button',{name:'Cancel',exact:true}));check(JSON.stringify((await read(a)).gear)===JSON.stringify(fed),name+' cancelled crafting spends nothing');
 await act(craft.getByRole('button',{name:'Craft ×1',exact:true}));await act(craft.getByRole('button',{name:'Confirm craft',exact:true}));
 await page.waitForFunction(()=>document.querySelector('[data-material="wood_log"]')?.textContent.includes('3 / 3'));
 const crafted=(await read(a)).gear;check(crafted.bag.wood_log===3&&(crafted.bag.wood_axe??0)===(fed.bag.wood_axe??0)+1&&crafted.revision===fed.revision+1,name+' real saved material debit and output');await capture('crafting');
 await tab('Engrams');const eng=root.getByRole('region',{name:'Engrams'});await eng.locator('[data-recipe="recipe_iron_pickaxe"]').waitFor();check(await eng.locator('[data-recipe]').count()===20,name+' all engrams and progression retained');
 await act(eng.locator('[data-recipe="recipe_iron_pickaxe"]'));await act(eng.getByRole('button',{name:'Learn · 1 pts',exact:true}));await act(eng.getByRole('button',{name:'Confirm learn',exact:true}));await eng.getByText('Recipe learned permanently.',{exact:true}).waitFor();const k=await read(a,'knowledge');check(k.points===k0.points-1&&k.state.learned.includes('recipe_iron_pickaxe'),name+' saved engram and point debit');await capture('engrams');
 await tab('Inventory');check(await root.locator('.di-bag [data-item="wood_axe"]').count()===1,name+' crafted output returned to bag');
 const assigned=await stored();await close();check(await page.locator('.drak-actions .drak-slot[data-item="wood_axe"]').count()===1,name+' gameplay strip reflects edited assignments');
 await open();check(JSON.stringify(await stored())===JSON.stringify(assigned)&&await slot(1).getAttribute('data-item')==='',name+' assignments and explicit empty persist on reopening');
 if(touch){await page.setViewportSize({width:w,height:250});await page.waitForTimeout(200);const m=await root.evaluate(e=>{const r=e.querySelector('.du-slot-row').getBoundingClientRect(),p=e.querySelector('.di-bag').getBoundingClientRect();return {h:r.height,b:r.bottom,pane:p.height};});check(m.h>=44&&m.b<=250-notch[2]+.5&&m.pane>=44,name+' reduced-height inventory retains usable pane and hotbar',m);await capture('short-landscape');await page.setViewportSize({width:w,height:h});}
 await close();
 if(touch){await act(page.getByRole('button',{name:'Change mode',exact:true}));const d=page.getByRole('dialog',{name:'Choose gameplay mode'});await act(d.getByRole('button',{name:'Combat',exact:true}));await act(d.getByRole('button',{name:'Confirm mode'}));await d.waitFor({state:'hidden'});check(await page.locator('.drak-context-primary[aria-label="Attack"]').count()===1&&await page.locator('.drak-combat-ability').count()>0,name+' combat abilities independent of editable slots');}
 else {await page.keyboard.press('b');await page.getByRole('button',{name:'Auto',exact:true}).waitFor();await page.getByRole('button',{name:'Auto',exact:true}).click();check(true,name+' desktop B and Auto retained');}
 // Fresh document read of existing localStorage, no server assignment grant.
 await page.reload({waitUntil:'domcontentloaded'});const reload=await page.evaluate(async({key,id,gear})=>{const {loadQuickbar}=await import('/src/ui/drakQuickbarAssignments.ts');return {stored:JSON.parse(localStorage.getItem(key)),loaded:loadQuickbar(id,gear)};},{key,id:a.character.id,gear:crafted});check(JSON.stringify(reload.stored)===JSON.stringify(assigned)&&JSON.stringify(reload.loaded)===JSON.stringify(assigned),name+' assignments survive fresh document reload');
}
export async function exercisePlaceArtwork(page,a,name,check,w,h,notch){
 await page.addStyleTag({content:'#game-canvas{--mh-left:'+notch[0]+'px;--mh-right:'+notch[1]+'px;--mh-top:8px;--mh-bottom:'+(10+notch[2])+'px}'});
 const toast=page.locator('.drak-onboarding-toast');if(await toast.isVisible()){await toast.locator('.drak-onboarding-skip').tap();await toast.waitFor({state:'hidden'});}
 await page.evaluate(async()=>{window.qaBuildView=await import('/src/scene/drakBuildPreview.ts');});
 await page.getByRole('button',{name:'Change mode',exact:true}).tap();const dialog=page.getByRole('dialog',{name:'Choose gameplay mode'});await dialog.getByRole('button',{name:'Construction',exact:true}).tap();await dialog.getByRole('button',{name:'Confirm mode'}).tap();await dialog.waitFor({state:'hidden'});
 await page.locator('.drak-construction-slot[data-item="timber_foundation_kit"]').tap();await page.waitForFunction(()=>window.qaBuildView.isBuildAiming());await page.evaluate(d=>window.qaBuildView.setBuildAimDirection(d.x,d.z),a.qaBuildDirection);
 await page.waitForFunction(()=>{const b=document.querySelector('.drak-build-confirm');return b&&!b.disabled&&document.querySelector('.drak-build-status')?.getAttribute('data-valid')==='true';});
 await page.getByRole('button',{name:'Lock snap',exact:true}).tap();await page.waitForFunction(()=>document.querySelector('.drak-build-status')?.getAttribute('data-locked')==='true'&&document.querySelector('.drak-build-status')?.getAttribute('data-valid')==='true');
 await page.evaluate(()=>window.qaStore.setState({viewMode:'3d'}));await page.locator('canvas[data-engine]').waitFor({timeout:60000});
 await page.waitForFunction(()=>document.querySelector('.drak-build-status')?.getAttribute('data-locked')==='true'&&document.querySelector('.drak-build-confirm')&&!document.querySelector('.drak-build-confirm').disabled,{},{timeout:30000});
 const art=await page.locator('.drak-build-confirm').evaluate(async e=>{const s=getComputedStyle(e),u=s.backgroundImage.match(/^url\(["']?(.*?)["']?\)$/)?.[1];if(!u)return {loaded:false,background:s.backgroundImage};const img=new Image();img.src=u;try{await img.decode();return {loaded:img.naturalWidth>0,background:s.backgroundImage,disabled:e.disabled};}catch{return {loaded:false,background:s.backgroundImage};}});
 check(art.loaded&&!art.disabled&&art.background.includes('button-green-normal.svg'),name+' QA-02JC-01 enabled Place artwork decoded',art);
 await page.screenshot({path:'qa-evidence/'+name+'-enabled-place.png',timeout:30000});
 const before=(await read(a)).gear;await page.getByRole('button',{name:'Cancel',exact:true}).tap();check(JSON.stringify((await read(a)).gear)===JSON.stringify(before),name+' visual check spends no kit');
}
