import {describe,it,expect} from "vitest";
import {createFighterProfile} from "../drakCharacter.js";
import {fighterMaxHp,restoreFighterHealth,drakEnemyAttack,DRAK_WOLF} from "../drakCombat.js";
const p=createFighterProfile("variant_human");
describe("persistent Fighter health",()=>{
 it("converts existing health proportionally only once",()=>{
  expect(fighterMaxHp(p)).toBe(12);
  expect(restoreFighterHealth(p,{hp:105,maxHp:105,version:0})).toEqual({hp:12,maxHp:12,version:1});
  const injured=restoreFighterHealth(p,{hp:52,maxHp:105,version:0});
  expect(injured).toEqual({hp:6,maxHp:12,version:1});
  expect(restoreFighterHealth(p,injured)).toEqual(injured);
 });
 it("preserves zero and clamps versioned current HP, rejects unknown versions",()=>{
  expect(restoreFighterHealth(p,{hp:0,maxHp:105,version:0}).hp).toBe(0);
  expect(restoreFighterHealth(p,{hp:1,maxHp:105,version:0}).hp).toBe(1);
  expect(restoreFighterHealth(p,{hp:6,maxHp:12,version:1}).hp).toBe(6);
  expect(restoreFighterHealth(p,{hp:99,maxHp:105,version:1}).hp).toBe(12);
  expect(()=>restoreFighterHealth(p,{hp:10,maxHp:12,version:2})).toThrow();
 });
 it("uses the Fighter profile level, not the old job level",()=>{
  expect(fighterMaxHp({...p,level:2})).toBe(20);
 });
 it("maps incoming enemy attacks to bounded D&D dice",()=>{
  expect(drakEnemyAttack("wolf",8)).toEqual(DRAK_WOLF);
  expect(drakEnemyAttack("slime",4)).toMatchObject({bonus:2,dice:{count:1,sides:4},modifier:0});
  expect(drakEnemyAttack("boss",115)).toMatchObject({bonus:5,dice:{count:2,sides:6},modifier:2});
 });
});
