import {describe,it,expect} from "vitest";
import {CollisionService} from "../services/CollisionService.js";
describe("ranged cover",()=>{
 it("rejects a shot across village obstacle but permits a clear route",()=>{
  const c=new CollisionService("field");
  expect(c.hasRangedLineOfSight(2,6,10,6)).toBe(false);
  expect(c.hasRangedLineOfSight(2,1,10,1)).toBe(true);
  expect(c.hasRangedLineOfSight(0,0,25,0)).toBe(false);
  expect(c.hasRangedLineOfSight(NaN,0,0,0)).toBe(false);
 });
 it("updates cover from living resource nodes",()=>{
  const c=new CollisionService("field");
  c.updateResources([{kind:"rock_node",dead:false,pos:{x:4,z:1}}]);
  expect(c.hasRangedLineOfSight(2,1,8,1)).toBe(false);
  c.updateResources([{kind:"rock_node",dead:true,pos:{x:4,z:1}}]);
  expect(c.hasRangedLineOfSight(2,1,8,1)).toBe(true);
 });
});
