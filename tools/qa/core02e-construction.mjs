import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {MAPS,MONSTERS,planDrakBuild,drakBuildWorldContext,drakAimPlacement,drakBuildObstacles} from '../../packages/shared/dist/index.js';
const requireServer=createRequire(new URL('../../packages/server/package.json',import.meta.url));
const base='http://127.0.0.1:2567';
const foundation='timber_foundation_kit',wall='timber_wall_kit';
export async function seedConstruction(a){
 assert.equal(process.env.QA_DISPOSABLE,'1');
 assert.equal(process.env.DATABASE_URL,'postgresql://drak_ci:drak_ci_ephemeral@127.0.0.1:5432/drak_ci?schema=public');
 const {PrismaClient}=requireServer('@prisma/client'),db=new PrismaClient();
 try{
  const row=await db.character.findUniqueOrThrow({where:{id:a.character.id}}),gear=JSON.parse(row.drakGearJson);
  const existing=await db.drakStructure.findMany({where:{mapId:'field'}});
  const pieces=existing.map(p=>({...p,edge:p.edge??undefined,supportId:p.supportId??undefined}));
  let site,aimDirection,buildSite,best=-Infinity;
  const threats=MAPS.field.spawns.filter(m=>(MONSTERS[m.kind]?.aggroRange??0)>0);
  for(let ix=-18;ix<=18;ix++)for(let iz=-18;iz<=18;iz++){
   for(const d of [{x:0,z:1},{x:1,z:0},{x:0,z:-1},{x:-1,z:0}]){
    const point={x:ix*4,z:iz*4},position={x:point.x-4*d.x,z:point.z-4*d.z};
    const ctx=drakBuildWorldContext(row.id,'field',position);
    if(pieces.some(p=>drakBuildObstacles(p).some(o=>Math.hypot(o.x-position.x,o.z-position.z)<o.r+.3)))continue;
    const foundationPlan=planDrakBuild({kind:'foundation',ix,iz},pieces,ctx);
    if(!foundationPlan.ok)continue;
    const support={...foundationPlan.piece,id:'fixture-plan-only'};
    const withSupport=[...pieces,support];
    const wallContext={...ctx,actorBlocked:p=>drakBuildObstacles(p).some(o=>Math.hypot(o.x-position.x,o.z-position.z)<o.r+.3)};
    const aim0=drakAimPlacement('wall',point,withSupport,wallContext,0);
    const aim1=drakAimPlacement('wall',point,withSupport,wallContext,1);
    if(!aim0||!aim1||!planDrakBuild(aim0.command,withSupport,wallContext).ok||!planDrakBuild(aim1.command,withSupport,wallContext).ok)continue;
    const margin=Math.min(100,...threats.map(m=>Math.hypot(m.x-position.x,m.z-position.z)-(MONSTERS[m.kind]?.aggroRange??0)));
    if(margin>best&&margin>0){best=margin;site=position;aimDirection=d;buildSite={ix,iz};}
   }
  }
  assert.ok(site,'no safe authored foundation and adjacent wall sockets');
  gear.bag[foundation]=1;gear.bag[wall]=2;gear.bag.timber_roof_kit=1;
  await db.character.update({where:{id:row.id},data:{posX:site.x,posZ:site.z,drakGearJson:JSON.stringify(gear)}});
  a.qaBuildDirection=aimDirection;a.qaBuildSite=buildSite;console.log(JSON.stringify({constructionFixture:{site,buildSite,margin:best}}));
  a.character.drakGear=gear;
  a.qaSlots=[foundation,wall,'timber_roof_kit',gear.slots.main_hand,...Array(8).fill(null)];
 }finally{await db.$disconnect();}
}
const saved=async a=>{const r=await fetch(base+'/api/auth/characters/'+a.character.id+'/drak-gear',{headers:{Authorization:'Bearer '+a.token}});assert.ok(r.ok);return (await r.json()).gear;};
const count=page=>page.evaluate(()=>window.qaBuild.filter(x=>x.type==='drakPlace').length);
const preview=page=>page.evaluate(()=>window.qaBuildView.getBuildPreview());
const direction=async(page,x,z)=>{await page.waitForFunction(()=>window.qaBuildView.isBuildAiming());await page.evaluate(({x,z})=>window.qaBuildView.setBuildAimDirection(x,z),{x,z});};
const waitPreview=(page,valid,expected=null)=>page.waitForFunction(({valid,expected})=>{const p=window.qaBuildView.getBuildPreview();return !!p&&p.valid===valid&&document.querySelector('.drak-build-status')?.getAttribute('data-valid')===String(valid)&&(!expected||(p.piece.kind===expected.kind&&p.piece.ix===expected.ix&&p.piece.iz===expected.iz));},{valid,expected});
const mode=async(page,label)=>{await page.getByRole('button',{name:'Change mode',exact:true}).tap();const d=page.getByRole('dialog',{name:'Choose gameplay mode'});await d.getByRole('button',{name:label,exact:true}).tap();await d.getByRole('button',{name:'Confirm mode'}).tap();await d.waitFor({state:'hidden'});};
export async function exerciseConstruction(page,a,name,check,w,h,notch){
 await page.evaluate(async()=>{window.qaBuildView=await import('/src/scene/drakBuildPreview.ts');const s=window.qaStore.getState(),room=s.room;window.qaBuild=[];const send=room.send;room.send=function(type,...args){window.qaBuild.push({type,payload:args[0]});return send.call(this,type,...args);};});
 const tip=page.locator('.drak-tutorial-tip');if(await tip.isVisible()){await tip.locator('button').first().tap();await tip.waitFor({state:'hidden'});}
 const first=await saved(a),d=a.qaBuildDirection,foundationExpected={kind:'foundation',...a.qaBuildSite},wallExpected={kind:'wall',...a.qaBuildSite};
 const aimAtSite=()=>direction(page,d.x,d.z),aimAway=()=>direction(page,-d.x,-d.z);
 check(await page.locator('.drak-explore-slot[data-item="'+foundation+'"]').isDisabled(),name+' kit requires Construction');
 await mode(page,'Construction');
 const group=page.getByRole('group',{name:'Construction placement'}),slot=id=>page.locator('.drak-construction-slot[data-item="'+id+'"]');
 check(await group.count()===0&&await count(page)===0,name+' mode transition does not auto-place');
 check(await slot(a.character.drakGear.slots.main_hand).isDisabled(),name+' non-kit cannot activate in Construction');
 await slot(foundation).tap();await group.waitFor();
 await aimAtSite();await waitPreview(page,true,foundationExpected);
 const status=group.locator('.drak-build-status');
 check(await status.getAttribute('data-valid')==='true',name+' valid preview status');
 check(await page.locator('.drak-place-overlay').count()===0,name+' no oversized placement panel');
 const boxes=await page.evaluate(()=>['.drak-build-button','.drak-mobile-mode-launcher','.drak-actions .drak-slot-row','.drak-joystick','.drak-menu-launcher','.drak-inventory-launcher','.drak-mobile-minimap'].flatMap(s=>[...document.querySelectorAll(s)].map(e=>{const r=e.getBoundingClientRect();return {s,x:r.x,y:r.y,right:r.right,bottom:r.bottom,w:r.width,h:r.height,hit:e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};})));
 const controls=boxes.filter(x=>x.s==='.drak-build-button');
 check(controls.length===6,name+' six compact contextual controls');
 for(const x of controls){check(x.w>=44&&x.h>=44&&x.hit&&x.x>=notch[0]&&x.right<=w-notch[1]+.5&&x.bottom<=h-notch[2]+.5,name+' control reachable in safe area',x);for(const y of boxes.filter(y=>y!==x))check(!(Math.min(x.right,y.right)-Math.max(x.x,y.x)>1&&Math.min(x.bottom,y.bottom)-Math.max(x.y,y.y)>1),name+' nonoverlap '+y.s,{x,y});}
 check(!await page.locator('.drak-attack .drak-primary').isVisible(),name+' attack replaced only during preview');
 const button=label=>group.getByRole('button',{name:label,exact:true});
 await button('Near').tap();await page.waitForFunction(()=>document.querySelector('.drak-build-status')?.getAttribute('data-distance')==='3');
 await button('Far').tap();await page.waitForFunction(()=>document.querySelector('.drak-build-status')?.getAttribute('data-distance')==='4');
 await waitPreview(page,true,foundationExpected);await button('Lock snap').tap();await button('Unlock snap').waitFor();await waitPreview(page,true,foundationExpected);const locked=await preview(page);await aimAway();
 await page.waitForTimeout(350);
 check(JSON.stringify((await preview(page))?.piece)===JSON.stringify(locked.piece),name+' snap lock retains aimed cell');
 await button('Unlock snap').tap();await aimAtSite();
 await button('Cancel').tap();await group.waitFor({state:'hidden'});
 await page.waitForFunction(()=>!window.qaBuildView.getBuildPreview());
 check(await count(page)===0&&JSON.stringify(await saved(a))===JSON.stringify(first),name+' preview adjustment and cancel spend nothing');
 if(process.env.QA_CONSTRUCTION_FOCUS==='preview'){await mode(page,'Exploration');check(await count(page)===0&&JSON.stringify(await saved(a))===JSON.stringify(first),name+' focused preview recheck spends nothing');return;}
 await slot(foundation).tap();await group.waitFor();await aimAtSite();await waitPreview(page,true,foundationExpected);
 const initial=await saved(a);
 const confirm=button('Place');
 await confirm.tap();
 await page.waitForFunction(({id,rev})=>{const s=window.qaStore.getState();return s.characters.find(c=>c.id===id).drakGear.revision>=rev&&[...s.room.state.structures].some(p=>p.ownerId===id&&p.buildKind==='foundation');},{id:a.character.id,rev:initial.revision+1});
 const one=await saved(a);
 check(!one.bag[foundation]&&one.revision===initial.revision+1&&await count(page)===1,name+' foundation confirmation consumes exactly one saved kit');
 check(await group.isVisible(),name+' selection retained after foundation placement');
 await waitPreview(page,false);
 await page.waitForFunction(()=>document.querySelector('.drak-build-status')?.textContent.includes('No kits left'));
 check(await confirm.isDisabled()&&await slot(foundation).isDisabled(),name+' exhausted foundation cannot dispatch');
 // First exercise rotation and cancellation, without spending either wall.
 await slot(wall).tap();await page.waitForFunction(()=>document.querySelector('.drak-build-status')?.getAttribute('data-kind')==='wall');
 await aimAtSite();await waitPreview(page,true,wallExpected);const before=await preview(page);
 await button('Rotate').tap();await page.waitForFunction(()=>document.querySelector('.drak-build-status')?.getAttribute('data-rotation')==='1');
 await page.waitForFunction(edge=>{const p=window.qaBuildView.getBuildPreview();return !!p&&p.piece.kind==='wall'&&p.piece.edge!==edge;},before.piece.edge);
 check((await preview(page)).piece.edge!==before.piece.edge,name+' existing wall socket rotation');
 await button('Cancel').tap();await group.waitFor({state:'hidden'});
 check(await count(page)===1&&(await saved(a)).bag[wall]===2,name+' cancel rotated wall consumes nothing');
 // The same selected wall remains active through two explicit placements.
 await slot(wall).tap();await page.waitForFunction(()=>document.querySelector('.drak-build-status')?.getAttribute('data-kind')==='wall');await aimAtSite();await waitPreview(page,true,wallExpected);
 await confirm.tap();
 await page.waitForFunction(({id,rev})=>{const s=window.qaStore.getState();return s.characters.find(c=>c.id===id).drakGear.revision>=rev&&[...s.room.state.structures].filter(p=>p.ownerId===id&&p.buildKind==='wall').length===1;},{id:a.character.id,rev:one.revision+1});
 const two=await saved(a);
 check(two.bag[wall]===1&&two.revision===one.revision+1&&await count(page)===2,name+' first wall confirmation spends one kit');
 await waitPreview(page,false);
 check(await group.isVisible()&&await confirm.isDisabled(),name+' continuous preview remains selected; occupied socket invalid');
 await page.waitForFunction(()=>!document.querySelector('.drak-build-button[aria-label="Rotate"]')?.disabled);
 await button('Rotate').tap();await waitPreview(page,true,wallExpected);await confirm.tap();
 await page.waitForFunction(({id,rev})=>{const s=window.qaStore.getState();return s.characters.find(c=>c.id===id).drakGear.revision>=rev&&[...s.room.state.structures].filter(p=>p.ownerId===id&&p.buildKind==='wall').length===2;},{id:a.character.id,rev:two.revision+1});
 const three=await saved(a);
 check(!three.bag[wall]&&three.revision===two.revision+1&&await count(page)===3,name+' continuous second wall confirmation and exhaustion');
 await page.waitForFunction(()=>document.querySelector('.drak-build-status')?.textContent.includes('No kits left'));
 check(await confirm.isDisabled()&&await slot(wall).isDisabled(),name+' no kits prevents confirmation');
 await slot('timber_roof_kit').tap();await page.waitForFunction(()=>document.querySelector('.drak-build-status')?.getAttribute('data-kind')==='roof');await aimAtSite();await waitPreview(page,false);
 check(await button('Place').isDisabled(),name+' unsupported roof invalid');
 await mode(page,'Exploration');await group.waitFor({state:'hidden'});
 await page.waitForFunction(()=>!window.qaBuildView.getBuildPreview());
 check(await count(page)===3&&(await saved(a)).bag.timber_roof_kit===1,name+' leaving Construction clears preview without spending');
 await page.screenshot({path:'qa-evidence/'+name+'-after.png'});
}
