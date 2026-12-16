import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const base='http://127.0.0.1:2567';
const requireServer=createRequire(new URL('../../packages/server/package.json',import.meta.url));
export async function seedExploration(a,kind){
 assert.equal(process.env.QA_DISPOSABLE,'1');
 assert.equal(process.env.DATABASE_URL,'postgresql://drak_ci:drak_ci_ephemeral@127.0.0.1:5432/drak_ci?schema=public');
 const {PrismaClient}=requireServer('@prisma/client'),db=new PrismaClient();
 try{
  const row=await db.character.findUniqueOrThrow({where:{id:a.character.id}});
  const gear=JSON.parse(row.drakGearJson);
  gear.bag.wood_axe=1;gear.bag.berry=2;
  const p=kind==='gather'?{posX:16,posZ:-2}:{posX:-5,posZ:-2};
  await db.character.update({where:{id:row.id},data:{...p,hp:Math.max(1,row.maxHp-4),hunger:45,inventoryJson:JSON.stringify([{itemId:'hp_potion',qty:3}]),drakGearJson:JSON.stringify(gear)}});
  if(kind==='gather')await db.drakResourceNode.upsert({where:{id:'rn1:field:tree_node:160:-20'},create:{id:'rn1:field:tree_node:160:-20',revision:1,remaining:6},update:{revision:1,remaining:6,respawnAt:null}});
  a.character.drakGear=gear;
  a.qaSlots=[gear.slots.main_hand,'wood_axe','berry','iron_pickaxe',...Array(7).fill(null),'wood_axe'];
 }finally{await db.$disconnect();}
}
export async function explorationGeometry(page,name,check){
 const a=await page.evaluate(()=>{
  const selectors=['.drak-explore-action button','.drak-attack .drak-primary','.drak-mobile-mode-launcher','.drak-actions .drak-slot-row','.drak-joystick'];
  return selectors.flatMap(s=>[...document.querySelectorAll(s)].map(e=>{const r=e.getBoundingClientRect();return {s,x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};}));
 });
 const actions=a.filter(x=>x.s==='.drak-explore-action button');
 check(actions.length===2,name+' two contextual exploration actions');
 for(const x of actions){
  check(x.w>=44&&x.h>=44&&x.hit,name+' exploration action reachable',x);
  for(const y of a.filter(y=>y!==x))check(!(Math.min(x.right,y.right)-Math.max(x.x,y.x)>1&&Math.min(x.bottom,y.bottom)-Math.max(x.y,y.y)>1),name+' exploration action nonoverlap '+y.s,{x,y});
 }
}
const state=page=>page.evaluate(()=>{const s=window.qaStore.getState(),m=s.room.state.players.get(s.room.sessionId);return {gear:s.characters.find(c=>c.id===s.characterId).drakGear,potions:[...m.inventory].filter(i=>i.itemId==='hp_potion').reduce((n,i)=>n+i.qty,0),hp:m.hp,hunger:m.hunger};});
export async function exerciseExploration(page,a,kind,name,check){
 await page.evaluate(()=>{const s=window.qaStore.getState(),room=s.room;window.qaExplore=[];const send=room.send;room.send=function(type,...args){window.qaExplore.push({type,payload:args[0]});return send.call(this,type,...args);};});
 const tip=page.locator('.drak-tutorial-tip');
 if(await tip.isVisible()){await tip.locator('button').first().tap();await tip.waitFor({state:'hidden'});}
 const group=page.getByRole('group',{name:'Exploration actions'});
 await group.waitFor();
 await explorationGeometry(page,name,check);
 const slot=id=>page.locator('.drak-explore-slot[data-item="'+id+'"]').first();
 const current=await state(page);
 check(await slot(current.gear.slots.main_hand).getAttribute('data-slot-state')==='equipped',name+' equipped item indicator');
 check(await slot(current.gear.slots.main_hand).locator('.drak-slot-count').innerText()==='1',name+' equipped total includes worn item');
 check(await slot('iron_pickaxe').isDisabled()&&await slot('iron_pickaxe').getAttribute('data-slot-state')==='missing',name+' missing assignment unavailable');
 check(await slot('berry').locator('.drak-slot-count').innerText()==='2',name+' food quantity');
 if(kind==='npc'){
  await group.getByRole('button',{name:'Talk',exact:true}).tap();
  await page.waitForFunction(()=>window.qaStore.getState().activeNpcId==='merchant_field');
  check(await page.getByText('Merchant Mira',{exact:false}).count()>0,name+' real existing Merchant dialog opens');
  check(await group.getByRole('button',{name:'Talk',exact:true}).isDisabled(),name+' interaction blocked while dialog open');
  return;
 }
 await slot('wood_axe').tap();
 await page.waitForFunction(()=>window.qaStore.getState().characters.find(c=>c.id===window.qaStore.getState().characterId).drakGear.slots.main_hand==='wood_axe');
 await page.waitForFunction(()=>document.querySelector('.drak-explore-slot[data-item="wood_axe"]')?.getAttribute('data-slot-state')==='equipped');
 check(await slot('wood_axe').getAttribute('data-slot-state')==='equipped',name+' actual equip reflected in quickbar');
 const gearBefore=(await state(page)).gear;
 check(gearBefore.bag.wood_axe===undefined,name+' tool moved from bag, not duplicated');
 const node='rn1:field:tree_node:160:-20';
 await page.waitForFunction(id=>{const s=window.qaStore.getState(),m=s.room.state.monsters.get(id);return m&&m.resourceRevision>=0&&!m.dead;},node);
 await page.evaluate(id=>window.qaStore.getState().setTarget(id),node);
 const gather=page.getByRole('button',{name:'Gather',exact:true});
 await gather.waitFor();
 await page.waitForFunction(()=>{const b=document.querySelector('.drak-attack .drak-primary');return b&&!b.disabled;});
 await gather.tap();
 await page.waitForFunction(before=>{const s=window.qaStore.getState();return (s.characters.find(c=>c.id===s.characterId).drakGear.bag.wood_log??0)>before;},gearBefore.bag.wood_log??0);
 const gathered=await state(page);
 check(gathered.gear.bag.wood_log===(gearBefore.bag.wood_log??0)+3,name+' authoritative axe gathering yield');
 check(await page.evaluate(id=>window.qaExplore.filter(x=>x.type==='attack'&&x.payload.targetId===id).length,node)===1,name+' gather dispatches existing Attack exactly once');
 await slot('berry').tap();
 await page.waitForFunction(()=>window.qaStore.getState().characters.find(c=>c.id===window.qaStore.getState().characterId).drakGear.bag.berry===1);
 await page.waitForFunction(before=>{const s=window.qaStore.getState();return s.room.state.players.get(s.room.sessionId).hunger>before;},gathered.hunger);
 await page.waitForFunction(()=>document.querySelector('.drak-explore-slot[data-item="berry"] .drak-slot-count')?.textContent==='1');
 const fed=await state(page);
 check(fed.hunger>gathered.hunger,name+' real food restores hunger');
 check(await slot('berry').locator('.drak-slot-count').innerText()==='1',name+' consumed food quantity updates');
 await group.getByRole('button',{name:'Potion · 3',exact:true}).tap();
 await page.waitForFunction(()=>{const s=window.qaStore.getState(),m=s.room.state.players.get(s.room.sessionId);return [...m.inventory].filter(i=>i.itemId==='hp_potion').reduce((n,i)=>n+i.qty,0)===2;});
 await page.waitForFunction(before=>{const s=window.qaStore.getState();return s.room.state.players.get(s.room.sessionId).hp>before;},fed.hp);
 await group.getByRole('button',{name:'Potion · 2',exact:true}).waitFor();
 const healed=await state(page);
 check(healed.hp>fed.hp,name+' existing healing potion effect');
 check(await group.getByRole('button',{name:'Potion · 2',exact:true}).isVisible(),name+' potion count updates');
 // Make one real ordinary drop through the existing server command, then pick
 // it up through the contextual button. No mocked server or injected grant.
 await page.evaluate(()=>{const s=window.qaStore.getState(),m=s.room.state.players.get(s.room.sessionId),i=[...m.inventory].findIndex(x=>x.itemId==='hp_potion');s.room.send('dropItem',{invIndex:i,qty:1});});
 await group.getByRole('button',{name:'Pickup',exact:true}).waitFor();
 await group.getByRole('button',{name:'Pickup',exact:true}).tap();
 await page.waitForFunction(()=>{const s=window.qaStore.getState(),m=s.room.state.players.get(s.room.sessionId);return [...m.inventory].filter(i=>i.itemId==='hp_potion').reduce((n,i)=>n+i.qty,0)===2;});
 check(await page.evaluate(()=>window.qaExplore.filter(x=>x.type==='pickup').length)===1,name+' pickup dispatches once');
 const response=await fetch(base+'/api/auth/characters/'+a.character.id+'/drak-gear',{headers:{Authorization:'Bearer '+a.token}});
 assert.ok(response.ok);const saved=await response.json();
 check(saved.gear.slots.main_hand==='wood_axe'&&saved.gear.bag.berry===1&&saved.gear.bag.wood_log===gathered.gear.bag.wood_log,name+' saved authoritative equipment, food, gathered resource');
 await page.screenshot({path:'qa-evidence/'+name+'-exploration.png'});
}
