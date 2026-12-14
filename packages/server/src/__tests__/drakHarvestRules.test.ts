import {describe,it,expect} from "vitest";
import {emptyDrakGear,type GearStateV1} from "@game/shared";
import {createResourceNodeField} from "../vendor/jgengine/resourceNode.js";
import {planDrakHarvest,projectDrakResource,type ResourceDefinition,type DrakResourceState} from "../services/DrakHarvestRules.js";
const node:ResourceDefinition={id:"res_field_tree_001",kind:"tree_node"};
const g=(tool?:"wood_axe"|"iron_pickaxe"|"dagger"):GearStateV1=>({...emptyDrakGear(),slots:tool?{main_hand:tool}:{}});
const plan=(saved:DrakResourceState|null,gear:GearStateV1,now=1000,blocked=false,n=node)=>planDrakHarvest(n,saved,gear,{nodeRevision:saved?.revision??0,gearRevision:gear.revision},now,blocked,()=>.5);
describe("adopted JGengine resource kernel",()=>{
 it("preserves tool biases, finite budget, depletion and snapshot/refill behavior",()=>{
  const def={id:"rock",budget:2,respawn:10,resources:[{kind:"stone",amount:1},{kind:"ore",amount:1}]};
  const field=createResourceNodeField({nodes:[def],rng:()=>.5});
  expect(field.harvest("rock",{biases:{stone:0,ore:2}}).granted).toEqual([{kind:"ore",amount:2}]);
  expect(field.harvest("rock",{}).depleted).toBe(true);
  expect(field.harvest("rock",{}).granted).toEqual([]);
  const restored=createResourceNodeField({nodes:[def],rng:()=>.5});restored.hydrate(JSON.parse(JSON.stringify(field.snapshot())));
  restored.setRespawnBlocked("rock",true);restored.tick(20);expect(restored.isDepleted("rock")).toBe(true);
  restored.setRespawnBlocked("rock",false);restored.tick(10);expect(restored.state("rock").budget).toBe(2);
 });
});
describe("Drak harvest planning",()=>{
 it("awards integer inventory items from equipped tools, no client-authored rewards",()=>{
  const hands=plan(null,g()),axe=plan(null,g("wood_axe"));
  expect(hands).toMatchObject({ok:true,grants:[{itemId:"wood_log",qty:1}],gear:{bag:{wood_log:1}},state:{budget:3,revision:1}});
  expect(axe).toMatchObject({ok:true,grants:[{itemId:"wood_log",qty:3}],gear:{bag:{wood_log:3}},state:{budget:3,revision:1}});
  expect(plan(null,g("dagger"))).toEqual({ok:false,reason:"wrong_tool"});
  const ore={id:"res_field_ore_001",kind:"ore_node"} as const;
  expect(plan(null,g(),1000,false,ore)).toEqual({ok:false,reason:"wrong_tool"});
  expect(plan(null,g("iron_pickaxe"),1000,false,ore)).toMatchObject({ok:true,gear:{bag:{iron_ore:2,stone_chunk:1}}});
 });
 it("depletes once, persists across JSON reload, regrows at same stable ID after time",()=>{
  let gear=g("wood_axe"),state:DrakResourceState|null=null;
  for(let i=0;i<4;i++){const r=plan(state,gear);if(!r.ok)throw Error(r.reason);state=r.state;gear=r.gear;}
  expect(state).toEqual({id:node.id,budget:0,revision:4,respawnAt:91000});
  const saved=JSON.parse(JSON.stringify(state));
  expect(plan(saved,gear,90999)).toEqual({ok:false,reason:"depleted"});
  expect(projectDrakResource(node,saved,91000,true)?.budget).toBe(0);
  expect(plan(saved,gear,100000,true)).toEqual({ok:false,reason:"blocked"});
  expect(projectDrakResource(node,saved,91000)?.id).toBe(node.id);
  expect(plan(saved,gear,91000)).toMatchObject({ok:true,state:{budget:3,revision:5,respawnAt:null},gear:{bag:{wood_log:15}}});
  expect(planDrakHarvest(node,saved,gear,{nodeRevision:0,gearRevision:gear.revision},91000,false,()=>.5)).toEqual({ok:false,reason:"stale_revision"});
 });
 it("rejects corrupt saved states and inventory overflow without consuming the node",()=>{
  expect(projectDrakResource(node,{id:"wrong",budget:1,revision:1,respawnAt:null},1000)).toBeNull();
  const full={...g("wood_axe"),bag:{wood_log:999999}},before=JSON.stringify(full);
  expect(plan(null,full)).toEqual({ok:false,reason:"capacity"});expect(JSON.stringify(full)).toBe(before);
  expect(planDrakHarvest(node,null,g(),{nodeRevision:0,gearRevision:3},1000,false,()=>.5)).toEqual({ok:false,reason:"stale_revision"});
 });
});
