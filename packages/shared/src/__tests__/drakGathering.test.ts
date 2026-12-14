import {describe,it,expect} from "vitest";
import {DRAK_RESOURCE_MANIFEST,DRAK_RESOURCE_DEFS,drakResourceNode,freshDrakResource,planDrakHarvest,projectDrakResource} from "../drakGathering.js";
import {makeDrakStarterGear,DEFAULT_FIGHTER_STARTER} from "../drakStarterGear.js";
const tree=DRAK_RESOURCE_MANIFEST.find(n=>n.kind==="tree_node")!;
const ore=DRAK_RESOURCE_MANIFEST.find(n=>n.kind==="ore_node")!;
const gear=()=>makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)!;
const at={x:tree.x,z:tree.z},now=10000;
describe("fixed resource manifest and pure harvest transaction",()=>{
 it("uses stable unique authored node IDs without changing map positions",()=>{
  expect(DRAK_RESOURCE_MANIFEST.length).toBeGreaterThan(10);
  expect(new Set(DRAK_RESOURCE_MANIFEST.map(n=>n.id)).size).toBe(DRAK_RESOURCE_MANIFEST.length);
  for(const n of DRAK_RESOURCE_MANIFEST)expect(drakResourceNode("field",n.id)).toEqual(n);
  expect(drakResourceNode("dungeon",tree.id)).toBeNull();
  expect(drakResourceNode("field","__proto__")).toBeNull();
 });
 it("gathers directly into the same bag; never mutates caller state",()=>{
  const g=gear(),s=freshDrakResource(tree);
  const a=planDrakHarvest(tree,s,g,{nodeRevision:0,gearRevision:0},at,now);
  expect(a).toMatchObject({ok:true,qty:1,itemId:"wood_log",node:{remaining:5,revision:1},gear:{revision:1,bag:{wood_log:1}}});
  expect(s.remaining).toBe(6);expect(g.bag.wood_log).toBeUndefined();
 });
 it("equipped axes increase yield, clamped to actual remaining budget",()=>{
  const g=gear();g.slots.main_hand="handaxe";
  const a=planDrakHarvest(tree,{revision:5,remaining:2,respawnAt:null},g,{nodeRevision:5,gearRevision:0},at,now);
  expect(a).toMatchObject({ok:true,qty:2,node:{remaining:0,revision:6,respawnAt:now+DRAK_RESOURCE_DEFS.tree_node.respawnMs}});
 });
 it("refills at the same node after the exact timer, unless suppressed",()=>{
  const s={revision:7,remaining:0,respawnAt:now};
  expect(projectDrakResource(tree,s,now-1)).toEqual(s);
  expect(projectDrakResource(tree,s,now,true)).toEqual(s);
  expect(projectDrakResource(tree,s,now)).toEqual({revision:7,remaining:6,respawnAt:null});
  expect(planDrakHarvest(tree,s,gear(),{nodeRevision:7,gearRevision:0},at,now-1)).toMatchObject({ok:false,reason:"depleted"});
  expect(planDrakHarvest(tree,s,gear(),{nodeRevision:7,gearRevision:0},at,now,true)).toMatchObject({ok:false,reason:"suppressed"});
 });
 it("rejects stale gear and node versions, range, invalid state, and bag overflow",()=>{
  const s=freshDrakResource(tree),g=gear();
  expect(planDrakHarvest(tree,s,g,{nodeRevision:1,gearRevision:0},at,now)).toMatchObject({ok:false,reason:"stale"});
  expect(planDrakHarvest(tree,s,g,{nodeRevision:0,gearRevision:1},at,now)).toMatchObject({ok:false,reason:"stale"});
  expect(planDrakHarvest(tree,s,g,{nodeRevision:0,gearRevision:0},{x:tree.x+3,z:tree.z},now)).toMatchObject({ok:false,reason:"range"});
  expect(projectDrakResource(tree,{...s,remaining:-1},now)).toBeNull();
  g.bag.wood_log=1000000;
  expect(planDrakHarvest(tree,s,g,{nodeRevision:0,gearRevision:0},at,now)).toMatchObject({ok:false,reason:"capacity"});
 });
 it("requires a real equipped pick for ore; holding one in the bag is not enough",()=>{
  const g=gear(),p={x:ore.x,z:ore.z},s=freshDrakResource(ore);
  g.bag.iron_pickaxe=1;
  expect(planDrakHarvest(ore,s,g,{nodeRevision:0,gearRevision:0},p,now)).toMatchObject({ok:false,reason:"tool_required"});
  delete g.bag.iron_pickaxe;g.slots.main_hand="iron_pickaxe";
  expect(planDrakHarvest(ore,s,g,{nodeRevision:0,gearRevision:0},p,now)).toMatchObject({ok:true,itemId:"iron_ore",qty:2});
 });
});
