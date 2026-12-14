import {describe,it,expect} from "vitest";
import {emptyDrakGear} from "../drakEquipment.js";
import {planDrakFood} from "../drakFood.js";
describe("survival nutrition",()=>{
 it("consumes one cooked meat and caps hunger without healing",()=>{
  const gear={...emptyDrakGear(),bag:{cooked_wolf_meat:2,berry:1}};
  const result=planDrakFood(gear,80,{itemId:"cooked_wolf_meat",gearRevision:0,qty:100,hunger:0});
  expect(result).toEqual({ok:true,gear:{...gear,revision:1,bag:{cooked_wolf_meat:1,berry:1}},hunger:100,restored:20});
  expect(gear.bag.cooked_wolf_meat).toBe(2);
 });
 it("rejects raw meat, full stomach, missing food and stale revisions",()=>{
  const g={...emptyDrakGear(),bag:{wolf_meat:1,berry:2}};
  expect(planDrakFood(g,50,{itemId:"wolf_meat",gearRevision:0})).toMatchObject({ok:false,reason:"invalid"});
  expect(planDrakFood(g,100,{itemId:"berry",gearRevision:0})).toMatchObject({ok:false,reason:"full"});
  expect(planDrakFood(g,10,{itemId:"cooked_wolf_meat",gearRevision:0})).toMatchObject({ok:false,reason:"not_owned"});
  expect(planDrakFood(g,10,{itemId:"berry",gearRevision:1})).toMatchObject({ok:false,reason:"stale"});
  expect(planDrakFood(g,10,{itemId:"berry",gearRevision:0})).toMatchObject({ok:true,hunger:18,gear:{bag:{berry:1,wolf_meat:1}}});
 });
});
