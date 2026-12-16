import {DRAK_ENGRAMS,drakEngram,drakCraftRecipe,drakItem,drakHasStation,knowsDrakRecipe,learnDrakEngram,planDrakCraft,knowledgeEntitlement,knowledgeSpent,type DrakKnowledge,type GearStateV1,type DrakStationAccess,type DrakCraftStation} from "@game/shared";
export const craftingDisciplines=["all",...new Set(DRAK_ENGRAMS.map(d=>d.discipline))];
export type CraftKnowledge={state:DrakKnowledge;level:number;points:number};
const names:Record<DrakCraftStation,string>={hand:"Hand crafting",woodworking:"Bren or your woodworking bench",leatherworking:"Bren or your woodworking bench (leatherworking)",cooking:"Your campfire",smithing:"Your forge"};
export function stationName(station:DrakCraftStation){return names[station];}
export function craftFailure(reason:string){return ({invalid:"Invalid crafting request.",unknown_recipe:"Crafting not implemented for this recipe.",not_learned:"Learn this recipe and its prerequisites first.",station:"Required station unavailable. Move closer and check access.",materials:"Not enough materials.",capacity:"Inventory capacity reached.",stale:"Inventory or recipe knowledge changed. Refresh before retrying.",conflict:"Inventory changed. Refresh before retrying.",busy:"Another action is pending. Try again.",unavailable:"Crafting unavailable in your current state."} as Record<string,string>)[reason]??"Crafting failed.";}
export function learnFailure(reason:string){return ({already_learned:"Already learned",level:"Character level too low",prerequisite:"Prerequisite recipes not learned",points:"Not enough recipe points",stale:"Recipe knowledge changed",conflict:"Recipe knowledge changed",unavailable:"Learning unavailable",invalid:"Invalid recipe knowledge",unknown_recipe:"Unknown recipe"} as Record<string,string>)[reason]??"Learning unavailable";}
export function recipeView(id:string,gear:GearStateV1,k:CraftKnowledge,access:DrakStationAccess,actorReady:boolean){
 const def=drakEngram(id);if(!def)return null;
 const recipe=drakCraftRecipe(id),known=knowsDrakRecipe(k.state,id);
 const missing=def.requires.filter(x=>!knowsDrakRecipe(k.state,x));
 const learning=learnDrakEngram(k.state,k.level,{recipeId:id,revision:k.state.revision});
 const materials=recipe?.inputs.map(x=>({...x,name:drakItem(x.itemId)?.name??x.itemId,have:gear.bag[x.itemId]??0}))??[];
 const station=recipe?{name:stationName(recipe.station),available:drakHasStation(recipe.station,access),hand:recipe.station==="hand"}:null;
 const plan=recipe?planDrakCraft(gear,k.state,k.level,{recipeId:id,gearRevision:gear.revision,knowledgeRevision:k.state.revision},access):null;
 const reasons:string[]=[];
 if(!recipe)reasons.push("Crafting not implemented for this recipe.");
 if(!known)reasons.push("Recipe not learned.");
 if(k.level<def.level)reasons.push("Requires level "+def.level+".");
 if(missing.length)reasons.push("Learn prerequisite recipes.");
 if(station&&!station.available)reasons.push("Required station unavailable.");
 if(materials.some(x=>x.have<x.qty))reasons.push("Not enough materials.");
 if(plan&&!plan.ok&&plan.reason==="capacity")reasons.push(craftFailure("capacity"));
 if(!actorReady)reasons.push("Crafting unavailable in your current state.");
 if(plan&&!plan.ok&&!reasons.length)reasons.push(craftFailure(plan.reason));
 return {def,recipe,known,missing,learning,materials,station,reasons,canCraft:!!plan?.ok&&actorReady};
}
export function filterRecipes(query:string,discipline:string,status:string,k:CraftKnowledge){
 const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 return DRAK_ENGRAMS.filter(d=>{
  const recipe=drakCraftRecipe(d.id),known=knowsDrakRecipe(k.state,d.id);
  const hay=[d.name,d.discipline,recipe&&drakItem(recipe.output.itemId)?.name,recipe&&stationName(recipe.station),...(recipe?.inputs.map(x=>drakItem(x.itemId)?.name)??[])].filter(Boolean).join(" ").toLowerCase();
  return (discipline==="all"||d.discipline===discipline)&&(status==="all"||status===(known?"learned":"unlearned"))&&terms.every(t=>hay.includes(t));
 });
}
export type CraftConfirmation={id:string;kind:"learn"|"craft";gearRevision:number;knowledgeRevision:number;level:number};
export function confirmationCurrent(c:CraftConfirmation,gear:GearStateV1,k:CraftKnowledge,view:ReturnType<typeof recipeView>,busy:boolean){
 return !busy&&!!view&&c.id===view.def.id&&c.gearRevision===gear.revision&&c.knowledgeRevision===k.state.revision&&c.level===k.level&&(c.kind==="craft"?view.canCraft:view.learning.ok);
}
