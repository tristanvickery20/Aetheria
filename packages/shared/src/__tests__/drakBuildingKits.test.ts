import {describe,it,expect} from "vitest";
import {emptyDrakGear} from "../drakEquipment.js";
import {freshDrakKnowledge,learnDrakEngram} from "../drakEngrams.js";
import {planDrakCraft} from "../drakCrafting.js";
import {planDrakBuildKit,type BuildContext,type BuildPiece} from "../drakBuilding.js";
const ctx:BuildContext={ownerId:"owner",mapId:"field",position:{x:32,z:32},halfExtent:100,ground:()=>0,blocked:()=>false};
const placement={kind:"foundation",ix:8,iz:8};
describe("craft and place a construction kit",()=>{
 it("learns, crafts and spends one kit exactly once",()=>{
  const g={...emptyDrakGear(),bag:{wood_log:5,stone_chunk:2}};
  const learned=learnDrakEngram(freshDrakKnowledge(),1,{recipeId:"recipe_timber_foundation",revision:0});
  if(!learned.ok)throw Error(learned.reason);
  const craft=planDrakCraft(g,learned.state,1,{recipeId:"recipe_timber_foundation",gearRevision:0,knowledgeRevision:1},false);
  expect(craft).toMatchObject({ok:true,gear:{revision:1,bag:{timber_foundation_kit:1}}});
  if(!craft.ok)throw Error(craft.reason);
  expect(craft.gear.bag.wood_log).toBeUndefined();expect(craft.gear.bag.stone_chunk).toBeUndefined();
  const placed=planDrakBuildKit({placement,gearRevision:1},craft.gear,[],ctx);
  expect(placed).toMatchObject({ok:true,piece:{slot:"foundation:8:8",ownerId:"owner"},gear:{revision:2,bag:{}}});
  if(!placed.ok)throw Error(placed.reason);
  expect(placed.gear.bag.timber_foundation_kit).toBeUndefined();
  expect(craft.gear.bag.timber_foundation_kit).toBe(1);
  expect(planDrakBuildKit({placement,gearRevision:1},placed.gear,[],ctx)).toMatchObject({ok:false,reason:"stale"});
 });
 it("does not spend a kit for invalid geometry, occupied space or missing support",()=>{
  const g={...emptyDrakGear(),bag:{timber_foundation_kit:1,timber_wall_kit:1}};
  const command={placement,gearRevision:0};
  expect(planDrakBuildKit(command,g,[],{...ctx,blocked:()=>true})).toMatchObject({ok:false,reason:"blocked"});
  const first=planDrakBuildKit(command,g,[],ctx);
  if(!first.ok)throw Error(first.reason);
  const p:BuildPiece={...first.piece,id:"first"};
  expect(planDrakBuildKit(command,g,[p],ctx)).toMatchObject({ok:false,reason:"occupied"});
  expect(planDrakBuildKit({placement:{kind:"wall",supportId:"no",edge:"north"},gearRevision:0},g,[],ctx)).toMatchObject({ok:false,reason:"support"});
  expect(g.bag).toEqual({timber_foundation_kit:1,timber_wall_kit:1});
  expect(planDrakBuildKit(command,emptyDrakGear(),[],ctx)).toMatchObject({ok:false,reason:"kit_required"});
 });
});
