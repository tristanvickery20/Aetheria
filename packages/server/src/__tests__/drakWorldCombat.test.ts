import {afterEach,describe,it,expect,vi} from "vitest";
import {Player,Monster,createFighterProfile,makeDrakStarterGear,DEFAULT_FIGHTER_STARTER,DRAK_BASIC_ATTACK_MS,changeDrakGear,type GearStateV1} from "@game/shared";
import {Combat} from "../services/Combat.js";
import {CombatService} from "../services/CombatService.js";
import {SurvivalService} from "../services/SurvivalService.js";
function setup(){
 const p=new Player();p.id="a";p.job="fighter";p.hp=105;p.maxHp=105;
 const wolf=new Monster();wolf.id="w";wolf.kind="wolf";wolf.hp=60;wolf.maxHp=60;wolf.pos.x=1;
 const state={players:new Map([[p.id,p]]),monsters:new Map([[wolf.id,wolf]]),isNight:false};
 let gear=makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)!;
 const profile=createFighterProfile("variant_human");
 const fighterContext=(who:Player)=>who===p?{profile,gear}:null;
 const lastAttack=new Map<string,number>(),feedback=vi.fn(),broadcast=vi.fn(),grantExp=vi.fn(),dropLoot=vi.fn();
 const clock={setTimeout:vi.fn(()=>({clear:()=>{}}))};
 const combat=new Combat(state,lastAttack,new Map(),new Map(),new Set(),clock,{
  broadcast,grantExp,dropLoot,onMonsterKilled:vi.fn(),bumpAchievement:vi.fn(),bumpDailyChallenge:vi.fn(),monsterSpawn:new Map(),fighterContext,sendCombatFeedback:feedback
 });
 const ai=new CombatService(state,lastAttack,{broadcast,sendToSid:feedback,fighterContext,clock});
 const hash={findNearest:()=>({entity:{sid:p.id},distance:1}),clear:()=>{},update:()=>{}};
 return {p,wolf,combat,ai,feedback,grantExp,dropLoot,broadcast,setGear:(g:GearStateV1)=>gear=g,tick:(now:number)=>ai.tickMonsters(.05,100,now,hash,()=>false,()=>1)};
}
afterEach(()=>vi.restoreAllMocks());
describe("normal-world Fighter wolf bridge",()=>{
 it("keeps current HP across recalculation and suppresses free passive regeneration",()=>{
  const {p,combat,setGear}=setup();
  p.hp=6;p.maxHp=12;p.hunger=100;p.thirst=100;
  combat.recalcStats(p,true);
  expect(p.hp).toBe(6);expect(p.maxHp).toBe(12);expect(p.drakArmorClass).toBe(18);
  setGear(makeDrakStarterGear("fighter","fighter_greatsword")!);
  combat.recalcStats(p);
  expect(p.hp).toBe(6);expect(p.drakArmorClass).toBe(16);
  const survival=new SurvivalService({players:new Map([[p.id,p]]),weather:"clear",mapId:"field"},()=>false,()=>1,()=>{});
  survival.tickSurvival(p.id,p,1,0,0,0,100,true,"clear");
  expect(p.hp).toBe(6);
 });

 it("rolls from current gear, spends action on miss, refuses out-of-range, and grants existing death effects once",()=>{
  let time=10000;vi.spyOn(Date,"now").mockImplementation(()=>time);
  const random=vi.spyOn(Math,"random").mockReturnValue(.5);
  const {wolf,p,combat,feedback,grantExp,dropLoot,setGear}=setup();
  p.pos.x=-20;combat.handleAttack("a","w");
  expect(feedback).toHaveBeenLastCalledWith("a",{reason:"out_of_range"});
  expect(random).not.toHaveBeenCalled();p.pos.x=0;
  combat.handleAttack("a","w");expect(wolf.hp).toBe(53);
  expect(feedback).toHaveBeenLastCalledWith("a",expect.objectContaining({natural:11,attackTotal:15,ac:12,remainingMs:1250}));
  combat.handleAttack("a","w");expect(wolf.hp).toBe(53);
  expect(feedback).toHaveBeenLastCalledWith("a",expect.objectContaining({reason:"action_recovering"}));
  time+=DRAK_BASIC_ATTACK_MS-1;combat.handleAttack("a","w");expect(wolf.hp).toBe(53);
  time+=1;random.mockReturnValueOnce(0);combat.handleAttack("a","w");
  expect(wolf.hp).toBe(53);expect(feedback).toHaveBeenLastCalledWith("a",expect.objectContaining({hit:false}));
  combat.handleAttack("a","w");expect(wolf.hp).toBe(53);
  time+=DRAK_BASIC_ATTACK_MS;setGear(makeDrakStarterGear("fighter","fighter_greatsword")!);
  combat.handleAttack("a","w");expect(wolf.hp).toBe(43);
  time+=DRAK_BASIC_ATTACK_MS;wolf.hp=1;combat.handleAttack("a","w");
  expect(wolf.dead).toBe(true);expect(wolf.hp).toBe(0);
  combat.handleAttack("a","w");
  expect(grantExp).toHaveBeenCalledTimes(1);expect(dropLoot).toHaveBeenCalledTimes(1);
 });
 it("wolf uses live shield AC, six-second recovery, and existing player HP",()=>{
  vi.spyOn(Math,"random").mockReturnValue(.65);
  const {p,tick,feedback,setGear}=setup();
  tick(10000);expect(p.hp).toBe(105);
  expect(feedback).toHaveBeenLastCalledWith("a","drakCombatFeedback",expect.objectContaining({ac:18,hit:false,attackTotal:17}));
  const g=makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)!;
  const changed=changeDrakGear(g,0,{kind:"unequip",slot:"off_hand"});if(!changed.ok)throw Error("fixture");
  setGear(changed.state);tick(11000);expect(p.hp).toBe(105);
  tick(16000);expect(p.hp).toBe(101);
  expect(feedback).toHaveBeenLastCalledWith("a","drakCombatFeedback",expect.objectContaining({ac:16,hit:true,damage:4}));
 });
});
