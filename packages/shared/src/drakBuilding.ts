/**
 * Named edge sockets and opposite-facing alignment adapted from JGengine
 * core placement/buildSockets.ts at 9fac6f418af35cafea82685d5e8a794d53c2332f.
 * Copyright 2026 JGengine authors (https://jgengine.com), Apache-2.0.
 * Modified: deterministic integer cells, one-storey support, shared edge
 * occupancy and ownership, server-provided terrain and exclusion checks.
 * LICENSE/NOTICE: docs/third-party/jgengine.
 */
import {readDrakGear,type GearStateV1,type DrakItemId} from "./drakEquipment.js";

export const DRAK_BUILD_GRID=4;
export const DRAK_BUILD_HEIGHT=2.6;
export const DRAK_BUILD_REACH=6;
export const DRAK_BUILD_CAP=80;
export const DRAK_BUILD_WORLD_CAP=480;
export type BuildKind="foundation"|"wall"|"doorway"|"door"|"roof";
export type BuildEdge="north"|"east"|"south"|"west";
export type BuildPiece=Readonly<{id:string;ownerId:string;kind:BuildKind;ix:number;iz:number;y:number;edge?:BuildEdge;supportId?:string;slot:string}>;
export type BuildCommand={kind:"foundation";ix:number;iz:number}|{kind:"foundation";supportId:string;edge:BuildEdge}|{kind:"wall"|"doorway";supportId:string;edge:BuildEdge}|{kind:"door"|"roof";supportId:string};
export type BuildContext={ownerId:string;mapId:string;position:{x:number;z:number};halfExtent:number;ground:(x:number,z:number)=>number;blocked:(x:number,z:number,r:number)=>boolean};
const offsets:Readonly<Record<BuildEdge,readonly[number,number]>>=Object.freeze({north:[0,-1],east:[1,0],south:[0,1],west:[-1,0]});
function validEdge(v:unknown):v is BuildEdge{return typeof v==="string"&&Object.hasOwn(offsets,v);}
function validIndex(v:unknown):v is number{return typeof v==="number"&&Number.isSafeInteger(v)&&Math.abs(v)<=10000;}
function key(ix:number,iz:number){return ix+":"+iz;}
/** Adjacent foundations share exactly one physical wall slot, regardless of
 * which foundation edge the builder selected. No floating-point occupancy. */
export function drakEdgeSlot(ix:number,iz:number,edge:BuildEdge){
 const [dx,dz]=offsets[edge];
 return (dx!==0?"x:":"z:")+key(Math.min(ix,ix+dx),Math.min(iz,iz+dz));
}
export function drakBuildTransform(p:Pick<BuildPiece,"kind"|"ix"|"iz"|"y"|"edge">){
 const [dx,dz]=p.edge?offsets[p.edge]:[0,0];
 const onEdge=p.kind==="wall"||p.kind==="doorway"||p.kind==="door";
 return {x:p.ix*DRAK_BUILD_GRID+(onEdge?dx*DRAK_BUILD_GRID/2:0),z:p.iz*DRAK_BUILD_GRID+(onEdge?dz*DRAK_BUILD_GRID/2:0),
 y:p.y+(p.kind==="roof"?DRAK_BUILD_HEIGHT:0),yaw:onEdge&&dx!==0?Math.PI/2:0};
}
type PlanResult={ok:true;piece:Omit<BuildPiece,"id">}|{ok:false;reason:"invalid"|"map"|"range"|"bounds"|"terrain"|"blocked"|"occupied"|"support"|"permission"|"capacity"};
/** Pure planner, not a placement endpoint. Only server-loaded pieces and
 * authenticated context may be passed by the future transactional adapter. */
export function planDrakBuild(input:unknown,placed:readonly BuildPiece[],ctx:BuildContext):PlanResult{
 const fail=(reason:Extract<PlanResult,{ok:false}>["reason"]):PlanResult=>({ok:false,reason});
 if(ctx.mapId!=="field")return fail("map");
 if(!ctx.ownerId||!Number.isFinite(ctx.halfExtent)||ctx.halfExtent<=0||!Number.isFinite(ctx.position.x)||!Number.isFinite(ctx.position.z)||!input||typeof input!=="object"||Array.isArray(input))return fail("invalid");
 if(placed.length>=DRAK_BUILD_WORLD_CAP||placed.filter(p=>p.ownerId===ctx.ownerId).length>=DRAK_BUILD_CAP)return fail("capacity");
 const cmd=input as Record<string,unknown>,kind=cmd.kind;
 if(kind!=="foundation"&&kind!=="wall"&&kind!=="doorway"&&kind!=="door"&&kind!=="roof")return fail("invalid");
 let ix:number,iz:number,y:number,edge:BuildEdge|undefined,supportId:string|undefined,slot:string;
 if(kind==="foundation"&&cmd.supportId===undefined){
  if(!validIndex(cmd.ix)||!validIndex(cmd.iz))return fail("invalid");
  ix=cmd.ix;iz=cmd.iz;y=0;
 }else{
  if(typeof cmd.supportId!=="string"||cmd.supportId.length>128)return fail("invalid");
  const base=placed.find(p=>p.id===cmd.supportId);
  if(!base)return fail("support");
  if(base.ownerId!==ctx.ownerId)return fail("permission");
  supportId=base.id;ix=base.ix;iz=base.iz;y=base.y;
  if(kind==="door"){
   if(base.kind!=="doorway"||!base.edge)return fail("support");
   edge=base.edge;
  }else{
   if(base.kind!=="foundation")return fail("support");
   if(kind!=="roof"){
    if(!validEdge(cmd.edge))return fail("invalid");
    if(kind==="foundation"){const [dx,dz]=offsets[cmd.edge];ix+=dx;iz+=dz;}else edge=cmd.edge;
   }
  }
 }
 const x=ix*DRAK_BUILD_GRID,z=iz*DRAK_BUILD_GRID,half=DRAK_BUILD_GRID/2;
 if(Math.abs(x)+half>ctx.halfExtent||Math.abs(z)+half>ctx.halfExtent||Math.hypot(x,z)<20)return fail("bounds");
 if(kind==="foundation"){
  const heights=[ctx.ground(x,z),...[-half,half].flatMap(dx=>[-half,half].map(dz=>ctx.ground(x+dx,z+dz)))];
  if(heights.some(h=>!Number.isFinite(h))||Math.max(...heights)-Math.min(...heights)>.4)return fail("terrain");
  const high=Math.max(...heights);
  if(supportId&&Math.abs(y-high)>.2)return fail("terrain");
  if(!supportId)y=high;
  // Conservative footprint circle; future adapter supplies static obstacles,
  // water, authored nodes, portals and other exclusion volumes.
  if(ctx.blocked(x,z,Math.hypot(half,half)))return fail("blocked");
  slot="foundation:"+key(ix,iz);
 }else if(kind==="roof"){
  // At least two opposite structural edges on this platform must exist.
  const has=(e:BuildEdge)=>placed.some(p=>p.ownerId===ctx.ownerId&&(p.kind==="wall"||p.kind==="doorway")&&p.slot==="edge:"+drakEdgeSlot(ix,iz,e)&&Math.abs(p.y-y)<.01);
  if(!(has("north")&&has("south"))&&!(has("east")&&has("west")))return fail("support");
  slot="roof:"+key(ix,iz);
 }else{
  if(!edge)return fail("support");
  slot=(kind==="door"?"door:":"edge:")+drakEdgeSlot(ix,iz,edge);
 }
 const piece={ownerId:ctx.ownerId,kind,ix,iz,y,...(edge?{edge}:{}),...(supportId?{supportId}:{}),slot};
 const t=drakBuildTransform(piece);
 if(Math.hypot(t.x-ctx.position.x,t.z-ctx.position.z)>DRAK_BUILD_REACH)return fail("range");
 if(placed.some(p=>p.slot===slot))return fail("occupied");
 return {ok:true,piece};
}

export const DRAK_BUILD_KITS=Object.freeze({
 foundation:"timber_foundation_kit",wall:"timber_wall_kit",doorway:"timber_doorway_kit",door:"timber_door_kit",roof:"timber_roof_kit",
} as const satisfies Record<BuildKind,DrakItemId>);
export type BuildKitResult={ok:true;piece:Omit<BuildPiece,"id">;gear:GearStateV1;kit:DrakItemId}|{ok:false;reason:Extract<PlanResult,{ok:false}>["reason"]|"stale"|"kit_required"|"conflict"|"unavailable"};
/** Place exactly one previously crafted kit; a failed placement never spends
 * it. Knowledge was checked at crafting time, so traded kits also work. */
export function planDrakBuildKit(input:unknown,gear:GearStateV1,placed:readonly BuildPiece[],ctx:BuildContext):BuildKitResult{
 const s=readDrakGear(gear);
 if(!s||!input||typeof input!=="object"||Array.isArray(input))return {ok:false,reason:"invalid"};
 const cmd=input as Record<string,unknown>;
 if(cmd.gearRevision!==s.revision)return {ok:false,reason:"stale"};
 if(s.revision>=Number.MAX_SAFE_INTEGER)return {ok:false,reason:"capacity"};
 const plan=planDrakBuild(cmd.placement,placed,ctx);
 if(!plan.ok)return plan;
 const kit=DRAK_BUILD_KITS[plan.piece.kind],qty=s.bag[kit]??0;
 if(qty<1)return {ok:false,reason:"kit_required"};
 if(qty===1)delete s.bag[kit];else s.bag[kit]=qty-1;
 s.revision++;
 return {ok:true,piece:plan.piece,gear:s,kit};
}
