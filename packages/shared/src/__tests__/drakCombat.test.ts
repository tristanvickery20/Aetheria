import {describe,it,expect} from "vitest";
import {createFighterProfile} from "../drakCharacter.js";
import {makeDrakStarterGear} from "../drakStarterGear.js";
import {changeDrakGear} from "../drakEquipment.js";
import {resolveFighterMelee,resolveFighterIncoming,resolveSecondWind,fighterAttackBonus,fighterArmorClass} from "../drakCombat.js";
const profile=createFighterProfile("variant_human");
const sword=makeDrakStarterGear("fighter","fighter_sword_shield")!;
const great=makeDrakStarterGear("fighter","fighter_greatsword")!;
const target={ac:12,affinity:"normal" as const};
function rng(...values:number[]){let i=0;return ()=>{if(i>=values.length)throw Error("unexpected roll");return values[i++];};}
describe("room-independent Fighter combat rules",()=>{
 it("uses gear, not initial creation equipment, without mutating caller state",()=>{
  const saved=JSON.stringify({profile,gear:great});
  expect(fighterAttackBonus(profile,great)).toBe(4);
  expect(resolveFighterMelee(profile,great,target,rng(.5,.5,.5))).toMatchObject({natural:11,attackTotal:15,hit:true,damage:10});
  expect(fighterArmorClass(profile,great)).toBe(16);
  expect(JSON.stringify({profile,gear:great})).toBe(saved);
 });
 it("preserves dice criticals and damage affinities",()=>{
  expect(resolveFighterMelee(profile,sword,target,rng(.95,.5,.5))).toMatchObject({critical:true,damage:12});
  expect(resolveFighterMelee(profile,sword,{...target,affinity:"resistant"},rng(.5,.5))?.damage).toBe(3);
  expect(resolveFighterMelee(profile,sword,target,rng(0))?.damage).toBe(0);
 });
 it("equipped shield affects incoming roll without changing HP itself",()=>{
  const attack={bonus:3,dice:{count:1,sides:4},modifier:1};
  expect(resolveFighterIncoming(profile,sword,attack,rng(.65))).toMatchObject({ac:18,attackTotal:17,hit:false,damage:0});
  const result=changeDrakGear(sword,0,{kind:"unequip",slot:"off_hand"});
  if(!result.ok)throw Error("fixture");
  expect(resolveFighterIncoming(profile,result.state,attack,rng(.65,.5))).toMatchObject({ac:16,hit:true,damage:4});
 });
 it("rejects ranged until ammo and returns clamped healing",()=>{
  expect(resolveFighterMelee(profile,makeDrakStarterGear("fighter","fighter_archer")!,target,rng())).toBeNull();
  expect(resolveSecondWind(1,10,12,rng(.9))).toEqual({targetHp:12,healing:2});
 });
});
