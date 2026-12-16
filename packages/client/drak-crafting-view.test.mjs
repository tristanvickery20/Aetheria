import test from "node:test";
import assert from "node:assert/strict";
import {emptyDrakGear,freshDrakKnowledge,learnDrakEngram,knowledgeEntitlement,knowledgeSpent} from "@game/shared";
import {recipeView,filterRecipes,confirmationCurrent,craftingDisciplines} from "./src/ui/drakCraftingProjection.ts";
const gear={...emptyDrakGear(),bag:{wood_log:6,stone_chunk:6}};
function knowledge(level=1,ids=[]){let state=freshDrakKnowledge();for(const recipeId of ids){const r=learnDrakEngram(state,level,{recipeId,revision:state.revision});assert.ok(r.ok);state=r.state;}return {state,level,points:knowledgeEntitlement(level)-knowledgeSpent(state)};}
const access={woodworking:false};
test("catalog filters names, actual materials, discipline and learned state",()=>{
 const k=knowledge();assert.ok(craftingDisciplines.includes("smithing"));
 assert.deepEqual(filterRecipes("wooden axe","tools","learned",k).map(x=>x.id),["recipe_wood_axe"]);
 assert.ok(filterRecipes("wood log","woodworking","unlearned",k).some(x=>x.id==="recipe_arrows"));
 assert.equal(filterRecipes("nothingmatches","all","all",k).length,0);
});
test("existing plan controls eligibility, materials, station and output",()=>{
 const k=knowledge(2,["recipe_workbench","recipe_arrows"]);
 const v=recipeView("recipe_arrows",gear,k,access,true);
 assert.equal(v.canCraft,false);assert.equal(v.station.available,false);
 assert.equal(v.recipe.output.qty,5);assert.equal(v.materials[0].have,6);assert.equal(v.materials[0].qty,1);
 assert.ok(v.reasons.includes("Required station unavailable."));
 assert.equal(recipeView("recipe_arrows",gear,k,{woodworking:true},true).canCraft,true);
 assert.equal(recipeView("recipe_arrows",{...gear,bag:{}},k,{woodworking:true},true).canCraft,false);
 assert.equal(recipeView("recipe_arrows",gear,k,{woodworking:true},false).canCraft,false);
 assert.equal(recipeView("recipe_hp_potion",gear,k,access,true).recipe,null);
});
test("learning prerequisites and capacity remain authoritative",()=>{
 const k=knowledge();assert.equal(recipeView("recipe_timber_wall",gear,k,access,true).learning.reason,"prerequisite");
 assert.equal(recipeView("recipe_forge",gear,k,access,true).learning.reason,"level");
 assert.equal(recipeView("recipe_iron_pickaxe",gear,k,access,true).learning.ok,true);
 const v=recipeView("recipe_wood_axe",{...gear,bag:{...gear.bag,wood_axe:1000000}},k,access,true);
 assert.equal(v.canCraft,false);assert.ok(v.reasons.includes("Inventory capacity reached."));
});
test("confirmation fails if requirements, revisions or busy state changed",()=>{
 const k=knowledge(),v=recipeView("recipe_wood_axe",gear,k,access,true),c={id:"recipe_wood_axe",kind:"craft",gearRevision:gear.revision,knowledgeRevision:k.state.revision,level:k.level};
 assert.equal(confirmationCurrent(c,gear,k,v,false),true);
 assert.equal(confirmationCurrent(c,{...gear,revision:1},k,v,false),false);
 assert.equal(confirmationCurrent(c,gear,k,v,true),false);
 assert.equal(confirmationCurrent(c,gear,k,recipeView("recipe_wood_axe",gear,k,access,false),false),false);
});
