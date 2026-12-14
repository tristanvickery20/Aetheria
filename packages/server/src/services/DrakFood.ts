import {planDrakFood,readDrakGearJson,type FoodResult} from "@game/shared";
import {prisma} from "../db.js";
import {drakKnowledgeSelect,getKnowledge} from "./DrakKnowledge.js";
import {publishDrakGear} from "./DrakGearUpdates.js";
/** Called within the authenticated room's per-character write queue.
 * The live hunger snapshot is server supplied, never client supplied.
 * One SQL CAS commits the food debit and resulting hunger together. */
export async function commitDrakFood(characterId:string,input:unknown,liveHunger:()=>number|null):Promise<FoodResult>{
 const row=await prisma.character.findUnique({where:{id:characterId},select:{...drakKnowledgeSelect,hunger:true}});
 const gear=readDrakGearJson(row?.drakGearJson);
 if(!row||!gear||!getKnowledge(row))return {ok:false,reason:"unavailable"};
 const hunger=liveHunger();if(hunger===null)return {ok:false,reason:"unavailable"};
 const plan=planDrakFood(gear,hunger,input);
 if(!plan.ok)return plan;
 const saved=await prisma.character.updateMany({where:{id:characterId,...row},data:{drakGearJson:JSON.stringify(plan.gear),hunger:plan.hunger}});
 if(saved.count!==1)return {ok:false,reason:"conflict"};
 publishDrakGear(characterId,plan.gear);
 return plan;
}
