import {randomUUID} from "node:crypto";
import {GroundItem,addDrakReward,readDrakGearJson,rollDrakWolfLoot,type GearStateV1} from "@game/shared";
import {prisma} from "../db.js";
import {publishDrakGear} from "./DrakGearUpdates.js";

type Drop={id:string;characterId:string;mapId:string;itemId:string;qty:number;x:number;z:number};
type Claim={ok:true;gear:GearStateV1;itemId:string;qty:number}|{ok:false;reason:"missing"|"range"|"capacity"|"conflict"};
class RetryClaim extends Error {}
export function lootProjection(row:Drop,sid:string){
 const g=new GroundItem();g.id=row.id;g.drakOwnerSid=sid;g.itemId=row.itemId;g.qty=row.qty;g.pos.x=row.x;g.pos.z=row.z;return g;
}
export async function createWolfLoot(characterId:string,mapId:string,x:number,z:number,rng=Math.random){
 const rewards=rollDrakWolfLoot(rng);
 const rows=rewards.map((r,i)=>({id:"dl_"+randomUUID(),characterId,mapId,...r,x:x+Math.cos(i*2.1)*.7,z:z+Math.sin(i*2.1)*.7}));
 await prisma.drakLootDrop.createMany({data:rows});
 return rows;
}
export async function listDrakLoot(characterId:string,mapId:string){
 return prisma.drakLootDrop.findMany({where:{characterId,mapId}});
}
/** Both the claim deletion and gear CAS commit or roll back together. A
 * competing gear edit or pickup must retry from the latest saved state. */
export async function claimDrakLoot(characterId:string,mapId:string,id:string,x:number,z:number):Promise<Claim>{
 if(!id.startsWith("dl_")||!Number.isFinite(x)||!Number.isFinite(z))return {ok:false,reason:"range"};
 for(let i=0;i<4;i++){
  try{
   const result=await prisma.$transaction(async(tx):Promise<Claim>=>{
    const drop=await tx.drakLootDrop.findFirst({where:{id,characterId,mapId}});
    if(!drop)return {ok:false,reason:"missing"};
    if(Math.hypot(drop.x-x,drop.z-z)>2.5)return {ok:false,reason:"range"};
    const c=await tx.character.findUnique({where:{id:characterId},select:{drakGearJson:true,job:true,drakHealthVersion:true}});
    const gear=readDrakGearJson(c?.drakGearJson);
    if(!c||(c.job!=="fighter"&&c.job!=="wizard")||c.drakHealthVersion!==1||!gear)return {ok:false,reason:"missing"};
    const next=addDrakReward(gear,drop.itemId,drop.qty);
    if(!next)return {ok:false,reason:"capacity"};
    const updated=await tx.character.updateMany({where:{id:characterId,job:c.job,drakHealthVersion:1,drakGearJson:c.drakGearJson},data:{drakGearJson:JSON.stringify(next)}});
    if(updated.count!==1)throw new RetryClaim();
    const removed=await tx.drakLootDrop.deleteMany({where:{id,characterId,mapId}});
    if(removed.count!==1)throw new RetryClaim();
    return {ok:true,gear:next,itemId:drop.itemId,qty:drop.qty};
   });
   if(result.ok)publishDrakGear(characterId,result.gear);
   return result;
  }catch(e){if(!(e instanceof RetryClaim))throw e;}
 }
 return {ok:false,reason:"conflict"};
}
