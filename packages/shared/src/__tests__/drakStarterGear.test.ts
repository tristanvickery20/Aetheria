import {describe,it,expect} from "vitest";
import {DRAK_STARTER_PACKAGES,getDrakStarter,makeDrakStarterGear,starterContents,readDrakGearJson,DEFAULT_FIGHTER_STARTER} from "../drakStarterGear.js";
import {drakItem,weaponTrained,deriveDrakArmor,type DrakClassId} from "../drakEquipment.js";
import {createFighterProfile,deriveFighterProfile} from "../drakCharacter.js";
const scores={str:15,dex:13,con:14,int:10,wis:12,cha:8};
describe("class-specific starter gear",()=>{
 for(const [cls,packages] of Object.entries(DRAK_STARTER_PACKAGES)){
  for(const p of packages)it(cls+" / "+p.id+" has valid trained equipment",()=>{
    const gear=makeDrakStarterGear(cls,p.id)!;
    expect(gear).not.toBeNull();expect(gear.revision).toBe(0);
    expect(deriveDrakArmor(gear,cls as DrakClassId,scores).trained).toBe(true);
    for(const {id,qty} of starterContents(p)){
      expect(qty).toBeGreaterThan(0);const item=drakItem(id);expect(item).toBeDefined();
      if(item?.kind==="weapon")expect(weaponTrained(cls as DrakClassId,id)).toBe(true);
    }
    expect(readDrakGearJson(JSON.stringify(gear))).toEqual(gear);
  });
 }
 it("isolates class choice, prevents untrusted packages and returns copies",()=>{
   expect(makeDrakStarterGear("fighter","barbarian_greataxe")).toBeNull();
   expect(makeDrakStarterGear("constructor","anything")).toBeNull();
   expect(makeDrakStarterGear("fighter",{id:DEFAULT_FIGHTER_STARTER})).toBeNull();
   const p=getDrakStarter("fighter",DEFAULT_FIGHTER_STARTER)!;
   p.bag.handaxe=999;p.slots.main_hand="dagger";
   expect(makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)?.bag.handaxe).toBe(2);
   expect(makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)?.slots.main_hand).toBe("longsword");
 });
 it("does not make barbarians bow-based; two axes consume two item copies",()=>{
   for(const p of DRAK_STARTER_PACKAGES.barbarian)expect(starterContents(p).some(x=>x.id==="shortbow"||x.id==="longbow")).toBe(false);
   expect(starterContents(getDrakStarter("barbarian","barbarian_dual_axes")!).find(x=>x.id==="handaxe")?.qty).toBe(2);
 });
 it("keeps Fighter combat preview aligned with selected gear",()=>{
   const a=deriveFighterProfile(createFighterProfile("variant_human"));
   expect(a.ac).toBe(18);expect(a.weapon.name).toBe("Longsword");
   const b=deriveFighterProfile(createFighterProfile("dwarf","fighter_greatsword"));
   expect(b.ac).toBe(16);expect(b.weapon.dice).toEqual({count:2,sides:6});
   const c=deriveFighterProfile(createFighterProfile("elf","fighter_archer"));
   expect(c.ac).toBe(12);expect(c.weapon.ability).toBe("dex");
   expect(()=>createFighterProfile("elf","wizard_staff")).toThrow();
 });
});
