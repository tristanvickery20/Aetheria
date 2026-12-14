import {describe,it,expect} from "vitest";
import {createFighterProfile,readDrakProfile,chooseFighterFeature,makeDrakStarterGear,DEFAULT_FIGHTER_STARTER,fighterArmorClass,fighterWeaponDamageModifier,resolveFighterMelee,advanceDrakFighter} from "@game/shared";
const profile=()=>createFighterProfile("variant_human");
const gear=()=>makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)!;
const target={ac:12,affinity:"normal" as const};
describe("Fighter choices",()=>{
 it("preserves old saves and rejects forged, repeated and premature choices",()=>{
  const p=profile();
  expect(readDrakProfile(JSON.stringify(p))).toEqual(p);
  expect(chooseFighterFeature(p,{kind:"style",choice:"unknown"})).toBeNull();
  expect(chooseFighterFeature(p,{kind:"subclass",choice:"champion"})).toBeNull();
  const next=chooseFighterFeature(p,{kind:"style",choice:"defense"})!;
  expect(chooseFighterFeature(next,{kind:"style",choice:"dueling"})).toBeNull();
  expect(readDrakProfile(JSON.stringify(next))).toEqual(next);
  expect(advanceDrakFighter(next,0,12,900).profile.fightingStyle).toBe("defense");
 });
 it("Defense depends on wearing armor, Dueling excludes two-handed and dual weapons",()=>{
  const p=profile(),g=gear(),def=chooseFighterFeature(p,{kind:"style",choice:"defense"})!,duel=chooseFighterFeature(p,{kind:"style",choice:"dueling"})!;
  expect(fighterArmorClass(def,g)).toBe(fighterArmorClass(p,g)+1);
  delete g.slots.chest;expect(fighterArmorClass(def,g)).toBe(fighterArmorClass(p,g));
  expect(fighterWeaponDamageModifier(duel,g)).toBe(fighterWeaponDamageModifier(p,g)+2);
  g.slots.off_hand="handaxe";expect(fighterWeaponDamageModifier(duel,g)).toBe(fighterWeaponDamageModifier(p,g));
  delete g.slots.off_hand;g.grip="two";expect(fighterWeaponDamageModifier(duel,g)).toBe(fighterWeaponDamageModifier(p,g));
 });
 it("Great Weapon Fighting rerolls each low damage die once",()=>{
  const p=chooseFighterFeature(profile(),{kind:"style",choice:"great_weapon_fighting"})!,g=makeDrakStarterGear("fighter","fighter_greatsword")!;
  const values=[.65,0,.2,.99,0];let i=0;
  const result=resolveFighterMelee(p,g,target,()=>values[i++]);
  expect(result?.hit).toBe(true);expect(result?.damage).toBe(9);expect(i).toBe(5);
 });
 it("Champion unlocks at 3, crits with a weapon on natural 19, not natural 18 or unarmed",()=>{
  const p={...profile(),level:3},g=gear(),champ=chooseFighterFeature(p,{kind:"subclass",choice:"champion"})!;
  expect(resolveFighterMelee(champ,g,target,()=>.9)?.critical).toBe(true);
  expect(resolveFighterMelee(champ,g,target,()=>.85)?.critical).toBe(false);
  expect(resolveFighterMelee(p,g,target,()=>.9)?.critical).toBe(false);
  delete g.slots.main_hand;expect(resolveFighterMelee(champ,g,target,()=>.9)?.critical).toBe(false);
  expect(chooseFighterFeature(champ,{kind:"subclass",choice:"champion"})).toBeNull();
 });
});
