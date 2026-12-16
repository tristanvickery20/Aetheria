import {DRAK_MAX_GOLD,planDrakMerchant,readDrakGearJson,type DrakMerchantResult} from "@game/shared";
import {prisma} from "../db.js";
import {publishDrakGear} from "./DrakGearUpdates.js";

class RetryWallet extends Error {}
function validGold(n:number){return Number.isSafeInteger(n)&&n>=0&&n<=DRAK_MAX_GOLD;}

/** Legacy in-room rewards/spends are still supported. Persist their delta,
 * rather than overwriting a wallet changed by a committed gear transaction.
 * The caller serializes this with merchant operations for the same character. */
export async function saveDrakWalletSnapshot(characterId:string,delta:number,data:Record<string,any>){
 if(!Number.isSafeInteger(delta))throw Error("invalid wallet delta");
 for(let i=0;i<4;i++){
  try{
   return await prisma.$transaction(async tx=>{
    const c=await tx.character.findUniqueOrThrow({where:{id:characterId},select:{zeny:true}});
    const gold=c.zeny+delta;
    if(!validGold(gold))throw Error("wallet bounds");
    const updated=await tx.character.updateMany({where:{id:characterId,zeny:c.zeny,drakHealthVersion:1},data:{...data,zeny:gold}});
    if(updated.count!==1)throw new RetryWallet();
    return gold;
   });
  }catch(e){if(!(e instanceof RetryWallet))throw e;}
 }
 throw Error("wallet changed repeatedly");
}

/** Server-only exchange. Same row CAS protects against gear edits, pickups,
 * and concurrent wallet changes. A repeated request revision cannot succeed. */
export async function exchangeDrakMerchant(characterId:string,command:unknown,pendingDelta=0):Promise<DrakMerchantResult>{
 if(!Number.isSafeInteger(pendingDelta))return {ok:false,reason:"invalid"};
 for(let i=0;i<4;i++){
  try{
   const result=await prisma.$transaction(async(tx):Promise<DrakMerchantResult>=>{
    const c=await tx.character.findUnique({where:{id:characterId},select:{drakGearJson:true,drakHealthVersion:true,job:true,zeny:true}});
    const gear=readDrakGearJson(c?.drakGearJson);
    if(!c||!gear||(c.job!=="fighter"&&c.job!=="wizard")||c.drakHealthVersion!==1)return {ok:false,reason:"unavailable"};
    const result=planDrakMerchant(gear,c.zeny+pendingDelta,command);
    if(!result.ok)return result;
    const updated=await tx.character.updateMany({where:{id:characterId,drakHealthVersion:1,job:c.job,drakGearJson:c.drakGearJson,zeny:c.zeny},data:{drakGearJson:JSON.stringify(result.gear),zeny:result.gold}});
    if(updated.count!==1)throw new RetryWallet();
    return result;
   });
   if(result.ok)publishDrakGear(characterId,result.gear);
   return result;
  }catch(e){if(!(e instanceof RetryWallet))throw e;}
 }
 return {ok:false,reason:"conflict"};
}
