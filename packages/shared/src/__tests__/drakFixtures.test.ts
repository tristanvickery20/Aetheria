import {describe,it,expect} from "vitest";
import {drakFixtureNearby,planDrakBuildKit,drakBuildObstacles,type BuildPiece,type BuildContext} from "../drakBuilding.js";
import {emptyDrakGear} from "../drakEquipment.js";
import {freshDrakKnowledge,learnDrakEngram} from "../drakEngrams.js";
import {planDrakCraft} from "../drakCrafting.js";
const foundation:BuildPiece={id:"f",ownerId:"a",kind:"foundation",ix:8,iz:8,y:0,slot:"foundation:8:8"};
const ctx:BuildContext={ownerId:"a",mapId:"field",position:{x:32,z:34},halfExtent:100,ground:()=>0,blocked:()=>false};
describe("functional base fixtures",()=>{
 it("learns and crafts a bench then places it on owned foundation",()=>{
  const k=learnDrakEngram(freshDrakKnowledge(),2,{recipeId:"recipe_workbench",revision:0});
  if(!k.ok)throw Error(k.reason);
  const g={...emptyDrakGear(),bag:{wood_log:6,stone_chunk:2}};
  const crafted=planDrakCraft(g,k.state,2,{recipeId:"recipe_workbench",gearRevision:0,knowledgeRevision:1},false);
  if(!crafted.ok)throw Error(crafted.reason);
  const placed=planDrakBuildKit({placement:{kind:"workbench",supportId:"f"},gearRevision:1},crafted.gear,[foundation],ctx);
  if(!placed.ok)throw Error(placed.reason);
  const bench={...placed.piece,id:"b"};
  expect(bench.slot).toBe("fixture:8:8");
  expect(placed.gear.bag.workbench_kit).toBeUndefined();
  expect(drakBuildObstacles(bench)).toHaveLength(1);
  expect(drakFixtureNearby([bench],"workbench","a","field",32,34)).toBe(true);
  expect(drakFixtureNearby([bench],"workbench","b","field",32,34)).toBe(false);
  expect(drakFixtureNearby([bench],"workbench","a","field",32,36)).toBe(false);
  expect(drakFixtureNearby([bench],"workbench","a","dungeon",32,34)).toBe(false);
  const g2={...emptyDrakGear(),bag:{campfire_kit:1}};
  expect(planDrakBuildKit({placement:{kind:"campfire",supportId:"f"},gearRevision:0},g2,[foundation,bench],ctx)).toMatchObject({ok:false,reason:"occupied"});
 });
 it("crafts a starter campfire without station or extra currency",()=>{
  const gear={...emptyDrakGear(),bag:{wood_log:3,stone_chunk:3}};
  expect(planDrakCraft(gear,freshDrakKnowledge(),1,{recipeId:"recipe_campfire",gearRevision:0,knowledgeRevision:0},false)).toMatchObject({ok:true,gear:{bag:{campfire_kit:1}}});
 });
});
