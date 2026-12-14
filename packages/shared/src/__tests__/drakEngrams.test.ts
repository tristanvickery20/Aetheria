import {describe,it,expect} from "vitest";
import {DRAK_ENGRAMS,drakEngram,freshDrakKnowledge,readDrakKnowledgeJson,learnDrakEngram,knowledgeEntitlement,knowledgeSpent,knowsDrakRecipe,type DrakKnowledge} from "../drakEngrams.js";
describe("per-character Engram learning",()=>{
 const learn=(s:DrakKnowledge,id:string,level=1)=>learnDrakEngram(s,level,{recipeId:id,revision:s.revision});
 it("old saves receive only free starter recipes and full earned points",()=>{
  const s=readDrakKnowledgeJson(null,5)!;
  expect(s).toEqual(freshDrakKnowledge());expect(knowledgeEntitlement(5)-knowledgeSpent(s)).toBe(30);
  expect(knowsDrakRecipe(s,"recipe_wood_axe")).toBe(true);expect(knowsDrakRecipe(s,"recipe_iron_pickaxe")).toBe(false);
 });
 it("requires prerequisites, level, and known catalog IDs",()=>{
  const s=freshDrakKnowledge();
  expect(learn(s,"recipe_timber_wall")).toMatchObject({ok:false,reason:"prerequisite"});
  expect(learn(s,"recipe_workbench")).toMatchObject({ok:false,reason:"level"});
  expect(learn(s,"__proto__")).toMatchObject({ok:false,reason:"unknown_recipe"});
  expect(drakEngram("constructor")).toBeNull();
 });
 it("learns permanently without changing the other character or global catalog",()=>{
  const a=freshDrakKnowledge(),b=freshDrakKnowledge();
  const result=learn(a,"recipe_timber_foundation");
  expect(result).toMatchObject({ok:true,points:5,state:{revision:1,learned:["recipe_timber_foundation"]}});
  if(!result.ok)throw Error("expected success");
  expect(knowsDrakRecipe(b,"recipe_timber_foundation")).toBe(false);
  expect(a.learned).toEqual([]);expect(learn(result.state,"recipe_timber_foundation")).toMatchObject({ok:false,reason:"already_learned"});
  expect(learnDrakEngram(result.state,1,{recipeId:"recipe_iron_pickaxe",revision:0})).toMatchObject({ok:false,reason:"stale"});
  expect(readDrakKnowledgeJson(JSON.stringify(result.state),1)).toEqual(result.state);
 });
 it("can learn a basic shelter and pick at level one with no overspend",()=>{
  let s=freshDrakKnowledge();
  for(const id of ["recipe_iron_pickaxe","recipe_timber_foundation","recipe_timber_wall","recipe_timber_doorway","recipe_timber_door","recipe_timber_roof"]){
   const r=learn(s,id);if(!r.ok)throw Error(r.reason);s=r.state;
  }
  expect(knowledgeSpent(s)).toBe(6);
  expect(knowledgeEntitlement(2)-knowledgeSpent(s)).toBe(5);
  expect(learn(s,"recipe_workbench",2)).toMatchObject({ok:true,points:3});
  expect(DRAK_ENGRAMS).toHaveLength(18);
 });
 it("rejects corrupt saves and never resets or grants them implicitly",()=>{
  for(const learned of [["recipe_timber_wall"],["recipe_wood_axe"],["bad"],["recipe_iron_pickaxe","recipe_iron_pickaxe"],["recipe_forge"]]){
   expect(readDrakKnowledgeJson(JSON.stringify({version:1,revision:1,learned}),1)).toBeNull();
  }
  expect(readDrakKnowledgeJson("invalid",1)).toBeNull();
 });
});
