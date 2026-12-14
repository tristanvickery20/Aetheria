import {DRAK_RESOURCE_MANIFEST,drakResourceNode,freshDrakResource,planDrakHarvest,readDrakGearJson,projectDrakResource,type DrakHarvestCommand,type DrakHarvestResult,type DrakResourceState} from "@game/shared";
import {prisma} from "../db.js";
import {publishDrakGear} from "./DrakGearUpdates.js";
class RetryHarvest extends Error {}
type Row={revision:number;remaining:number;respawnAt:Date|null};
function stateOf(row:Row):DrakResourceState{return {revision:row.revision,remaining:row.remaining,respawnAt:row.respawnAt?.getTime()??null};}
export async function readDrakResourceState(mapId:string,nodeId:string,now=Date.now(),suppressed=false){
 const node=drakResourceNode(mapId,nodeId);if(!node)return null;
 const row=await prisma.drakResourceNode.findUnique({where:{id:node.id}});
 return projectDrakResource(node,row?stateOf(row):freshDrakResource(node),now,suppressed);
}
/** Internal server transaction only. Room must authorize actual session,
 * alive/rest/stun state, map, server position, cooldown, world collision
 * and suppression before dispatch; never expose these arguments as client
 * authority. Node revision and same-row bag CAS prevent duplicated grants. */
export async function harvestDrakResource(characterId:string,mapId:string,nodeId:string,command:DrakHarvestCommand,position:{x:number;z:number},now=Date.now(),suppressed=false):Promise<DrakHarvestResult>{
 const node=drakResourceNode(mapId,nodeId);if(!node)return {ok:false,reason:"invalid"};
 if(!Number.isFinite(position.x)||!Number.isFinite(position.z)||!Number.isSafeInteger(now)||now<0)return {ok:false,reason:"invalid"};
 try{
  const result=await prisma.$transaction(async(tx):Promise<DrakHarvestResult>=>{
   const character=await tx.character.findUnique({where:{id:characterId},select:{job:true,drakHealthVersion:true,drakGearJson:true}});
   const gear=readDrakGearJson(character?.drakGearJson);
   if(!character||!gear||character.drakHealthVersion!==1||(character.job!=="fighter"&&character.job!=="wizard"))return {ok:false,reason:"unavailable"};
   const initial=freshDrakResource(node);
   await tx.drakResourceNode.createMany({data:{id:node.id,revision:initial.revision,remaining:initial.remaining,respawnAt:null},skipDuplicates:true});
   const row=await tx.drakResourceNode.findUniqueOrThrow({where:{id:node.id}});
   const planned=planDrakHarvest(node,stateOf(row),gear,command,position,now,suppressed);
   if(!planned.ok)return planned;
   const updated=await tx.drakResourceNode.updateMany({where:{id:node.id,revision:row.revision},data:{revision:planned.node.revision,remaining:planned.node.remaining,respawnAt:planned.node.respawnAt===null?null:new Date(planned.node.respawnAt)}});
   if(updated.count!==1)throw new RetryHarvest();
   const saved=await tx.character.updateMany({where:{id:characterId,job:character.job,drakHealthVersion:1,drakGearJson:character.drakGearJson},data:{drakGearJson:JSON.stringify(planned.gear)}});
   if(saved.count!==1)throw new RetryHarvest();
   return planned;
  });
  if(result.ok)publishDrakGear(characterId,result.gear);
  return result;
 }catch(e){if(e instanceof RetryHarvest)return {ok:false,reason:"conflict"};throw e;}
}

/** Bounded projection read for the fixed field, including lazy refill. */
export async function listDrakResourceStates(now=Date.now()){
 const rows=await prisma.drakResourceNode.findMany({where:{id:{in:DRAK_RESOURCE_MANIFEST.map(n=>n.id)}}});
 const byId=new Map(rows.map(r=>[r.id,r]));
 return DRAK_RESOURCE_MANIFEST.map(node=>({id:node.id,state:projectDrakResource(node,byId.has(node.id)?stateOf(byId.get(node.id)!):freshDrakResource(node),now)}));
}
