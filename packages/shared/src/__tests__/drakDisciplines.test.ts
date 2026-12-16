import {describe,it,expect} from "vitest";
import {emptyDrakGear} from "../drakEquipment.js";
import {freshDrakKnowledge,learnDrakEngram,type DrakKnowledge} from "../drakEngrams.js";
import {planDrakCraft} from "../drakCrafting.js";
import {planDrakBuildKit,drakFixtureNearby,type BuildPiece,type BuildContext} from "../drakBuilding.js";
function learn(ids:string[]){let k=freshDrakKnowledge();for(const recipeId of ids){const r=learnDrakEngram(k,3,{recipeId,revision:k.revision});if(!r.ok)throw Error(r.reason);k=r.state;}return k;}
const cmd=(recipeId:string,k:DrakKnowledge,gearRevision=0)=>({recipeId,knowledgeRevision:k.revision,gearRevision});
describe("specialized craft access",()=>{
 it("cooks actual wolf meat only at a campfire",()=>{
  const g={...emptyDrakGear(),bag:{wolf_meat:2,wood_log:2}},k=freshDrakKnowledge();
  expect(planDrakCraft(g,k,1,{...cmd("recipe_cooked_meat",k),cooking:true},{woodworking:true})).toMatchObject({ok:false,reason:"station"});
  expect(planDrakCraft(g,k,1,cmd("recipe_cooked_meat",k),{woodworking:false,cooking:true})).toMatchObject({ok:true,gear:{bag:{wolf_meat:1,wood_log:1,cooked_wolf_meat:1}}});
 });
 it("learns forge, builds it, smelts ore and crafts an existing weapon",()=>{
  const k=learn(["recipe_workbench","recipe_forge","recipe_iron_ingot","recipe_longsword"]);
  const gear={...emptyDrakGear(),bag:{stone_chunk:12,wood_log:8,iron_ore:6}};
  const forge=planDrakCraft(gear,k,3,cmd("recipe_forge",k),{woodworking:true});
  if(!forge.ok)throw Error(forge.reason);
  const base:BuildPiece={id:"f",ownerId:"a",kind:"foundation",ix:8,iz:8,y:0,slot:"foundation:8:8"};
  const ctx:BuildContext={ownerId:"a",mapId:"field",position:{x:32,z:34},halfExtent:100,ground:()=>0,blocked:()=>false};
  const placed=planDrakBuildKit({placement:{kind:"forge",supportId:base.id},gearRevision:forge.gear.revision},forge.gear,[base],ctx);
  if(!placed.ok)throw Error(placed.reason);
  const p={...placed.piece,id:"forge"};
  expect(drakFixtureNearby([p],"forge","a","field",32,34)).toBe(true);
  expect(drakFixtureNearby([p],"forge","b","field",32,34)).toBe(false);
  expect(planDrakCraft(placed.gear,k,3,cmd("recipe_iron_ingot",k,placed.gear.revision),{woodworking:true})).toMatchObject({ok:false,reason:"station"});
  let g=placed.gear;
  for(let i=0;i<3;i++){const r=planDrakCraft(g,k,3,cmd("recipe_iron_ingot",k,g.revision),{woodworking:false,smithing:true});if(!r.ok)throw Error(r.reason);g=r.gear;}
  const sword=planDrakCraft(g,k,3,cmd("recipe_longsword",k,g.revision),{woodworking:false,smithing:true});
  expect(sword).toMatchObject({ok:true,gear:{bag:{longsword:1}}});
  if(sword.ok)expect(sword.gear.bag.iron_ingot).toBeUndefined();
 });
 it("uses pelts rather than meat for leather armor",()=>{
  const k=learn(["recipe_leather_armor"]),g={...emptyDrakGear(),bag:{wolf_pelt:6}};
  expect(planDrakCraft(g,k,3,cmd("recipe_leather_armor",k),{woodworking:false,smithing:true})).toMatchObject({ok:false,reason:"station"});
  expect(planDrakCraft(g,k,3,cmd("recipe_leather_armor",k),{woodworking:true,leatherworking:true})).toMatchObject({ok:true,gear:{bag:{leather:1}}});
 });
});
