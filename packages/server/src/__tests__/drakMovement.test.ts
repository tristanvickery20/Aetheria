import {describe,it,expect} from "vitest";
import {CollisionService} from "../services/CollisionService.js";
import {drakTerrain} from "@game/shared";
describe("authoritative movement and collision",()=>{
 const node=(x:number,z:number,dead=false)=>({kind:"tree_node",pos:{x,z},dead});
 it("uses actual live resource coordinates and removes harvested obstacles",()=>{
  const c=new CollisionService("dungeon");
  c.updateResources([node(12,3)]);
  expect(c.isBlocked(12,3)).toBe(true);
  expect(c.isBlocked(9.6,2.4)).toBe(false);
  c.updateResources([node(12,3,true)]);
  expect(c.isBlocked(12,3)).toBe(false);
 });
 it("preserves survival-adjusted or clamped displacement",()=>{
  const c=new CollisionService("dungeon");
  c.updateResources([]);
  const p={pos:{x:.2,z:.1}};
  c.resolve(p,0,0,1,1,100,1);
  expect(p.pos.x).toBeCloseTo(.2,8);expect(p.pos.z).toBeCloseTo(.1,8);
  const stunned={pos:{x:0,z:0}};
  c.resolve(stunned,0,0,1,0,100,1);
  expect(stunned.pos).toEqual({x:0,z:0});
 });
 it("does not tunnel through trees or turn perpendicular",()=>{
  const c=new CollisionService("dungeon");
  c.updateResources([node(1,0)]);
  const p={pos:{x:2,z:0}};
  c.resolve(p,0,0);
  expect(p.pos.x).toBeLessThan(.21);expect(p.pos.z).toBe(0);
 });
 it("can escape overlapping obstacles and does not walk deeper inside",()=>{
  const c=new CollisionService("dungeon");
  c.updateResources([node(0,0)]);
  const out={pos:{x:1,z:0}};
  c.resolve(out,0,0);
  expect(out.pos.x).toBeCloseTo(1,8);
  const inside={pos:{x:0,z:0}};
  c.resolve(inside,.3,0);
  expect(inside.pos.x).toBeCloseTo(.3,8);
 });
 it("uses deterministic visible terrain decorations and resets map-specific collision",()=>{
  const c=new CollisionService("field"),o=drakTerrain.chunkObstacles(2,-1)[0];
  expect(o).toBeDefined();expect(c.isBlocked(o.x,o.z)).toBe(true);
  c.setMap("dungeon");c.updateResources([]);
  expect(c.isBlocked(o.x,o.z)).toBe(false);
 });
});
