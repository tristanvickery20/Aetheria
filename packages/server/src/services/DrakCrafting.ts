import {planDrakCraft,readDrakGearJson,type DrakCraftResult,type DrakStationAccess} from "@game/shared";
import {prisma} from "../db.js";
import {drakKnowledgeSelect,getKnowledge} from "./DrakKnowledge.js";
import {publishDrakGear} from "./DrakGearUpdates.js";
/** Internal room service; authorization and live station/range eligibility
 * belong to the authenticated caller. Never expose woodworking as client input.
 * Recheck the live actor immediately before the CAS, after the DB read. */
export async function commitDrakCraft(characterId:string,command:unknown,access:()=>DrakStationAccess|null):Promise<DrakCraftResult>{
 const row=await prisma.character.findUnique({where:{id:characterId},select:drakKnowledgeSelect});
 const current=getKnowledge(row),gear=readDrakGearJson(row?.drakGearJson);
 if(!row||!current||!gear)return {ok:false,reason:"unavailable"};
 const live=access();if(!live)return {ok:false,reason:"unavailable"};
 const plan=planDrakCraft(gear,current.state,current.level,command,live);
 if(!plan.ok)return plan;
 const saved=await prisma.character.updateMany({where:{id:characterId,...row},data:{drakGearJson:JSON.stringify(plan.gear)}});
 if(saved.count!==1)return {ok:false,reason:"conflict"};
 publishDrakGear(characterId,plan.gear);
 return plan;
}
