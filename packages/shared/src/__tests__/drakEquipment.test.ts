import {describe,it,expect} from "vitest";
import {changeDrakGear,emptyDrakGear,readDrakGear,deriveDrakArmor,deriveDrakWeapon,canTwoWeaponAttack,weaponTrained,drakItem,type GearStateV1,type GearCommand} from "../drakEquipment.js";
const scores={str:15,dex:16,con:14,int:10,wis:12,cha:8};
function bag():GearStateV1{return {...emptyDrakGear(),bag:{longsword:1,greatsword:1,shield:1,dagger:2,chain_mail:1,scale_mail:1,leather:1,leather_boots:1,longbow:1,torch:1}};}
function apply(s:GearStateV1,c:GearCommand){const result=changeDrakGear(s,s.revision,c);if(!result.ok)throw Error(result.reason);return result.state;}
function equip(s:GearStateV1,slot:Extract<GearCommand,{kind:"equip"}>["slot"],itemId:Extract<GearCommand,{kind:"equip"}>["itemId"]){return apply(s,{kind:"equip",slot,itemId});}
describe("Drak equipment transactions",()=>{
 it("equips owned items, returns replaced items, never mutates the input",()=>{
  const a=bag(),b=equip(a,"main_hand","longsword"),c=equip(b,"main_hand","dagger");
  expect(a.bag.longsword).toBe(1);expect(a.slots).toEqual({});
  expect(b.bag.longsword).toBeUndefined();
  expect(c.bag.longsword).toBe(1);expect(c.bag.dagger).toBe(1);
  const d=apply(c,{kind:"unequip",slot:"main_hand"});
  expect(d.bag).toEqual(a.bag);expect(d.slots).toEqual({});expect(d.revision).toBe(3);
 });
 it("rejects missing items, invalid slots and stale revision",()=>{
  const a=bag(),b=equip(a,"main_hand","longsword");
  expect(changeDrakGear(a,0,{kind:"equip",slot:"main_hand",itemId:"rapier"})).toEqual({ok:false,reason:"not_owned"});
  expect(changeDrakGear(a,0,{kind:"equip",slot:"head",itemId:"shield"})).toEqual({ok:false,reason:"invalid_slot"});
  expect(changeDrakGear(b,0,{kind:"equip",slot:"off_hand",itemId:"shield"})).toEqual({ok:false,reason:"stale_revision"});
  expect(changeDrakGear(a,0,{kind:"grant",itemId:"longsword"})).toEqual({ok:false,reason:"invalid_command"});
 });
 it("allows sword and shield but rejects two-handed weapon until off hand is cleared",()=>{
  const a=equip(equip(bag(),"main_hand","longsword"),"off_hand","shield");
  expect(changeDrakGear(a,a.revision,{kind:"equip",slot:"main_hand",itemId:"greatsword"})).toEqual({ok:false,reason:"hands_occupied"});
  expect(changeDrakGear(a,a.revision,{kind:"grip",grip:"two"})).toEqual({ok:false,reason:"hands_occupied"});
  const b=equip(apply(a,{kind:"unequip",slot:"off_hand"}),"main_hand","greatsword");
  expect(b.grip).toBe("two");expect(b.bag.shield).toBe(1);
  expect(changeDrakGear(b,b.revision,{kind:"equip",slot:"off_hand",itemId:"torch"})).toEqual({ok:false,reason:"hands_occupied"});
  expect(changeDrakGear(b,b.revision,{kind:"grip",grip:"one"})).toEqual({ok:false,reason:"invalid_grip"});
 });
 it("switches versatile grip and damage without creating extra items",()=>{
  const a=equip(bag(),"main_hand","longsword"),b=apply(a,{kind:"grip",grip:"two"});
  expect(deriveDrakWeapon(a,"fighter",scores,1,"main_hand")?.dice).toEqual({count:1,sides:8});
  expect(deriveDrakWeapon(b,"fighter",scores,1,"main_hand")?.dice).toEqual({count:1,sides:10});
  expect(b.bag).toEqual(a.bag);
 });
 it("two distinct copies of light weapons permit bonus attack eligibility",()=>{
  const a=equip(equip(bag(),"main_hand","dagger"),"off_hand","dagger");
  expect(a.bag.dagger).toBeUndefined();expect(canTwoWeaponAttack(a)).toBe(true);
  expect(deriveDrakWeapon(a,"rogue",scores,1,"off_hand",{bonusAttack:true})).toMatchObject({ability:"dex",attackBonus:5,damageModifier:0});
  expect(deriveDrakWeapon(a,"fighter",scores,1,"off_hand",{bonusAttack:true,twoWeaponStyle:true})?.damageModifier).toBe(3);
  expect(deriveDrakWeapon(a,"rogue",{...scores,dex:8},1,"off_hand",{finesseAbility:"dex",bonusAttack:true})?.damageModifier).toBe(-1);
  expect(canTwoWeaponAttack(equip(a,"main_hand","longsword"))).toBe(false);
 });
 it("uses appropriate armor calculation and reports training/strength separately",()=>{
  const a=equip(equip(bag(),"chest","chain_mail"),"off_hand","shield");
  expect(deriveDrakArmor(a,"fighter",scores)).toEqual({ac:18,trained:true,stealthDisadvantage:true,strengthRequirementMet:true});
  expect(deriveDrakArmor(a,"wizard",{...scores,str:8})).toMatchObject({ac:18,trained:false,strengthRequirementMet:false});
  const b=equip(a,"chest","scale_mail");
  expect(deriveDrakArmor(b,"ranger",scores).ac).toBe(18);
  const c=equip(equip(b,"chest","leather"),"feet","leather_boots");
  expect(deriveDrakArmor(c,"rogue",scores)).toMatchObject({ac:16,trained:false});
 });
 it("does not confuse starter equipment with weapon training",()=>{
  expect(weaponTrained("barbarian","longbow")).toBe(true);
  expect(weaponTrained("wizard","longsword")).toBe(false);
  expect(weaponTrained("rogue","rapier")).toBe(true);
  const a=equip(bag(),"main_hand","longbow");
  expect(deriveDrakWeapon(a,"wizard",scores,1,"main_hand")).toMatchObject({ability:"dex",trained:false,attackBonus:3});
 });
 it("validates saved data, unknown versions, forged items and conflicting grips",()=>{
  const a=equip(bag(),"main_hand","greatsword");
  expect(readDrakGear(JSON.parse(JSON.stringify(a)))).toEqual(a);
  expect(readDrakGear({...a,version:2})).toBeNull();
  expect(readDrakGear({...a,bag:{constructor:1}})).toBeNull();
  expect(readDrakGear({...a,bag:{dagger:-1}})).toBeNull();
  expect(readDrakGear({...a,slots:{main_hand:"greatsword",off_hand:"shield"}})).toBeNull();
  expect(readDrakGear({...a,grip:"one"})).toBeNull();
  expect(drakItem("constructor")).toBeUndefined();
 });
});
