import {describe,it,expect,vi,afterEach} from "vitest";
import {Player,Monster,ItemStack,createFighterProfile,createWizardProfile,makeDrakStarterGear,DRAK_SHORT_REST_MS,DRAK_LONG_REST_MS,DRAK_LONG_REST_INTERVAL_MS} from "@game/shared";
import {DrakRest} from "../services/DrakRest.js";
import {Inventory} from "../services/Inventory.js";
function setup(){
 const p=new Player();p.id="hero";p.job="fighter";p.drakRulesLevel=1;p.maxHp=12;p.hp=3;
 const profile=createFighterProfile("variant_human");
 const monsters:Monster[]=[];const feedback=vi.fn(),persist=vi.fn();let moving=false;
 const rest=new DrakRest({profile:()=>profile,monsters:()=>monsters,mapId:()=>"field",moving:()=>moving,recentAttack:()=>false,feedback,persist},()=>.5);
 return {p,rest,monsters,feedback,persist,move:()=>{moving=true;}};
}
afterEach(()=>vi.restoreAllMocks());
describe("world recovery",()=>{
 it("spends Second Wind only once, and restores it on a completed short rest",()=>{
  const {p,rest,persist}=setup();
  rest.secondWind(p);expect(p.hp).toBe(10);expect(p.drakSecondWindSpent).toBe(true);
  rest.secondWind(p);expect(p.hp).toBe(10);expect(persist).toHaveBeenCalledTimes(1);
  rest.start(p,"short",1000);rest.tick(p,1000+DRAK_SHORT_REST_MS-1);
  expect(p.drakSecondWindSpent).toBe(true);expect(p.hp).toBe(10);
  rest.tick(p,1000+DRAK_SHORT_REST_MS);
  expect(p.hp).toBe(12);expect(p.drakHitDiceSpent).toBe(1);expect(p.drakSecondWindSpent).toBe(false);
  expect(persist).toHaveBeenCalledTimes(2);
 });
 it("interrupts rest for movement, hostile proximity, damage and disconnect",()=>{
  for(const interrupt of ["move","enemy","damage","disconnect"]){
   const {p,rest,monsters,persist,move}=setup();
   p.drakSecondWindSpent=true;rest.start(p,"short",1000);
   if(interrupt==="move")move();
   if(interrupt==="enemy"){const m=new Monster();m.kind="wolf";m.pos.x=3;monsters.push(m);}
   if(interrupt==="damage")p.hp-=1;
   if(interrupt==="disconnect")rest.cancel(p,false);
   rest.tick(p,1000+DRAK_SHORT_REST_MS);
   expect(p.drakRestKind).toBe("");expect(p.drakSecondWindSpent).toBe(true);expect(p.drakHitDiceSpent).toBe(0);expect(persist).not.toHaveBeenCalled();
  }
 });
 it("requires central village for a long rest and respects persisted cooldown",()=>{
  const {p,rest}=setup();p.drakHitDiceSpent=1;p.drakSecondWindSpent=true;p.pos.x=20;
  rest.start(p,"long",1000);expect(p.drakRestKind).toBe("");
  p.pos.x=0;rest.start(p,"long",1000);
  rest.tick(p,1000+DRAK_LONG_REST_MS);
  expect(p.hp).toBe(12);expect(p.drakHitDiceSpent).toBe(0);expect(p.drakSecondWindSpent).toBe(false);
  expect(p.drakLongRestReadyAt).toBe(1000+DRAK_LONG_REST_MS+DRAK_LONG_REST_INTERVAL_MS);
  rest.start(p,"long",1000+DRAK_LONG_REST_MS+1);expect(p.drakRestKind).toBe("");
 });
 it("manual potion heals 2d4+2, consumes one item, and cannot spam or heal past max",()=>{
  const {p}=setup();const stack=new ItemStack();stack.itemId="hp_potion";stack.qty=3;p.inventory.push(stack);
  let now=1000;vi.spyOn(Date,"now").mockImplementation(()=>now);vi.spyOn(Math,"random").mockReturnValue(.5);
  const inventory=new Inventory({players:new Map([[p.id,p]]),drops:new Map()},new Map(),new Set(),{}, {broadcast:vi.fn(),recalcStats:vi.fn(),spawnGroundItem:vi.fn(),sendToClient:vi.fn()});
  inventory.handleUseItem(p.id,0);expect(p.hp).toBe(11);expect(stack.qty).toBe(2);
  inventory.handleUseItem(p.id,0);expect(p.hp).toBe(11);expect(stack.qty).toBe(2);
  now+=6000;inventory.handleUseItem(p.id,0);expect(p.hp).toBe(12);expect(stack.qty).toBe(1);
  now+=6000;inventory.handleUseItem(p.id,0);expect(stack.qty).toBe(1);
 });
});

describe("Wizard rest channel",()=>{
 it("short rest spends a d6 without restoring slots; long rest restores slots and HP",()=>{
  const p=new Player();p.job="wizard";p.hp=1;p.maxHp=8;
  let profile=createWizardProfile("elf");profile.spells={...profile.spells,spent:[2,0,0],revision:2};
  const gear=makeDrakStarterGear("wizard","wizard_staff")!,persist=vi.fn();
  const rest=new DrakRest({profile:()=>undefined,wizard:()=>({profile,gear}),applyWizard:(_p,next)=>{profile=next;},monsters:()=>[],mapId:()=>"field",moving:()=>false,recentAttack:()=>false,feedback:vi.fn(),persist},()=>.5);
  rest.secondWind(p);expect(p.hp).toBe(1);
  rest.start(p,"short",1000);rest.tick(p,1000+DRAK_SHORT_REST_MS);
  expect(p.hp).toBe(7);expect(p.drakHitDiceSpent).toBe(1);expect(profile.spells.spent).toEqual([2,0,0]);
  rest.start(p,"long",200000);rest.tick(p,200000+DRAK_LONG_REST_MS);
  expect(p.hp).toBe(8);expect(p.drakHitDiceSpent).toBe(0);expect(profile.spells.spent).toEqual([0,0,0]);expect(profile.spells.revision).toBe(3);expect(persist).toHaveBeenCalledTimes(2);
 });
});
