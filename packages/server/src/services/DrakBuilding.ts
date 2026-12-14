import {planDrakDoor,planDrakBuildKit,readDrakGearJson,DRAK_BUILD_WORLD_CAP,type BuildPiece,type BuildContext,type BuildKitResult,type BuildKind,type BuildEdge} from "@game/shared";
import {prisma} from "../db.js";
import {drakKnowledgeSelect,getKnowledge} from "./DrakKnowledge.js";
import {publishDrakGear} from "./DrakGearUpdates.js";
class BuildConflict extends Error {}
type StructureRow={id:string;ownerId:string;kind:string;ix:number;iz:number;y:number;edge:string|null;supportId:string|null;slot:string;doorOpen:boolean;revision:number};
function pieceOf(row:StructureRow):BuildPiece{
 if(!["foundation","wall","doorway","door","roof","workbench","campfire","storage","forge"].includes(row.kind)||!Number.isSafeInteger(row.ix)||!Number.isSafeInteger(row.iz)||!Number.isFinite(row.y)||!row.slot||
 (row.edge!==null&&!["north","east","south","west"].includes(row.edge))||
 (["wall","doorway","door"].includes(row.kind)&&!row.edge))throw Error("Invalid persisted structure");
 return {id:row.id,ownerId:row.ownerId,kind:row.kind as BuildKind,ix:row.ix,iz:row.iz,y:row.y,slot:row.slot,...(row.edge?{edge:row.edge as BuildEdge}:{}),...(row.supportId?{supportId:row.supportId}:{}),...(row.kind==="door"?{doorOpen:row.doorOpen,revision:row.revision}:{})};
}
export async function listDrakStructures(mapId:string):Promise<BuildPiece[]>{
 if(mapId!=="field")return [];
 const rows=await prisma.drakStructure.findMany({where:{mapId},orderBy:{id:"asc"},take:DRAK_BUILD_WORLD_CAP+1});
 if(rows.length>DRAK_BUILD_WORLD_CAP)throw Error("Structure limit exceeded");
 return rows.map(pieceOf);
}
type PlacementResult=({ok:true;structure:BuildPiece;gear:Extract<BuildKitResult,{ok:true}>["gear"]})|Extract<BuildKitResult,{ok:false}>;
/** Internal transaction. Future world handler must authenticate character,
 * supply live terrain, static/water/portal/actor exclusions and current position.
 * Context cannot be passed through from a network message. Never trust a
 * client owner, transform, occupancy slot, height, or resource count.
 * Serializable isolation protects world/owner caps across distinct slots;
 * unique map/slot protects simultaneous identical placements. */
export async function commitDrakPlacement(characterId:string,command:unknown,access:()=>Omit<BuildContext,"ownerId">|null):Promise<PlacementResult>{
 try{
  const result=await prisma.$transaction(async(tx):Promise<PlacementResult>=>{
   const row=await tx.character.findUnique({where:{id:characterId},select:drakKnowledgeSelect});
   const gear=readDrakGearJson(row?.drakGearJson);
   if(!row||!gear||!getKnowledge(row))return {ok:false,reason:"unavailable"};
   const rows=await tx.drakStructure.findMany({where:{mapId:"field"},take:DRAK_BUILD_WORLD_CAP+1});
   const live=access();
   if(!live)return {ok:false,reason:"unavailable"};
   const plan=planDrakBuildKit(command,gear,rows.map(pieceOf),{...live,ownerId:characterId});
   if(!plan.ok)return plan;
   const saved=await tx.character.updateMany({where:{id:characterId,...row},data:{drakGearJson:JSON.stringify(plan.gear)}});
   if(saved.count!==1)throw new BuildConflict();
   const inserted=await tx.drakStructure.create({data:{...plan.piece,mapId:"field"}});
   return {ok:true,structure:pieceOf(inserted),gear:plan.gear};
  },{isolationLevel:"Serializable"});
  if(result.ok)publishDrakGear(characterId,result.gear);
  return result;
 }catch(e){
  const code=e&&typeof e==="object"&&"code" in e?e.code:null;
  if(e instanceof BuildConflict||code==="P2002"||code==="P2034")return {ok:false,reason:"conflict"};
  throw e;
 }
}

/** Owner-only, explicit desired state + revision; replays never toggle twice. */
export async function commitDrakDoor(characterId:string,id:string,command:unknown,access:()=>{position:{x:number;z:number};blocked:(p:BuildPiece)=>boolean}|null){
 const fail=(reason:string)=>({ok:false as const,reason});
 const row=await prisma.drakStructure.findFirst({where:{id,mapId:"field",kind:"door"}});
 if(!row)return fail("invalid");
 const live=access();if(!live)return fail("unavailable");
 const plan=planDrakDoor(pieceOf(row),characterId,live.position,command,live.blocked);
 if(!plan.ok)return plan;
 const saved=await prisma.drakStructure.updateMany({where:{id,ownerId:characterId,kind:"door",mapId:"field",revision:row.revision},data:{doorOpen:plan.piece.doorOpen,revision:plan.piece.revision}});
 return saved.count===1?plan:fail("conflict");
}
