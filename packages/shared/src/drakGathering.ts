/**
 * Finite budget and tool-yield transition adapted from JGengine core
 * packages/core/src/world/resourceNode.ts, revision 9fac6f418af35cafea82685d5e8a794d53c2332f.
 * Copyright 2026 JGengine authors (https://jgengine.com), Apache-2.0.
 * Modified for Drak: immutable per-hit plan, integer item quantities,
 * authoritative gear, fixed manifest IDs, epoch-based refill, SQL CAS.
 * License/NOTICE: docs/third-party/jgengine/{LICENSE,NOTICE}.
 */
import {MAPS} from "./maps.js";
import {addDrakReward,readDrakGear,type GearStateV1,type DrakItemId} from "./drakEquipment.js";

export const DRAK_RESOURCE_DEFS={
 tree_node:{itemId:"wood_log",budget:6,respawnMs:60000},
 rock_node:{itemId:"stone_chunk",budget:6,respawnMs:60000},
 berry_bush:{itemId:"berry",budget:4,respawnMs:45000},
 ore_node:{itemId:"iron_ore",budget:8,respawnMs:90000},
 crystal_node:{itemId:"crystal",budget:8,respawnMs:120000},
} as const satisfies Record<string,{itemId:DrakItemId;budget:number;respawnMs:number}>;
export type DrakResourceKind=keyof typeof DRAK_RESOURCE_DEFS;
export type DrakResourceLocation=Readonly<{id:string;mapId:"field";kind:DrakResourceKind;x:number;z:number}>;
export function isDrakResourceKind(kind:unknown):kind is DrakResourceKind{
 return typeof kind==="string"&&Object.hasOwn(DRAK_RESOURCE_DEFS,kind);
}
/** Preview manifest v1: preserve the existing seeded field map coordinates.
 * Resource state never changes geography. Dynamic chunk nodes are not yet
 * part of the authoritative Drak manifest; room migration follows R2B. */
export const DRAK_RESOURCE_MANIFEST:readonly DrakResourceLocation[]=Object.freeze(
 MAPS.field.spawns.flatMap(({kind,x,z})=>isDrakResourceKind(kind)?
  [Object.freeze({id:"rn1:field:"+kind+":"+Math.round(x*10)+":"+Math.round(z*10),mapId:"field" as const,kind,x,z})]:[])
);
const manifest=new Map(DRAK_RESOURCE_MANIFEST.map(n=>[n.id,n]));
if(manifest.size!==DRAK_RESOURCE_MANIFEST.length)throw Error("duplicate fixed Drak resource IDs");
export function drakResourceNode(mapId:unknown,id:unknown):DrakResourceLocation|null{
 return mapId==="field"&&typeof id==="string"?manifest.get(id)??null:null;
}
export type DrakResourceState=Readonly<{revision:number;remaining:number;respawnAt:number|null}>;
export const DRAK_HARVEST_REACH=2.5;
export const DRAK_HARVEST_MS=1250;
const MAX_REVISION=2147483647;
export function freshDrakResource(node:DrakResourceLocation):DrakResourceState{
 return {revision:0,remaining:DRAK_RESOURCE_DEFS[node.kind].budget,respawnAt:null};
}
export function projectDrakResource(node:DrakResourceLocation,state:DrakResourceState,now:number,suppressed=false):DrakResourceState|null{
 const def=DRAK_RESOURCE_DEFS[node.kind];
 if(!Number.isSafeInteger(now)||now<0||!Number.isSafeInteger(state.revision)||state.revision<0||state.revision>=MAX_REVISION||
 !Number.isSafeInteger(state.remaining)||state.remaining<0||state.remaining>def.budget||
 (state.remaining===0?state.respawnAt===null||!Number.isSafeInteger(state.respawnAt)||state.respawnAt<0:state.respawnAt!==null))return null;
 if(state.remaining===0&&state.respawnAt!==null&&now>=state.respawnAt&&!suppressed)return {...state,remaining:def.budget,respawnAt:null};
 return {...state};
}
/** Tool is inferred from server-saved main hand, not a request. Hand harvest
 * represents loose sticks, stones and berries rather than cutting barehanded. */
export function drakHarvestPower(kind:DrakResourceKind,gear:GearStateV1){
 const tool=gear.slots.main_hand,axe=tool==="wood_axe"||tool==="handaxe"||tool==="battleaxe"||tool==="greataxe",pick=tool==="iron_pickaxe";
 if(kind==="tree_node")return axe?3:1;
 if(kind==="rock_node")return pick?3:1;
 if(kind==="berry_bush")return 2;
 return pick?2:0;
}
export type DrakHarvestCommand=Readonly<{nodeRevision:number;gearRevision:number}>;
export type DrakHarvestResult={ok:true;node:DrakResourceState;gear:GearStateV1;itemId:DrakItemId;qty:number}|{ok:false;reason:"invalid"|"stale"|"range"|"depleted"|"suppressed"|"tool_required"|"capacity"|"conflict"|"unavailable"};
export function planDrakHarvest(node:DrakResourceLocation,state:DrakResourceState,current:GearStateV1,command:DrakHarvestCommand,position:{x:number;z:number},now:number,suppressed=false):DrakHarvestResult{
 const gear=readDrakGear(current),projected=projectDrakResource(node,state,now,suppressed),def=DRAK_RESOURCE_DEFS[node.kind];
 if(!gear||!projected||!Number.isFinite(position.x)||!Number.isFinite(position.z)||now>Number.MAX_SAFE_INTEGER-def.respawnMs)return {ok:false,reason:"invalid"};
 if(command.nodeRevision!==state.revision||command.gearRevision!==gear.revision)return {ok:false,reason:"stale"};
 if(Math.hypot(node.x-position.x,node.z-position.z)>DRAK_HARVEST_REACH)return {ok:false,reason:"range"};
 if(suppressed)return {ok:false,reason:"suppressed"};
 if(projected.remaining===0)return {ok:false,reason:"depleted"};
 const power=drakHarvestPower(node.kind,gear);
 if(power<=0)return {ok:false,reason:"tool_required"};
 // Adapted donor finite-budget clamp; grant at most the actual remaining
 // quantity so a powerful tool cannot multiply the final partial harvest.
 const spent=Math.min(power,projected.remaining);
 const next=addDrakReward(gear,def.itemId,spent);
 if(!next)return {ok:false,reason:"capacity"};
 const remaining=projected.remaining-spent;
 return {ok:true,gear:next,itemId:def.itemId,qty:spent,node:{revision:state.revision+1,remaining,respawnAt:remaining===0?now+def.respawnMs:null}};
}
