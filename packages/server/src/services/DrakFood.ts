import {planDrakFood,readDrakGearJson,type FoodResult} from "@game/shared";
import {prisma} from "../db.js";
import {drakKnowledgeSelect,getKnowledge} from "./DrakKnowledge.js";
import {publishDrakGear} from "./DrakGearUpdates.js";
/** Internal authenticated room action. The room supplies current nutrition,
 * never the client. Gear and hunger persist in one CAS before publication.
 * Caller serializes with autosaves and applies the committed delta to live state. */
export async function commitDrakFood(characterId:string,command:unknown,access:()=>number|null):Promise<FoodResult>{
 const row=await prisma.character.findUnique({where:{id:characterId},select:{...drakKnowledgeSelect,hunger:true}});
 const gear=readDrakGearJson(row?.drakGearJson);
 if(!row||!gear||!getKnowledge(row))return {ok:false,reason:"unavailable"};
 const live=access();if(live===null)return {ok:false,reason:"unavailable"};
 const plan=planDrakFood(gear,live,command);if(!plan.ok)return plan;
 const saved=await prisma.character.updateMany({where:{id:characterId,...row},data:{drakGearJson:JSON.stringify(plan.gear),hunger:plan.hunger}});
 if(saved.count!==1)return {ok:false,reason:"conflict"};
 publishDrakGear(characterId,plan.gear);
 return plan;
}
