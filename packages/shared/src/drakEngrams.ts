/**
 * Prerequisite check and immutable grant pattern adapted from JGengine core
 * economy/techTree.ts and game/unlocks.ts, revision
 * 9fac6f418af35cafea82685d5e8a794d53c2332f.
 * Copyright 2026 JGengine authors (https://jgengine.com), Apache-2.0.
 * Modified: fixed recipe IDs, level-derived points, validated versioned state,
 * no mutable per-user store. LICENSE/NOTICE in docs/third-party/jgengine.
 */
type Discipline="tools"|"cooking"|"woodworking"|"smithing"|"leatherworking"|"alchemy";
type EngramDef=Readonly<{id:string;name:string;discipline:Discipline;level:number;cost:number;requires:readonly string[]}>;
const entry=(id:string,name:string,discipline:Discipline,level:number,cost:number,requires:readonly string[]=[]):EngramDef=>Object.freeze({id,name,discipline,level,cost,requires:Object.freeze([...requires])});
/** First-slice knowledge catalog only. Existing recipe IDs retained where
 * compatible; new construction IDs are reserved for the future craft adapter.
 * No crafting output or station access is enabled by this module alone. */
export const DRAK_ENGRAMS:readonly EngramDef[]=Object.freeze([
 entry("recipe_wood_axe","Wooden axe","tools",1,0),
 entry("recipe_iron_pickaxe","Iron pickaxe","tools",1,1),
 entry("recipe_campfire","Campfire","cooking",1,0),
 entry("recipe_cooked_meat","Cooked meat","cooking",1,0,["recipe_campfire"]),
 entry("recipe_timber_foundation","Timber foundation","woodworking",1,1),
 entry("recipe_timber_wall","Timber wall","woodworking",1,1,["recipe_timber_foundation"]),
 entry("recipe_timber_doorway","Timber doorway","woodworking",1,1,["recipe_timber_wall"]),
 entry("recipe_timber_door","Timber door","woodworking",1,1,["recipe_timber_doorway"]),
 entry("recipe_timber_roof","Timber roof","woodworking",1,1,["recipe_timber_wall"]),
 entry("recipe_workbench","Workbench","woodworking",2,2),
 entry("recipe_storage_chest","Storage chest","woodworking",2,1,["recipe_workbench"]),
 entry("recipe_arrows","Arrows","woodworking",2,1,["recipe_workbench"]),
 entry("recipe_bolts","Crossbow bolts","woodworking",2,1,["recipe_workbench"]),
 entry("recipe_leather_armor","Leather armor","leatherworking",3,2),
 entry("recipe_forge","Forge","smithing",3,2,["recipe_workbench"]),
 entry("recipe_iron_ingot","Smelt iron","smithing",3,1,["recipe_forge"]),
 entry("recipe_longsword","Longsword","smithing",3,2,["recipe_iron_ingot"]),
 entry("recipe_stone_foundation","Stone foundation","woodworking",4,2,["recipe_timber_foundation","recipe_workbench"]),
 entry("recipe_stone_wall","Stone wall","woodworking",4,2,["recipe_stone_foundation","recipe_timber_wall"]),
 entry("recipe_hp_potion","Healing potion","alchemy",4,2),
]);
const catalog=new Map(DRAK_ENGRAMS.map(n=>[n.id,n]));
if(catalog.size!==DRAK_ENGRAMS.length)throw Error("duplicate recipe knowledge ID");
for(const def of DRAK_ENGRAMS){
 const ancestors=new Set<string>();
 function visit(id:string){
  const p=catalog.get(id);if(!p||p.level>def.level||ancestors.has(id))throw Error("invalid recipe prerequisites");
  ancestors.add(id);for(const r of p.requires)visit(r);ancestors.delete(id);
 }
 visit(def.id);
}
export function drakEngram(id:unknown){return typeof id==="string"?catalog.get(id)??null:null;}
/** Proposed cumulative entitlement, not separate XP, gold, or offline accrual.
 * Enough for basic shelter and tools; unspent points carry forward. */
export const DRAK_KNOWLEDGE_POINTS=Object.freeze([6,11,17,24,30] as const);
export function knowledgeEntitlement(level:number){
 if(!Number.isInteger(level)||level<1||level>5)throw RangeError("invalid knowledge level");
 return DRAK_KNOWLEDGE_POINTS[level-1];
}
export type DrakKnowledge=Readonly<{version:1;revision:number;learned:readonly string[]}>;
export const freshDrakKnowledge=():DrakKnowledge=>({version:1,revision:0,learned:[]});
export function knowsDrakRecipe(state:DrakKnowledge,id:unknown):boolean{
 const def=drakEngram(id);return !!def&&(def.cost===0||state.learned.includes(def.id));
}
export function knowledgeSpent(state:DrakKnowledge){return state.learned.reduce((n,id)=>n+(catalog.get(id)?.cost??0),0);}
export function readDrakKnowledge(value:unknown,level:number):DrakKnowledge|null{
 if(!Number.isInteger(level)||level<1||level>5)return null;
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const k=value as DrakKnowledge;
 if(k.version!==1||!Number.isSafeInteger(k.revision)||k.revision<0||k.revision>=Number.MAX_SAFE_INTEGER||!Array.isArray(k.learned)||k.learned.length>DRAK_ENGRAMS.length||new Set(k.learned).size!==k.learned.length)return null;
 const learned:string[]=[];
 for(const id of k.learned){const d=drakEngram(id);if(!d||d.cost===0||d.level>level)return null;learned.push(d.id);}
 const state:DrakKnowledge={version:1,revision:k.revision,learned};
 if(knowledgeSpent(state)>knowledgeEntitlement(level)||learned.some(id=>!catalog.get(id)!.requires.every(r=>knowsDrakRecipe(state,r))))return null;
 return state;
}
export function readDrakKnowledgeJson(value:unknown,level:number):DrakKnowledge|null{
 if(value===null)return freshDrakKnowledge();
 if(typeof value!=="string"||value.length>8192)return null;
 try{return readDrakKnowledge(JSON.parse(value),level);}catch{return null;}
}
export type LearnEngramResult={ok:true;state:DrakKnowledge;points:number}|{ok:false;reason:"invalid"|"unknown_recipe"|"already_learned"|"level"|"prerequisite"|"points"|"stale"|"unavailable"|"conflict"};
/** Trusted level and saved knowledge; request contains only recipe and revision. */
export function learnDrakEngram(current:DrakKnowledge,level:number,command:unknown):LearnEngramResult{
 const s=readDrakKnowledge(current,level);
 if(!s||!command||typeof command!=="object"||Array.isArray(command))return {ok:false,reason:"invalid"};
 const {recipeId,revision}=command as Record<string,unknown>;
 if(revision!==s.revision)return {ok:false,reason:"stale"};
 const def=drakEngram(recipeId);
 if(!def)return {ok:false,reason:"unknown_recipe"};
 if(knowsDrakRecipe(s,def.id))return {ok:false,reason:"already_learned"};
 if(level<def.level)return {ok:false,reason:"level"};
 if(!def.requires.every(id=>knowsDrakRecipe(s,id)))return {ok:false,reason:"prerequisite"};
 const points=knowledgeEntitlement(level)-knowledgeSpent(s);
 if(points<def.cost)return {ok:false,reason:"points"};
 return {ok:true,state:{...s,revision:s.revision+1,learned:[...s.learned,def.id]},points:points-def.cost};
}
