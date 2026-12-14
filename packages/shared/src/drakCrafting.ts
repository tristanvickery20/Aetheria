import {RECIPES_BY_ID} from "./recipes.js";
import {readDrakGear,addDrakReward,drakItem,type DrakItemId,type GearStateV1} from "./drakEquipment.js";
import {drakEngram,knowsDrakRecipe,readDrakKnowledge,type DrakKnowledge} from "./drakEngrams.js";
import {NPCS} from "./npcs.js";

export type DrakCraftStation="hand"|"woodworking"|"cooking"|"smithing"|"leatherworking";
export type DrakStationAccess={woodworking:boolean;cooking?:boolean;smithing?:boolean;leatherworking?:boolean};
export function drakHasStation(station:DrakCraftStation,access:boolean|DrakStationAccess):boolean{
 if(station==="hand")return true;
 if(typeof access==="boolean")return station==="woodworking"&&access;
 return access[station]===true;
}
type Ingredient=Readonly<{itemId:DrakItemId;qty:number}>;
type DrakCraftRecipe=Readonly<{id:string;inputs:readonly Ingredient[];output:Ingredient;station:DrakCraftStation}>;
const make=(id:string,inputs:readonly Ingredient[],output:Ingredient,station:DrakCraftStation):DrakCraftRecipe=>{
 if(!drakEngram(id)||!drakItem(output.itemId)||!Number.isSafeInteger(output.qty)||output.qty<1||
 inputs.some(x=>!drakItem(x.itemId)||!Number.isSafeInteger(x.qty)||x.qty<1)||new Set(inputs.map(x=>x.itemId)).size!==inputs.length)throw Error("invalid craft recipe");
 return Object.freeze({id,inputs:Object.freeze(inputs.map(x=>Object.freeze({...x}))),output:Object.freeze({...output}),station});
};
/** Reuse the original compatible tool recipes and quantities. Snapshot their
 * definitions, never depend on legacy mutable discovery flags or bench tier. */
function legacyTool(id:string):DrakCraftRecipe{
 const r=RECIPES_BY_ID[id];
 if(!r)throw Error("missing inherited tool recipe");
 return make(id,r.inputs.map(x=>({itemId:x.itemId as DrakItemId,qty:x.qty})),{itemId:r.output.itemId as DrakItemId,qty:r.output.qty},"hand");
}
export const DRAK_CRAFT_RECIPES:readonly DrakCraftRecipe[]=Object.freeze([
 legacyTool("recipe_wood_axe"),legacyTool("recipe_iron_pickaxe"),
 make("recipe_arrows",[{itemId:"wood_log",qty:1},{itemId:"stone_chunk",qty:1}],{itemId:"arrows",qty:5},"woodworking"),
 make("recipe_bolts",[{itemId:"wood_log",qty:1},{itemId:"stone_chunk",qty:1}],{itemId:"bolts",qty:5},"woodworking"),
 // Keep the whole construction candidate isolated until placement is wired.
 // Hand crafting allows a level-one shelter outside town.
 make("recipe_timber_foundation",[{itemId:"wood_log",qty:5},{itemId:"stone_chunk",qty:2}],{itemId:"timber_foundation_kit",qty:1},"hand"),
 make("recipe_timber_wall",[{itemId:"wood_log",qty:3}],{itemId:"timber_wall_kit",qty:1},"hand"),
 make("recipe_timber_doorway",[{itemId:"wood_log",qty:3}],{itemId:"timber_doorway_kit",qty:1},"hand"),
 make("recipe_timber_door",[{itemId:"wood_log",qty:2}],{itemId:"timber_door_kit",qty:1},"hand"),
 make("recipe_timber_roof",[{itemId:"wood_log",qty:4}],{itemId:"timber_roof_kit",qty:1},"hand"),
 make("recipe_workbench",[{itemId:"wood_log",qty:6},{itemId:"stone_chunk",qty:2}],{itemId:"workbench_kit",qty:1},"hand"),
 make("recipe_campfire",[{itemId:"wood_log",qty:3},{itemId:"stone_chunk",qty:3}],{itemId:"campfire_kit",qty:1},"hand"),
 make("recipe_storage_chest",[{itemId:"wood_log",qty:5}],{itemId:"storage_chest_kit",qty:1},"woodworking"),
 // Adapt inherited cooked-meat recipe to the persistent wolf reward IDs.
 make("recipe_cooked_meat",[{itemId:"wolf_meat",qty:1},{itemId:"wood_log",qty:1}],{itemId:"cooked_wolf_meat",qty:1},"cooking"),
 make("recipe_forge",[{itemId:"stone_chunk",qty:12},{itemId:"wood_log",qty:4}],{itemId:"forge_kit",qty:1},"woodworking"),
 make("recipe_iron_ingot",[{itemId:"iron_ore",qty:2},{itemId:"wood_log",qty:1}],{itemId:"iron_ingot",qty:1},"smithing"),
 make("recipe_longsword",[{itemId:"iron_ingot",qty:3},{itemId:"wood_log",qty:1}],{itemId:"longsword",qty:1},"smithing"),
 // Legacy leather recipe used raw meat. Use actual pelts instead, with
 // the woodworking bench as the temporary leatherworking surface.
 make("recipe_leather_armor",[{itemId:"wolf_pelt",qty:6}],{itemId:"leather",qty:1},"leatherworking"),
]);
const byId=new Map(DRAK_CRAFT_RECIPES.map(r=>[r.id,r]));
export function drakCraftRecipe(id:unknown){return typeof id==="string"?byId.get(id)??null:null;}
export const DRAK_STATION_REACH=3;
/** Temporary town access point at existing carpenter Bren, not a fabricated
 * placed bench. Replace/extend with real persistent structure stations later. */
export function drakWoodworkingNearby(mapId:unknown,x:number,z:number):boolean{
 const npc=NPCS.find(n=>n.id==="carpenter_field");
 return !!npc&&npc.mapId===mapId&&Number.isFinite(x)&&Number.isFinite(z)&&Math.hypot(npc.x-x,npc.z-z)<=DRAK_STATION_REACH;
}
export type DrakCraftCommand=Readonly<{recipeId:string;gearRevision:number;knowledgeRevision:number}>;
export type DrakCraftResult={ok:true;gear:GearStateV1;recipeId:string;output:Ingredient}|{ok:false;reason:"invalid"|"stale"|"unknown_recipe"|"not_learned"|"station"|"materials"|"capacity"|"unavailable"|"conflict"};
/** Pure transaction. Station access is provided by the authenticated room,
 * never by the client command. One batch per action; no fake queue/timer. */
export function planDrakCraft(gear:GearStateV1,knowledge:DrakKnowledge,level:number,command:unknown,access:boolean|DrakStationAccess):DrakCraftResult{
 const s=readDrakGear(gear),k=readDrakKnowledge(knowledge,level);
 if(!s||!k||!command||typeof command!=="object"||Array.isArray(command))return {ok:false,reason:"invalid"};
 const cmd=command as Partial<DrakCraftCommand>;
 if(cmd.gearRevision!==s.revision||cmd.knowledgeRevision!==k.revision)return {ok:false,reason:"stale"};
 const recipe=drakCraftRecipe(cmd.recipeId),engram=drakEngram(cmd.recipeId);
 if(!recipe||!engram)return {ok:false,reason:"unknown_recipe"};
 if(level<engram.level||!knowsDrakRecipe(k,recipe.id)||!engram.requires.every(r=>knowsDrakRecipe(k,r)))return {ok:false,reason:"not_learned"};
 if(!drakHasStation(recipe.station,access))return {ok:false,reason:"station"};
 if(recipe.inputs.some(x=>(s.bag[x.itemId]??0)<x.qty))return {ok:false,reason:"materials"};
 for(const input of recipe.inputs){
  const left=s.bag[input.itemId]!-input.qty;
  if(left)s.bag[input.itemId]=left;else delete s.bag[input.itemId];
 }
 const next=addDrakReward(s,recipe.output.itemId,recipe.output.qty);
 if(!next)return {ok:false,reason:"capacity"};
 return {ok:true,gear:next,recipeId:recipe.id,output:recipe.output};
}
