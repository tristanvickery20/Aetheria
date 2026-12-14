import {planDrakStorage,readDrakStorageJson,readDrakGearJson,DRAK_STORAGE_REACH,DRAK_BUILD_GRID,type StorageResult} from "@game/shared";
import {prisma} from "../db.js";
import {drakKnowledgeSelect,getKnowledge} from "./DrakKnowledge.js";
import {publishDrakGear} from "./DrakGearUpdates.js";
type Access=()=>{x:number;z:number;visible:(x:number,z:number)=>boolean}|null;
function reachable(row:{ix:number;iz:number},access:Access){
 const p=access(),x=row.ix*DRAK_BUILD_GRID,z=row.iz*DRAK_BUILD_GRID;
 return !!p&&Number.isFinite(p.x)&&Number.isFinite(p.z)&&Math.hypot(x-p.x,z-p.z)<=DRAK_STORAGE_REACH&&p.visible(x,z);
}
export async function loadDrakStorage(ownerId:string,id:string,access:Access){
 const row=await prisma.drakStructure.findFirst({where:{id,ownerId,mapId:"field",kind:"storage"}});
 if(!row||!reachable(row,access))return null;
 return readDrakStorageJson(row.storageJson);
}
class StorageConflict extends Error{}
export async function commitDrakStorage(ownerId:string,id:string,input:unknown,access:Access):Promise<StorageResult>{
 try{
  const result=await prisma.$transaction(async(tx):Promise<StorageResult>=>{
   const row=await tx.drakStructure.findFirst({where:{id,ownerId,mapId:"field",kind:"storage"}});
   const character=await tx.character.findUnique({where:{id:ownerId},select:drakKnowledgeSelect});
   const gear=readDrakGearJson(character?.drakGearJson);
   if(!row||!character||!gear||!getKnowledge(character)||!reachable(row,access))return {ok:false,reason:"unavailable"};
   const storage=readDrakStorageJson(row.storageJson);if(!storage)return {ok:false,reason:"invalid"};
   const plan=planDrakStorage(gear,storage,input);if(!plan.ok)return plan;
   const updated=await tx.character.updateMany({where:{id:ownerId,...character},data:{drakGearJson:JSON.stringify(plan.gear)}});
   if(updated.count!==1)throw new StorageConflict();
   const chest=await tx.drakStructure.updateMany({where:{id,ownerId,kind:"storage",mapId:"field",storageJson:row.storageJson},data:{storageJson:JSON.stringify(plan.storage)}});
   if(chest.count!==1)throw new StorageConflict();
   return plan;
  });
  if(result.ok)publishDrakGear(ownerId,result.gear);
  return result;
 }catch(e){
  const code=e&&typeof e==="object"&&"code" in e?e.code:null;
  if(e instanceof StorageConflict||code==="P2034")return {ok:false,reason:"conflict"};
  throw e;
 }
}
