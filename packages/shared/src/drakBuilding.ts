/**
 * Named edge sockets and opposite-facing alignment adapted from JGengine
 * core placement/buildSockets.ts at 9fac6f418af35cafea82685d5e8a794d53c2332f.
 * Copyright 2026 JGengine authors (https://jgengine.com), Apache-2.0.
 * Modified: deterministic integer cells, one-storey support, shared edge
 * occupancy and ownership, server-provided terrain and exclusion checks.
 * LICENSE/NOTICE: docs/third-party/jgengine.
 */
import {readDrakGear,type GearStateV1,type DrakItemId} from "./drakEquipment.js";
import {MAPS,HOUSE_SLOTS} from "./maps.js";
import {CAVES} from "./biomes.js";
import {NPCS} from "./npcs.js";
import {DRAK_RESOURCE_MANIFEST} from "./drakGathering.js";
import * as terrain from "./drakTerrain.js";

export const DRAK_BUILD_GRID=4;
export const DRAK_BUILD_HEIGHT=2.6;
export const DRAK_BUILD_REACH=6;
export const DRAK_BUILD_CAP=80;
export const DRAK_BUILD_WORLD_CAP=480;
export type BuildKind="foundation"|"wall"|"doorway"|"door"|"roof"|"workbench"|"campfire"|"storage"|"forge";
export type BuildEdge="north"|"east"|"south"|"west";
export type BuildPiece=Readonly<{id:string;ownerId:string;kind:BuildKind;ix:number;iz:number;y:number;edge?:BuildEdge;supportId?:string;slot:string;doorOpen?:boolean;revision?:number}>;
export type BuildCommand={kind:"foundation";ix:number;iz:number}|{kind:"foundation";supportId:string;edge:BuildEdge}|{kind:"wall"|"doorway";supportId:string;edge:BuildEdge}|{kind:"door"|"roof"|"workbench"|"campfire"|"storage"|"forge";supportId:string};
export type BuildContext={ownerId:string;mapId:string;position:{x:number;z:number};halfExtent:number;ground:(x:number,z:number)=>number;blocked:(x:number,z:number,r:number)=>boolean;actorBlocked?:(piece:Omit<BuildPiece,"id">)=>boolean};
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
 if(kind!=="foundation"&&kind!=="wall"&&kind!=="doorway"&&kind!=="door"&&kind!=="roof"&&kind!=="workbench"&&kind!=="campfire"&&kind!=="storage"&&kind!=="forge")return fail("invalid");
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
   if(kind!=="roof"&&kind!=="workbench"&&kind!=="campfire"&&kind!=="storage"&&kind!=="forge"){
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
 }else if(kind==="workbench"||kind==="campfire"||kind==="storage"||kind==="forge"){
  // One furniture/station anchor per foundation for the first slice.
  slot="fixture:"+key(ix,iz);
 }else{
  if(!edge)return fail("support");
  slot=(kind==="door"?"door:":"edge:")+drakEdgeSlot(ix,iz,edge);
 }
 const piece:Omit<BuildPiece,"id">={ownerId:ctx.ownerId,kind,ix,iz,y,...(edge?{edge}:{}),...(supportId?{supportId}:{}),slot,...(kind==="door"?{doorOpen:true,revision:0}:{})};
 const t=drakBuildTransform(piece);
 if(Math.hypot(t.x-ctx.position.x,t.z-ctx.position.z)>DRAK_BUILD_REACH)return fail("range");
 if(placed.some(p=>p.slot===slot))return fail("occupied");
 if(ctx.actorBlocked?.(piece))return fail("blocked");
 return {ok:true,piece};
}

export const DRAK_BUILD_KITS=Object.freeze({
 foundation:"timber_foundation_kit",wall:"timber_wall_kit",doorway:"timber_doorway_kit",door:"timber_door_kit",roof:"timber_roof_kit",workbench:"workbench_kit",campfire:"campfire_kit",storage:"storage_chest_kit",forge:"forge_kit",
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

/** Reuse authored geography. No terrain changes or resource suppression:
 * exclude nodes even while depleted so they can always regenerate. */
export function drakBuildGroundBlocked(x:number,z:number,r:number){
 const overlaps=(o:{x:number;z:number},radius:number)=>Math.hypot(x-o.x,z-o.z)<r+radius;
 if(![x,z,r].every(Number.isFinite)||r<0||r>5)return true;
 if(CAVES.some(o=>overlaps(o,o.r))||HOUSE_SLOTS.some(o=>overlaps(o,3))||MAPS.field.portals.some(o=>overlaps(o,5))||
 (MAPS.field.waters??[]).some(o=>overlaps(o,o.radius))||NPCS.some(o=>o.mapId==="field"&&overlaps(o,2))||
 DRAK_RESOURCE_MANIFEST.some(o=>overlaps(o,1.1))||MAPS.field.spawns.some(o=>overlaps(o,1)))return true;
 for(let dx=-2;dx<=2;dx++)for(let dz=-2;dz<=2;dz++)if(terrain.isWater(x+dx,z+dz))return true;
 const {cx,cz}=terrain.worldToChunk(x,z);
 for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)if(terrain.chunkObstacles(cx+dx,cz+dz).some(o=>overlaps(o,o.r)))return true;
 return false;
}
export function drakBuildWorldContext(ownerId:string,mapId:string,position:{x:number;z:number}):BuildContext{
 return {ownerId,mapId,position,halfExtent:MAPS.field.size/2,ground:(x,z)=>terrain.groundHeight(mapId,x,z),blocked:drakBuildGroundBlocked};
}
export function readBuildProjection(s:{id:string;ownerId:string;buildKind:string;ix:number;iz:number;y:number;edge:string;supportId:string;slot:string;doorOpen?:boolean;revision?:number}):BuildPiece|null{
 const kind=s.buildKind;
 if(kind!=="foundation"&&kind!=="wall"&&kind!=="doorway"&&kind!=="door"&&kind!=="roof"&&kind!=="workbench"&&kind!=="campfire"&&kind!=="storage"&&kind!=="forge")return null;
 if(!s.id||!s.ownerId||!s.slot||!validIndex(s.ix)||!validIndex(s.iz)||!Number.isFinite(s.y))return null;
 if((kind==="wall"||kind==="doorway"||kind==="door")&&!validEdge(s.edge))return null;
 return {id:s.id,ownerId:s.ownerId,kind,ix:s.ix,iz:s.iz,y:s.y,slot:s.slot,...(validEdge(s.edge)?{edge:s.edge}:{}),...(s.supportId?{supportId:s.supportId}:{}),...(kind==="door"?{doorOpen:s.doorOpen!==false,revision:s.revision??0}:{})};
}
/** Wall/post footprint, using existing circular obstacle registry. Closed doors fill the gap. */
export function drakBuildObstacles(p:Pick<BuildPiece,"kind"|"ix"|"iz"|"y"|"edge"|"doorOpen">):{x:number;z:number;r:number}[]{
 if(p.kind==="workbench"||p.kind==="campfire"||p.kind==="storage"||p.kind==="forge"){const t=drakBuildTransform(p);return [{x:t.x,z:t.z,r:p.kind==="workbench"?.65:.55}];}
 if(p.kind!=="wall"&&p.kind!=="doorway"&&!(p.kind==="door"&&p.doorOpen===false))return [];
 const t=drakBuildTransform(p),alongZ=t.yaw!==0;
 const result:{x:number;z:number;r:number}[]=[];
 for(let i=-9;i<=9;i++){
  const offset=i*.2;
  if(p.kind==="doorway"&&Math.abs(offset)<.9)continue;
  if(p.kind==="door"&&Math.abs(offset)>.8)continue;
  result.push({x:t.x+(alongZ?0:offset),z:t.z+(alongZ?offset:0),r:.23});
 }
 return result;
}

export function planDrakDoor(piece:BuildPiece,ownerId:string,position:{x:number;z:number},command:unknown,blocked:(p:BuildPiece)=>boolean){
 const fail=(reason:string)=>({ok:false as const,reason});
 if(piece.kind!=="door"||!command||typeof command!=="object"||Array.isArray(command))return fail("invalid");
 const cmd=command as Record<string,unknown>;
 if(piece.ownerId!==ownerId)return fail("permission");
 if(!Number.isFinite(position.x)||!Number.isFinite(position.z)||typeof cmd.open!=="boolean")return fail("invalid");
 const t=drakBuildTransform(piece);
 if(Math.hypot(t.x-position.x,t.z-position.z)>3)return fail("range");
 const revision=piece.revision??0;
 if(cmd.revision!==revision||revision>=2147483647)return fail("stale");
 if(cmd.open===(piece.doorOpen!==false))return fail("unchanged");
 const next={...piece,doorOpen:cmd.open,revision:revision+1};
 if(!cmd.open&&blocked(next))return fail("blocked");
 return {ok:true as const,piece:next};
}

/** Stations are tied to actual persisted pieces and accessible to the owner
 * only in this initial permissions model. Shared-party access follows later. */
export function drakFixtureNearby(pieces:readonly BuildPiece[],kind:"workbench"|"campfire"|"forge",ownerId:string,mapId:unknown,x:number,z:number,visible?:(x:number,z:number)=>boolean):boolean{
 if(mapId!=="field"||!ownerId||!Number.isFinite(x)||!Number.isFinite(z))return false;
 return pieces.some(p=>{if(p.kind!==kind||p.ownerId!==ownerId)return false;const t=drakBuildTransform(p);return Math.hypot(t.x-x,t.z-z)<=3&&(!visible||visible(t.x,t.z));});
}

// Aim is presentation only: choose the nearest socket, then run the unchanged
// authoritative planner. Do not silently redirect an invalid aim to a valid one.
export function drakAimPlacement(kind:BuildKind,aim:{x:number;z:number},placed:readonly BuildPiece[],ctx:BuildContext,rotation=0):{command:BuildCommand;ghost:Omit<BuildPiece,"id">}|null{
 if(!Number.isFinite(aim.x)||!Number.isFinite(aim.z))return null;
 const edges:BuildEdge[]=["north","east","south","west"];
 const grid=DRAK_BUILD_GRID;
 const owned=placed.filter(p=>p.ownerId===ctx.ownerId);
 const make=(kind:BuildKind,ix:number,iz:number,y:number,edge?:BuildEdge,supportId?:string):Omit<BuildPiece,"id">=>({kind,ix,iz,y,ownerId:ctx.ownerId,slot:"preview",...(edge?{edge}:{}),...(supportId?{supportId}:{}),...(kind==="door"?{doorOpen:true,revision:0}:{})});
 if(kind==="foundation"){
  const ix=Math.round(aim.x/grid),iz=Math.round(aim.z/grid);
  for(const p of owned.filter(p=>p.kind==="foundation").sort((a,b)=>a.id.localeCompare(b.id))){
   const edge=edges.find(e=>p.ix+offsets[e][0]===ix&&p.iz+offsets[e][1]===iz);
   if(edge)return {command:{kind,supportId:p.id,edge},ghost:make(kind,ix,iz,p.y,undefined,p.id)};
  }
  const y=ctx.ground(ix*grid,iz*grid);
  return {command:{kind,ix,iz},ghost:make(kind,ix,iz,Number.isFinite(y)?y:0)};
 }
 const candidates:{base:BuildPiece;edge?:BuildEdge;distance:number}[]=[];
 for(const p of owned){
  if(kind==="door"?p.kind!=="doorway":p.kind!=="foundation")continue;
  if(kind==="wall"||kind==="doorway"){
   for(const edge of edges){const t=drakBuildTransform(make(kind,p.ix,p.iz,p.y,edge,p.id));candidates.push({base:p,edge,distance:Math.hypot(t.x-aim.x,t.z-aim.z)});}
  }else{const t=drakBuildTransform(p);candidates.push({base:p,edge:kind==="door"?p.edge:undefined,distance:Math.hypot(t.x-aim.x,t.z-aim.z)});}
 }
 candidates.sort((a,b)=>a.distance-b.distance||a.base.id.localeCompare(b.base.id)||edges.indexOf(a.edge??"north")-edges.indexOf(b.edge??"north"));
 const nearest=candidates[0];if(!nearest||nearest.distance>grid)return null;
 const p=nearest.base;
 if(kind==="wall"||kind==="doorway"){
  const edge=edges[((edges.indexOf(nearest.edge!)+(Number.isSafeInteger(rotation)?rotation:0))%4+4)%4];
  return {command:{kind,supportId:p.id,edge},ghost:make(kind,p.ix,p.iz,p.y,edge,p.id)};
 }
 return {command:{kind,supportId:p.id},ghost:make(kind,p.ix,p.iz,p.y,nearest.edge,p.id)};
}
