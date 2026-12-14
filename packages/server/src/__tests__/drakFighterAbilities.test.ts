import {describe,it,expect,vi,afterEach} from "vitest";
import {Player,Monster,MONSTERS,GAME_CONFIG,type MonsterKind,createFighterProfile,makeDrakStarterGear,DEFAULT_FIGHTER_STARTER,resolveFighterWeapon,resolveFighterOffHand,drakCreature,fighterWeaponAttackMode,spendFighterAmmo,DRAK_WOLF,DRAK_BASIC_ATTACK_MS,DRAK_SHORT_REST_MS} from "@game/shared";
import {Combat} from "../services/Combat.js";
import {DrakRest} from "../services/DrakRest.js";
function setup(level:number,starter:string=DEFAULT_FIGHTER_STARTER){
 const p=new Player();p.id="hero";p.job="fighter";p.drakRulesLevel=level;p.hp=p.maxHp=12;
 const m=new Monster();m.id="wolf";m.kind="wolf";m.hp=m.maxHp=100;m.pos.x=1;
 const profile={...createFighterProfile("variant_human"),level},gear=makeDrakStarterGear("fighter",starter)!;
 const feedback=vi.fn(),grantExp=vi.fn(),dropLoot=vi.fn(),last=new Map<string,number>(),timer=vi.fn(),spawn=new Map<string,{kind:MonsterKind;x:number;z:number}>([[m.id,{kind:"wolf",x:2,z:3}]]);
 const combat=new Combat({players:new Map([[p.id,p]]),monsters:new Map([[m.id,m]])},last,new Map(),new Map(),new Set(),{setTimeout:timer},{
 broadcast:vi.fn(),grantExp,onMonsterKilled:vi.fn(),bumpAchievement:vi.fn(),bumpDailyChallenge:vi.fn(),dropLoot,monsterSpawn:spawn,fighterContext:()=>({profile,gear}),sendCombatFeedback:feedback});
 let time=10000;vi.spyOn(Date,"now").mockImplementation(()=>time);vi.spyOn(Math,"random").mockReturnValue(.65);
 return {p,m,profile,gear,combat,feedback,grantExp,dropLoot,last,timer,spawn,advance:(ms:number)=>{time+=ms;}};
}
afterEach(()=>vi.restoreAllMocks());
describe("world Fighter attack actions",()=>{
 it("locks Surge until level two and rejects invalid targets without spending",()=>{
  const s=setup(1);s.combat.handleAttack(s.p.id,s.m.id);
  expect(s.combat.handleActionSurge(s.p.id,s.m.id)).toBe(false);expect(s.p.drakActionSurgeSpent).toBe(false);
 });
 it("permits one extra action during recovery, preserves normal timing, rejects replay",()=>{
  const s=setup(2);
  expect(s.combat.handleActionSurge(s.p.id,s.m.id)).toBe(false);
  s.combat.handleAttack(s.p.id,s.m.id);const hp=s.m.hp,t=s.last.get(s.p.id);
  s.m.pos.x=20;expect(s.combat.handleActionSurge(s.p.id,s.m.id)).toBe(false);expect(s.p.drakActionSurgeSpent).toBe(false);s.m.pos.x=1;
  expect(s.combat.handleActionSurge(s.p.id,s.m.id)).toBe(true);expect(s.p.drakActionSurgeSpent).toBe(true);expect(s.m.hp).toBeLessThan(hp);expect(s.last.get(s.p.id)).toBe(t);
  const after=s.m.hp;expect(s.combat.handleActionSurge(s.p.id,s.m.id)).toBe(false);expect(s.m.hp).toBe(after);
  s.combat.handleAttack(s.p.id,s.m.id);expect(s.m.hp).toBe(after);
  s.advance(DRAK_BASIC_ATTACK_MS);s.combat.handleAttack(s.p.id,s.m.id);expect(s.m.hp).toBeLessThan(after);
 });
 it("rolls two attacks at level five and stops after a killing strike",()=>{
  const s=setup(5);s.combat.handleAttack(s.p.id,s.m.id);
  expect(s.feedback.mock.calls.at(-1)?.[1].rolls).toHaveLength(2);
  s.m.hp=1;s.advance(DRAK_BASIC_ATTACK_MS);s.combat.handleAttack(s.p.id,s.m.id);
  expect(s.feedback.mock.calls.at(-1)?.[1].rolls).toHaveLength(1);
  expect(s.grantExp).toHaveBeenCalledTimes(1);expect(s.dropLoot).toHaveBeenCalledTimes(1);
 });
 it("uses ranged Dexterity, enforces range before recovery or Surge, and applies disadvantage",()=>{
  const s=setup(2,"fighter_archer");
  s.m.pos.x=25;expect(s.combat.prepareRangedAttack(s.p.id,s.m.id,s.gear)).toBeNull();
  expect(s.last.has(s.p.id)).toBe(false);expect(s.m.hp).toBe(100);
  s.m.pos.x=10;const plan=s.combat.prepareRangedAttack(s.p.id,s.m.id,s.gear)!;
  expect(plan.qty).toBe(1);expect(s.m.hp).toBe(100);
  expect(spendFighterAmmo(s.gear,plan.qty)?.bag.arrows).toBe(19);
  expect(plan.fire()).toBe(true);expect(plan.fire()).toBe(false);
  expect(s.feedback.mock.calls.at(-1)?.[1]).toMatchObject({ranged:true,mode:"normal",attackTotal:17});
  expect(s.m.hp).toBeLessThan(100);
  s.m.pos.x=25;expect(s.combat.prepareRangedAttack(s.p.id,s.m.id,s.gear,true)).toBeNull();
  expect(s.p.drakActionSurgeSpent).toBe(false);
  s.m.pos.x=13;expect(s.combat.prepareRangedAttack(s.p.id,s.m.id,s.gear,true)?.fire()).toBe(true);
  expect(s.feedback.mock.calls.at(-1)?.[1].mode).toBe("disadvantage");
  expect(fighterWeaponAttackMode(s.gear,1)).toBe("disadvantage");
  expect(fighterWeaponAttackMode(s.gear,24)).toBe("disadvantage");
  expect(fighterWeaponAttackMode(s.gear,24.01)).toBeNull();
  let i=0;const random=[.95,.1];
  expect(resolveFighterWeapon(s.profile,s.gear,DRAK_WOLF,1,()=>random[i++])?.hit).toBe(false);
 });
 it("Extra Attack works with bows but Loading limits a crossbow to one shot per action",()=>{
  const s=setup(5,"fighter_archer");s.m.pos.x=8;
  const first=s.combat.prepareRangedAttack(s.p.id,s.m.id,s.gear)!;
  expect(first.qty).toBe(2);expect(first.fire()).toBe(true);
  expect(s.feedback.mock.calls.at(-1)?.[1].rolls).toHaveLength(2);
  s.gear.slots.main_hand="light_crossbow";s.gear.bag.bolts=2;s.advance(DRAK_BASIC_ATTACK_MS);
  const second=s.combat.prepareRangedAttack(s.p.id,s.m.id,s.gear)!;
  expect(second.qty).toBe(1);expect(second.fire()).toBe(true);
  expect(s.feedback.mock.calls.at(-1)?.[1].rolls).toHaveLength(1);
  expect(spendFighterAmmo(s.gear,1)?.bag.bolts).toBe(1);
  expect(spendFighterAmmo(s.gear,1)?.bag.arrows).toBe(20);
 });
 it("rejects empty ammo, limits Extra Attack to available ammunition and stops planning on lethal hit",()=>{
  const s=setup(5,"fighter_archer");s.m.pos.x=8;delete s.gear.bag.arrows;
  expect(s.combat.prepareRangedAttack(s.p.id,s.m.id,s.gear)).toBeNull();
  expect(s.last.has(s.p.id)).toBe(false);
  s.gear.bag.arrows=1;
  expect(s.combat.prepareRangedAttack(s.p.id,s.m.id,s.gear)?.qty).toBe(1);
  expect(spendFighterAmmo(s.gear,2)).toBeNull();
  expect(spendFighterAmmo(s.gear,1)?.bag.arrows).toBeUndefined();
  s.gear.bag.arrows=20;s.m.hp=1;
  expect(s.combat.prepareRangedAttack(s.p.id,s.m.id,s.gear)?.qty).toBe(1);
  s.combat.handleAttack(s.p.id,s.m.id);expect(s.m.hp).toBe(1); // no free shot bypass
 });
 it("allows one light-weapon off-hand strike after ordinary action, not another after Surge",()=>{
  const s=setup(5);s.gear.slots.main_hand="handaxe";s.gear.slots.off_hand="handaxe";
  expect(s.combat.handleOffHandAttack(s.p.id,s.m.id)).toBe(false);
  s.combat.handleAttack(s.p.id,s.m.id);const firstTime=s.last.get(s.p.id);
  expect(s.p.drakOffHandUntil).toBe(10000+DRAK_BASIC_ATTACK_MS);
  s.m.pos.x=20;expect(s.combat.handleOffHandAttack(s.p.id,s.m.id)).toBe(false);s.m.pos.x=1;
  expect(s.combat.handleOffHandAttack(s.p.id,s.m.id)).toBe(true);
  expect(s.feedback.mock.calls.at(-1)?.[1]).toMatchObject({offHand:true,damage:4});
  expect(s.last.get(s.p.id)).toBe(firstTime);
  expect(s.combat.handleOffHandAttack(s.p.id,s.m.id)).toBe(false);
  expect(s.combat.handleActionSurge(s.p.id,s.m.id)).toBe(true);
  expect(s.combat.handleOffHandAttack(s.p.id,s.m.id)).toBe(false);
  s.advance(DRAK_BASIC_ATTACK_MS);s.combat.handleAttack(s.p.id,s.m.id);
  s.gear.revision++;expect(s.combat.handleOffHandAttack(s.p.id,s.m.id)).toBe(false);
 });
 it("shares bonus recovery with Second Wind and rejects non-light or stale equipment",()=>{
  const s=setup(2);s.p.hp=3;s.gear.slots.main_hand="shortsword";s.gear.slots.off_hand="handaxe";
  const rest=new DrakRest({profile:()=>s.profile,monsters:()=>[],mapId:()=>"field",moving:()=>false,recentAttack:()=>false,feedback:vi.fn(),persist:vi.fn()},()=>.5);
  s.combat.handleAttack(s.p.id,s.m.id);rest.secondWind(s.p);
  expect(s.p.drakSecondWindSpent).toBe(true);expect(s.combat.handleOffHandAttack(s.p.id,s.m.id)).toBe(false);
  s.advance(DRAK_BASIC_ATTACK_MS);s.p.drakSecondWindSpent=false;s.p.hp=3;
  s.combat.handleAttack(s.p.id,s.m.id);expect(s.combat.handleOffHandAttack(s.p.id,s.m.id)).toBe(true);
  rest.secondWind(s.p);expect(s.p.drakSecondWindSpent).toBe(false);expect(s.p.hp).toBe(3);
  s.advance(DRAK_BASIC_ATTACK_MS);rest.secondWind(s.p);expect(s.p.drakSecondWindSpent).toBe(true);
  s.gear.slots.off_hand="shield";expect(resolveFighterOffHand(s.profile,s.gear,DRAK_WOLF,()=>.65)).toBeNull();
 });
 it("routes migrated creatures through their own AC and weapon rules",()=>{
  for(const kind of Object.keys(MONSTERS).filter(k=>MONSTERS[k].aggroRange>0)){
   const s=setup(2);s.m.kind=kind;s.combat.handleAttack(s.p.id,s.m.id);
   expect(s.feedback.mock.calls.at(-1)?.[1]).toMatchObject({kind:"attack",ac:drakCreature(kind)?.ac,natural:14});
   expect(s.combat.handleActionSurge(s.p.id,s.m.id)).toBe(true);
   const ranged=setup(5,"fighter_archer");ranged.m.kind=kind;ranged.m.pos.x=8;
   ranged.combat.handleAttack(ranged.p.id,ranged.m.id);expect(ranged.m.hp).toBe(100);
   const plan=ranged.combat.prepareRangedAttack(ranged.p.id,ranged.m.id,ranged.gear)!;
   expect(plan.qty).toBe(2);expect(plan.fire()).toBe(true);
   expect(ranged.feedback.mock.calls.at(-1)?.[1]).toMatchObject({ranged:true,ac:drakCreature(kind)?.ac});
  }
  for(const [kind,def] of Object.entries(MONSTERS))expect(!!drakCreature(kind),kind).toBe(def.aggroRange>0);
  expect(drakCreature("__proto__")).toBeNull();
 });
 it("uses migrated creature AC for off-hand and preserves spawn-scaled HP on respawn",()=>{
  const s=setup(1);s.m.kind="orc";s.m.hp=s.m.maxHp=42;
  s.spawn.set(s.m.id,{kind:"orc",x:2,z:3});
  s.gear.slots.main_hand="handaxe";s.gear.slots.off_hand="handaxe";
  s.combat.handleAttack(s.p.id,s.m.id);
  expect(s.combat.handleOffHandAttack(s.p.id,s.m.id)).toBe(true);
  expect(s.feedback.mock.calls.at(-1)?.[1]).toMatchObject({offHand:true,ac:14});
  s.m.hp=1;s.advance(DRAK_BASIC_ATTACK_MS);
  s.combat.handleAttack(s.p.id,s.m.id);
  expect(s.m.dead).toBe(true);expect(s.grantExp).toHaveBeenCalledTimes(1);expect(s.dropLoot).toHaveBeenCalledTimes(1);
  const respawn=s.timer.mock.calls[0]?.[0] as (()=>void)|undefined;
  expect(respawn).toBeTypeOf("function");respawn?.();
  expect(s.m.hp).toBe(42);expect(s.m.maxHp).toBe(42);expect(s.m.dead).toBe(false);
 });
 it("retains boss respawn delay and scaled health, awards kill only once",()=>{
  const s=setup(5);s.m.kind="darklord";s.m.maxHp=180;s.m.hp=1;
  s.spawn.set(s.m.id,{kind:"darklord",x:2,z:3});
  s.combat.handleAttack(s.p.id,s.m.id);
  expect(s.m.dead).toBe(true);
  s.combat.handleAttack(s.p.id,s.m.id);
  expect(s.grantExp).toHaveBeenCalledTimes(1);expect(s.dropLoot).toHaveBeenCalledTimes(1);
  expect(s.timer.mock.calls[0]?.[1]).toBe(GAME_CONFIG.BOSS_RESPAWN_MS);
  (s.timer.mock.calls[0]?.[0] as (()=>void))();
  expect(s.m.hp).toBe(180);expect(s.m.maxHp).toBe(180);expect(s.m.dead).toBe(false);
 });
 it("restores spent Surge even at full health and does not restore on interruption",()=>{
  const s=setup(2),persist=vi.fn();s.p.drakActionSurgeSpent=true;
  const rest=new DrakRest({profile:()=>s.profile,monsters:()=>[],mapId:()=>"field",moving:()=>false,recentAttack:()=>false,feedback:vi.fn(),persist});
  rest.start(s.p,"short",10000);expect(s.p.drakRestKind).toBe("short");rest.cancel(s.p);expect(s.p.drakActionSurgeSpent).toBe(true);
  rest.start(s.p,"short",10000);rest.tick(s.p,10000+DRAK_SHORT_REST_MS);expect(s.p.drakActionSurgeSpent).toBe(false);expect(persist).toHaveBeenCalledTimes(1);
 });
});
