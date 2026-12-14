import {describe,it,expect} from "vitest";
import {emptyDrakGear} from "../drakEquipment.js";
import {drakFoodValue,planDrakFood} from "../drakFood.js";
describe("persistent Drak food",()=>{
 it("consumes one cooked meat and restores only existing hunger",()=>{
  const g={...emptyDrakGear(),bag:{cooked_wolf_meat:2,berry:3}},cmd={itemId:"cooked_wolf_meat",gearRevision:0,hunger:0,qty:99,hp:999};
  const r=planDrakFood(g,30,cmd);
  expect(r).toMatchObject({ok:true,hunger:70,restored:40,gear:{revision:1,bag:{cooked_wolf_meat:1,berry:3}}});
  expect(g.bag.cooked_wolf_meat).toBe(2);
  if(!r.ok)throw Error(r.reason);
  expect(planDrakFood(r.gear,70,cmd)).toMatchObject({ok:false,reason:"stale"});
 });
 it("caps the hunger meter and preserves food at full hunger",()=>{
  const g={...emptyDrakGear(),bag:{berry:1}},cmd={itemId:"berry",gearRevision:0};
  expect(planDrakFood(g,95,cmd)).toMatchObject({ok:true,hunger:100,restored:5,gear:{bag:{}}});
  expect(planDrakFood(g,99,cmd)).toMatchObject({ok:false,reason:"full"});
  expect(planDrakFood(g,50,{...cmd,itemId:"wolf_meat"})).toMatchObject({ok:false,reason:"invalid"});
  expect(drakFoodValue("__proto__")).toBe(0);
  expect(planDrakFood(emptyDrakGear(),50,cmd)).toMatchObject({ok:false,reason:"not_owned"});
 });
});
