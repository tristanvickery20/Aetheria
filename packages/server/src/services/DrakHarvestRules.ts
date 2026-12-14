import {addDrakReward,readDrakGear,type GearStateV1,type DrakItemId} from "@game/shared";
import {createResourceNodeField,type ResourceNodeDef,type ToolProfile} from "../vendor/jgengine/resourceNode.js";

/** Provisional first-slice tuning. The authored manifest, not a client or
 * random runtime chunk spawn, supplies the node id, kind and position. */
const definitions={
 tree_node:{budget:4,respawn:90,resources:[{kind:"wood_log",amount:1}]},
 rock_node:{budget:5,respawn:120,resources:[{kind:"stone_chunk",amount:1}]},
 ore_node:{budget:4,respawn:180,resources:[{kind:"iron_ore",amount:1},{kind:"stone_chunk",amount:1}]},
 berry_bush:{budget:3,respawn:60,resources:[{kind:"berry",amount:2}]},
} as const;
export type DrakResourceKind=keyof typeof definitions;
export type ResourceDefinition={id:string;kind:DrakResourceKind};
/** Sparse durable row: full untouched nodes need no stored row.
 * Keep revision across regrowth so stale commands cannot replay. */
export type DrakResourceState={id:string;budget:number;revision:number;respawnAt:number|null};
export type ResourceGrant={itemId:DrakItemId;qty:number};
export function drakResourceDef(node:ResourceDefinition):ResourceNodeDef|null{
 if(!node||typeof node.id!=="string"||!/^res_[a-z0-9_:-]{1,100}$/.test(node.id)||!Object.hasOwn(definitions,node.kind))return null;
 return {id:node.id,...definitions[node.kind]};
}
function integer(x:unknown,min:number,max=Number.MAX_SAFE_INTEGER):x is number{return typeof x==="number"&&Number.isSafeInteger(x)&&x>=min&&x<=max;}
function project(node:ResourceDefinition,saved:DrakResourceState|null,now:number,blocked:boolean){
 const def=drakResourceDef(node);
 if(!def||!integer(now,0,Number.MAX_SAFE_INTEGER-180000)||typeof blocked!=="boolean")return null;
 if(saved!==null&&(!saved||saved.id!==def.id||!integer(saved.budget,0,def.budget)||!integer(saved.revision,1,Number.MAX_SAFE_INTEGER-1)||(saved.budget===0?!integer(saved.respawnAt,1):saved.respawnAt!==null)))return null;
 const revision=saved?.revision??0;
 const regrown=!!saved&&saved.budget===0&&!blocked&&saved.respawnAt!==null&&now>=saved.respawnAt;
 return {def,state:{id:def.id,budget:regrown?def.budget:saved?.budget??def.budget,revision,respawnAt:regrown?null:saved?.respawnAt??null}};
}
export function projectDrakResource(node:ResourceDefinition,saved:DrakResourceState|null,now:number,blocked=false){
 return project(node,saved,now,blocked)?.state??null;
}
function toolFor(kind:DrakResourceKind,gear:GearStateV1):ToolProfile|null{
 // Tools derive from authoritative equipment, never a client tool label.
 // One unit of budget per hit prevents partial-budget over-yield. No
 // unbounded creature multipliers or tool tiers in the first slice.
 const main=gear.slots.main_hand;
 if(kind==="berry_bush")return !main?{power:1}:null;
 if(kind==="tree_node")return main==="wood_axe"||main==="handaxe"?{power:1,biases:{wood_log:3}}:!main?{power:1}:null;
 if(kind==="rock_node")return main==="iron_pickaxe"?{power:1,biases:{stone_chunk:3}}:!main?{power:1}:null;
 return main==="iron_pickaxe"?{power:1,biases:{iron_ore:2,stone_chunk:1}}:null;
}
/** Pure plan, not a network handler. All inputs except revisions are read
 * from trusted server state. Caller validates ownership, range, LOS,
 * recovery and map/campaign membership, then atomically commits BOTH
 * node revision and gear JSON before publishing. No mutation on failure.
 * Absolute milliseconds allow regrowth during downtime. A blocked
 * footprint prevents harvest/regrowth; after removal an elapsed node
 * refills on demand (not a continuously ticking world simulation). */
export function planDrakHarvest(node:ResourceDefinition,saved:DrakResourceState|null,current:GearStateV1,command:{nodeRevision:unknown;gearRevision:unknown},now:number,blocked:boolean,rng:()=>number){
 const fail=(reason:string)=>({ok:false as const,reason});
 const projected=project(node,saved,now,blocked),gear=readDrakGear(current);
 if(!projected||!gear||!command)return fail("invalid_state");
 const {def,state}=projected;
 if(command.nodeRevision!==state.revision||command.gearRevision!==gear.revision)return fail("stale_revision");
 if(blocked)return fail("blocked");
 if(state.budget===0)return fail("depleted");
 const tool=toolFor(node.kind,gear);
 if(!tool)return fail("wrong_tool");
 // Reuse donor's proven harvest kernel on a transaction-local snapshot.
 // The DB remains the only mutable authority, not a second ticking field.
 const field=createResourceNodeField({nodes:[def],rng});
 if(state.budget!==def.budget)field.hydrate({[def.id]:{id:def.id,budget:state.budget,maxBudget:def.budget,depleted:false,respawnTimer:0,respawnBlocked:false,fraction:state.budget/def.budget}});
 const result=field.harvest(def.id,tool);
 let next=gear;const grants:ResourceGrant[]=[];
 for(const g of result.granted){
  if(!integer(g.amount,1,100))return fail("invalid_yield");
  const updated=addDrakReward(next,g.kind,g.amount);
  if(!updated)return fail("capacity");
  next=updated;grants.push({itemId:g.kind as DrakItemId,qty:g.amount});
 }
 if(!result.harvested||!grants.length)return fail("no_yield");
 return {ok:true as const,grants,gear:next,state:{id:def.id,budget:field.state(def.id).budget,revision:state.revision+1,respawnAt:result.depleted?now+def.respawn!*1000:null} satisfies DrakResourceState};
}
