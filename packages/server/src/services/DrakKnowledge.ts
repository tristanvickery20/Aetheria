import {learnDrakEngram,readDrakKnowledgeJson,knowledgeEntitlement,knowledgeSpent,drakLevelForXp,readDrakProfile,readWizardProfile,readDrakGearJson,type LearnEngramResult} from "@game/shared";
import {prisma} from "../db.js";
const select={job:true,drakHealthVersion:true,exp:true,drakProfileJson:true,drakGearJson:true,drakKnowledgeJson:true} as const;
type Saved={job:string;drakHealthVersion:number;exp:number;drakProfileJson:string|null;drakGearJson:string|null;drakKnowledgeJson:string|null};
function getKnowledge(c:Saved|null){
 if(!c||c.drakHealthVersion!==1)return null;
 const gear=readDrakGearJson(c.drakGearJson);
 if(!gear)return null;
 const profile=c.job==="fighter"?readDrakProfile(c.drakProfileJson):c.job==="wizard"?readWizardProfile(c.drakProfileJson,gear):null;
 if(!profile)return null;
 const level=Math.max(profile.level,drakLevelForXp(c.exp));
 const state=readDrakKnowledgeJson(c.drakKnowledgeJson,level);
 return state?{state,level,points:knowledgeEntitlement(level)-knowledgeSpent(state)}:null;
}
export async function loadDrakKnowledge(characterId:string){
 return getKnowledge(await prisma.character.findUnique({where:{id:characterId},select}));
}
/** Internal only. The owning room/API must authorize character ownership;
 * no direct client access or client-provided level. CAS protects from
 * simultaneous unlocks and advancing profile/XP while planning. */
export async function commitDrakEngram(characterId:string,command:unknown):Promise<LearnEngramResult>{
 const row=await prisma.character.findUnique({where:{id:characterId},select}),current=getKnowledge(row);
 if(!row||!current)return {ok:false,reason:"unavailable"};
 const plan=learnDrakEngram(current.state,current.level,command);
 if(!plan.ok)return plan;
 const updated=await prisma.character.updateMany({where:{id:characterId,...row},data:{drakKnowledgeJson:JSON.stringify(plan.state)}});
 return updated.count===1?plan:{ok:false,reason:"conflict"};
}
