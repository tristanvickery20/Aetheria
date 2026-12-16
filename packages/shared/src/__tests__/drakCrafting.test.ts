import {describe,it,expect} from "vitest";
import {emptyDrakGear} from "../drakEquipment.js";
import {freshDrakKnowledge,learnDrakEngram,type DrakKnowledge} from "../drakEngrams.js";
import {drakCraftRecipe,drakWoodworkingNearby,planDrakCraft} from "../drakCrafting.js";
const bag=()=>({...emptyDrakGear(),bag:{wood_log:6,stone_chunk:6}});
const cmd=(recipeId:string,k:DrakKnowledge,gearRevision=0)=>({recipeId,gearRevision,knowledgeRevision:k.revision});
function learned(ids:string[],level:number){let s=freshDrakKnowledge();for(const recipeId of ids){const r=learnDrakEngram(s,level,{recipeId,revision:s.revision});if(!r.ok)throw Error(r.reason);s=r.state;}return s;}
describe("Drak craft adapter",()=>{
 it("reuses tool recipe, consumes actual materials and changes revision once",()=>{
  const g=bag(),k=freshDrakKnowledge();
  expect(drakCraftRecipe("recipe_wood_axe")?.inputs).toEqual([{itemId:"wood_log",qty:3}]);
  const r=planDrakCraft(g,k,1,cmd("recipe_wood_axe",k),false);
  expect(r).toMatchObject({ok:true,gear:{revision:1,bag:{wood_log:3,stone_chunk:6,wood_axe:1}}});
  expect(g.bag).toEqual({wood_log:6,stone_chunk:6});
  if(!r.ok)throw Error(r.reason);
  expect(planDrakCraft(r.gear,k,1,cmd("recipe_wood_axe",k),false)).toMatchObject({ok:false,reason:"stale"});
 });
 it("requires learned pick recipe and supports hand-crafting without an ore prerequisite",()=>{
  const g=bag(),k=freshDrakKnowledge();
  expect(planDrakCraft(g,k,1,cmd("recipe_iron_pickaxe",k),false)).toMatchObject({ok:false,reason:"not_learned"});
  const s=learned(["recipe_iron_pickaxe"],1);
  expect(planDrakCraft(g,s,1,cmd("recipe_iron_pickaxe",s),false)).toMatchObject({ok:true,gear:{bag:{wood_log:4,stone_chunk:2,iron_pickaxe:1}}});
 });
 it("requires real woodworking access, ignores fake bench and count fields",()=>{
  const g=bag(),k=learned(["recipe_workbench","recipe_arrows"],2);
  const request={...cmd("recipe_arrows",k),benchTier:999,count:999,woodworking:true};
  expect(drakWoodworkingNearby("field",4,3)).toBe(true);
  expect(drakWoodworkingNearby("dungeon",4,3)).toBe(false);
  expect(drakWoodworkingNearby("field",8,3)).toBe(false);
  expect(planDrakCraft(g,k,2,request,false)).toMatchObject({ok:false,reason:"station"});
  expect(planDrakCraft(g,k,2,request,true)).toMatchObject({ok:true,output:{itemId:"arrows",qty:5},gear:{bag:{wood_log:5,stone_chunk:5,arrows:5}}});
 });
 it("rejects unknown and unimplemented recipes, missing materials and overflow atomically",()=>{
  const k=freshDrakKnowledge(),g=bag();
  expect(planDrakCraft(g,k,1,cmd("recipe_hp_potion",k),false)).toMatchObject({ok:false,reason:"unknown_recipe"});
  expect(planDrakCraft(emptyDrakGear(),k,1,cmd("recipe_wood_axe",k),false)).toMatchObject({ok:false,reason:"materials"});
  const full={...g,bag:{...g.bag,wood_axe:1000000}};
  expect(planDrakCraft(full,k,1,cmd("recipe_wood_axe",k),false)).toMatchObject({ok:false,reason:"capacity"});
  expect(full.bag.wood_log).toBe(6);
 });
});
