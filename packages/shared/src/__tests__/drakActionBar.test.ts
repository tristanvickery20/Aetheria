import {describe,it,expect} from "vitest";
import {drakBarMode,drakQuickAction,readDrakExplorationSlots,DRAK_COMBAT_QUIET_MS} from "../drakActionBar.js";
describe("contextual action bar foundation",()=>{
 it("recognizes usable items by persistent ID, not legacy inventory index",()=>{
  expect(drakQuickAction("wood_axe")).toEqual({kind:"equip",itemId:"wood_axe"});
  expect(drakQuickAction("berry")).toEqual({kind:"eat",itemId:"berry"});
  expect(drakQuickAction("timber_foundation_kit")).toEqual({kind:"place",itemId:"timber_foundation_kit",piece:"foundation"});
  expect(drakQuickAction("wood_log")).toBeNull();
  expect(drakQuickAction("wolf_meat")).toBeNull();
 });
 it("switches on real combat and returns only after the quiet period",()=>{
  expect(drakBarMode(10000,null,false,false)).toBe("exploration");
  expect(drakBarMode(10000,null,true,false)).toBe("combat");
  expect(drakBarMode(10000,9999,false,false)).toBe("combat");
  expect(drakBarMode(10000+DRAK_COMBAT_QUIET_MS,10000,false,false)).toBe("exploration");
  expect(drakBarMode(10000,9999,true,true)).toBe("exploration");
 });
 it("validates fixed-size assignments and rejects passive items",()=>{
  const slots=Array.from({length:12},(_,i)=>i===0?"wood_axe":null);
  expect(readDrakExplorationSlots(slots)).toEqual(slots);
  expect(readDrakExplorationSlots(["wood_axe"])).toBeNull();
  expect(readDrakExplorationSlots(["wood_log",...slots.slice(1)])).toBeNull();
 });
});
