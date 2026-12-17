import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const requireServer=createRequire(new URL('../../packages/server/package.json',import.meta.url));
const base='http://127.0.0.1:2567';
export async function seedCrafting(a){
 assert.equal(process.env.QA_DISPOSABLE,'1');
 assert.equal(process.env.DATABASE_URL,'postgresql://drak_ci:drak_ci_ephemeral@127.0.0.1:5432/drak_ci?schema=public');
 const {PrismaClient}=requireServer('@prisma/client'),db=new PrismaClient();
 try{
  const row=await db.character.findUniqueOrThrow({where:{id:a.character.id}}),gear=JSON.parse(row.drakGearJson);
  gear.bag.wood_log=6;gear.bag.stone_chunk=6;delete gear.bag.wood_axe;delete gear.bag.iron_pickaxe;delete gear.bag.arrows;
  await db.character.update({where:{id:row.id},data:{posX:1,posZ:0,hp:row.maxHp,exp:300,drakGearJson:JSON.stringify(gear)}});
  a.character.drakGear=gear;
 }finally{await db.$disconnect();}
}
async function read(a,kind){
 const r=await fetch(base+'/api/auth/characters/'+a.character.id+'/drak-'+kind,{headers:{Authorization:'Bearer '+a.token}});assert.ok(r.ok);return r.json();
}
export async function exerciseCrafting(page,a,name,check,w,h,notch,touch){
 const act=loc=>touch?loc.tap():loc.click();
 await page.evaluate(()=>{const room=window.qaStore.getState().room;window.qaCraftCommands=[];window.qaCraftReceipts=[];const send=room.send;room.send=function(type,...args){if(type==='craft')window.qaCraftCommands.push(args[0]);return send.call(this,type,...args);};room.onMessage('drakCraftResult',v=>window.qaCraftReceipts.push(v));});
 const tip=page.locator('.drak-tutorial-tip');if(await tip.isVisible()){await act(tip.locator('button').first());await tip.waitFor({state:'hidden'});}
 const initial=(await read(a,'gear')).gear,initialK=await read(a,'knowledge');
 const commandCount=()=>page.evaluate(()=>window.qaCraftCommands.length);
 const open=async()=>{if(touch)await act(page.locator('.drak-inventory-launcher'));else await page.keyboard.press('i');await page.locator('.drak-world-inventory').waitFor();await act(page.getByRole('group',{name:'Inventory tabs'}).getByRole('button',{name:'Engrams',exact:true}));await page.locator('.dc-list [data-recipe]').first().waitFor();};
 await open();
 const root=page.getByRole('region',{name:'Engrams'}),list=root.getByRole('region',{name:'Recipe catalog'}),detail=root.getByRole('region',{name:'Recipe requirements'}),search=root.getByRole('textbox',{name:'Search recipes'}),discipline=root.getByLabel('Crafting discipline'),filter=root.getByLabel('Recipe knowledge filter');
 const choose=async id=>{await act(list.locator('[data-recipe="'+id+'"]'));};
 const reset=async()=>{await search.fill('');await discipline.selectOption('all');await filter.selectOption('all');};
 const button=label=>root.getByRole('button',{name:label,exact:true});
 const chooseBySearch=async(id,q)=>{await reset();await search.fill(q);await choose(id);};
 check(await list.locator('[data-recipe]').count()===20,name+' full real engram catalog');
 const boxes=await root.evaluate(e=>{const b=s=>{const el=e.querySelector(s),r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height,hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};};return {list:b('.dc-catalog'),detail:b('.dc-detail'),close:(()=>{const el=document.querySelector('.du-screen [aria-label="Close inventory"]'),r=el.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height,hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};})(),search:b('[aria-label="Search recipes"]'),action:b('.dc-actions button'),scroll:e.querySelector('.dc-list').scrollHeight>e.querySelector('.dc-list').clientHeight};});
 check((boxes.list.right<=boxes.detail.x||boxes.list.bottom<=boxes.detail.y)&&boxes.list.h>45&&boxes.detail.h>45,name+' two usable crafting panes',boxes);
 for(const b of [boxes.close,boxes.search,boxes.action])check(b.h>=44&&b.hit&&b.x>=notch[0]&&b.right<=w-notch[1]+.5&&b.bottom<=h-notch[2]+.5,name+' reachable safe-area control',b);
 check(boxes.scroll||!touch,name+' mobile recipe catalog scrolls');
 await search.fill('wooden axe');check(await list.locator('[data-recipe]').count()===1,name+' name search');
 await search.fill('no recipe matches this');check(await list.getByText('No matching recipes.').isVisible(),name+' empty search state');
 await reset();await discipline.selectOption('smithing');check(await list.locator('[data-recipe]').count()===3,name+' discipline filter');
 await reset();await filter.selectOption('learned');check(await list.locator('[data-recipe]').count()===3,name+' learned filter');
 await filter.selectOption('unlearned');check(await list.locator('[data-recipe]').count()===17,name+' unlearned filter');
 await chooseBySearch('recipe_timber_wall','timber wall');check(await detail.getByText('Prerequisite recipes not learned',{exact:true}).isVisible(),name+' prerequisite reason');check(await button('Learn · 1 pts').isDisabled(),name+' prerequisites cannot be bypassed');
 await chooseBySearch('recipe_longsword','longsword');check(await detail.getByText('Character level too low',{exact:true}).isVisible(),name+' level requirement reason');
 await chooseBySearch('recipe_hp_potion','healing potion');check(await detail.getByText('Crafting not implemented for this recipe.',{exact:true}).count()>=1,name+' unsupported output honestly unavailable');
 await chooseBySearch('recipe_arrows','arrows');check(await detail.locator('[data-station="woodworking"]').getAttribute('data-met')==='false',name+' distant station unavailable');check(await detail.getByText('Required station unavailable.',{exact:true}).isVisible(),name+' station reason shown');
 await chooseBySearch('recipe_iron_pickaxe','iron pickaxe');
 await act(button('Learn · 1 pts'));check(await button('Confirm learn').isVisible(),name+' explicit learning confirmation');await act(button('Cancel'));
 check(JSON.stringify(await read(a,'knowledge'))===JSON.stringify(initialK),name+' cancelled learning spends nothing');
 await act(button('Learn · 1 pts'));await act(button('Confirm learn'));await root.getByText('Recipe learned permanently.',{exact:true}).waitFor();await button('Craft ×1').waitFor();
 const learned=await read(a,'knowledge');check(learned.points===initialK.points-1&&learned.state.revision===initialK.state.revision+1&&learned.state.learned.includes('recipe_iron_pickaxe'),name+' actual saved point debit and knowledge');
 await chooseBySearch('recipe_wood_axe','wooden axe');check(await detail.locator('[data-material="wood_log"]').innerText().then(t=>t.includes('6 / 3')),name+' exact material availability');
 check(await detail.locator('[data-station="hand"]').getAttribute('data-met')==='true',name+' hand crafting available');
 await act(button('Craft ×1'));check(await button('Confirm craft').isVisible(),name+' explicit crafting confirmation');
 await act(button('Cancel'));check(await commandCount()===0&&JSON.stringify((await read(a,'gear')).gear)===JSON.stringify(initial),name+' cancel and browsing spend nothing');
 await act(button('Craft ×1'));await act(button('Confirm craft'));
 await root.getByText('Crafted Wooden axe ×1',{exact:false}).waitFor({timeout:12000}).catch(async()=>{await root.locator('.dc-feedback').getByText(/Crafted .*×1/).waitFor();});
 const first=(await read(a,'gear')).gear;check(first.revision===initial.revision+1&&first.bag.wood_log===3&&first.bag.wood_axe===1,name+' exact authoritative material debit and output');check(await commandCount()===1,name+' one explicit command');
 await page.waitForFunction(()=>document.querySelector('[data-material="wood_log"]')?.textContent.includes('3 / 3'));
 await page.screenshot({path:'qa-evidence/'+name+'-craft.png'});
 await act(button('Craft ×1'));await act(button('Confirm craft'));await page.waitForFunction(()=>window.qaCraftReceipts.length===2);
 await page.waitForFunction(()=>document.querySelector('[data-material="wood_log"]')?.textContent.includes('0 / 3'));
 const second=(await read(a,'gear')).gear;check(second.revision===initial.revision+2&&(!second.bag.wood_log)&&second.bag.wood_axe===2,name+' second explicit batch persists');
 check(await button('Craft ×1').isDisabled()&&await detail.getByText('Not enough materials.',{exact:true}).isVisible(),name+' depleted recipe disabled with reason');
 check(await commandCount()===2,name+' no auto craft or bulk command');
 await act(page.getByRole('group',{name:'Inventory tabs'}).getByRole('button',{name:'Inventory',exact:true}));await page.locator('.di-bag .di-items').waitFor();check(await page.locator('.di-bag .di-items').getByText(/wooden axe/i).count()===1,name+' original inventory shows crafted item');
 await act(page.getByRole('button',{name:'Close inventory',exact:true}));await page.locator('.drak-world-inventory').waitFor({state:'hidden'});
 await open();await chooseBySearch('recipe_iron_pickaxe','iron pickaxe');check(await detail.getByText('Learned · Tools',{exact:true}).isVisible(),name+' learned recipe persists on reopen');
 await act(page.getByRole('button',{name:'Close inventory',exact:true}));await page.locator('.drak-world-inventory').waitFor({state:'hidden'});
}
