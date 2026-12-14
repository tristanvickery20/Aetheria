import {describe,it,expect} from "vitest";
import {drakBarMode,drakQuickAction,readDrakExplorationSlots,planDrakDrawWeapon,drakDisplayedMode} from "../drakActionBar.js";
describe("contextual action bar foundation",()=>{
 it("recognizes usable items by persistent ID, not legacy inventory index",()=>{
  expect(drakQuickAction("wood_axe")).toEqual({kind:"equip",itemId:"wood_axe"});
  expect(drakQuickAction("berry")).toEqual({kind:"eat",itemId:"berry"});
  expect(drakQuickAction("timber_foundation_kit")).toEqual({kind:"place",itemId:"timber_foundation_kit",piece:"foundation"});
  expect(drakQuickAction("wood_log")).toBeNull();
  expect(drakQuickAction("wolf_meat")).toBeNull();
 });
 it("switches on real combat and immediately returns when engagement ends",()=>{
  expect(drakBarMode(10000,null,false,false)).toBe("exploration");
  expect(drakBarMode(10000,null,true,false)).toBe("combat");
  expect(drakBarMode(10000,9999,false,false)).toBe("exploration");
  expect(drakDisplayedMode("combat","exploration")).toBe("exploration");
  expect(drakDisplayedMode("combat",null)).toBe("combat");
  expect(drakBarMode(10000,9999,true,true)).toBe("exploration");
 });
 it("validates fixed-size assignments and rejects passive items",()=>{
  const slots=Array.from({length:12},(_,i)=>i===0?"wood_axe":null);
  expect(readDrakExplorationSlots(slots)).toEqual(slots);
  expect(readDrakExplorationSlots(["wood_axe"])).toBeNull();
  expect(readDrakExplorationSlots(["wood_log",...slots.slice(1)])).toBeNull();
 });
});

import {emptyDrakGear,changeDrakGear} from "../drakEquipment.js";
describe("preferred weapon draw",()=>{
 it("remembers sword when switching to a tool and returns it atomically",()=>{
  const g={...emptyDrakGear(),slots:{main_hand:"longsword" as const},bag:{wood_axe:1}};
  const tool=changeDrakGear(g,0,{kind:"equip",slot:"main_hand",itemId:"wood_axe"});
  if(!tool.ok)throw Error(tool.reason);
  expect(tool.state.preferredWeapon).toBe("longsword");
  expect(planDrakDrawWeapon(tool.state)).toMatchObject({revision:2,slots:{main_hand:"longsword"},bag:{wood_axe:1}});
  expect(tool.state.slots.main_hand).toBe("wood_axe");
 });
 it("rejects a preference no longer owned",()=>{
  const g={...emptyDrakGear(),slots:{main_hand:"wood_axe" as const},preferredWeapon:"greatsword" as const};
  expect(planDrakDrawWeapon(g)).toBeNull();
 });
});

 it("stows an off-hand item atomically for a two-handed preferred weapon",()=>{
  const g={...emptyDrakGear(),slots:{main_hand:"wood_axe" as const,off_hand:"shield" as const},bag:{greatsword:1},preferredWeapon:"greatsword" as const};
  const next=planDrakDrawWeapon(g);
  expect(next).toMatchObject({revision:1,slots:{main_hand:"greatsword"},grip:"two",bag:{wood_axe:1,shield:1}});
  expect(next?.slots.off_hand).toBeUndefined();
 });

it("draws explicit preferred weapon even if a different weapon is already equipped",()=>{
 const g={...emptyDrakGear(),slots:{main_hand:"dagger" as const},bag:{longsword:1},preferredWeapon:"longsword" as const};
 expect(planDrakDrawWeapon(g)).toMatchObject({revision:1,slots:{main_hand:"longsword"},bag:{dagger:1}});
});
