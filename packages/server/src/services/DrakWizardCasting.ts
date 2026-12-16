import {readDrakGearJson,readWizardProfile,type GearStateV1,type WizardProfileV1,type SpellCast} from "@game/shared";
import {prisma} from "../db.js";

type SavedCaster={job:string;drakHealthVersion:number;drakProfileJson:string|null;drakGearJson:string|null};
type SpellPlan={ok:false;reason:string}|{ok:true;profile:WizardProfileV1;fire:()=>boolean};
type CastStorage={
 load:(id:string)=>Promise<SavedCaster|null>;
 compareAndSet:(id:string,before:SavedCaster,next:string)=>Promise<boolean>;
};
const storage:CastStorage={
 load:id=>prisma.character.findUnique({where:{id},select:{job:true,drakHealthVersion:true,drakProfileJson:true,drakGearJson:true}}),
 compareAndSet:async(id,before,next)=>(await prisma.character.updateMany({
  where:{id,job:"wizard",drakHealthVersion:1,drakProfileJson:before.drakProfileJson,drakGearJson:before.drakGearJson},
  data:{drakProfileJson:next}
 })).count===1,
};
/** Server-internal transaction. Caller authenticates the character, acquires
 * WorldRoom's existing per-character queue, prevents overlapping actions,
 * and supplies authoritative room context. No client endpoint here.
 * applyProfile must update the actor's live profile even on disconnect so a
 * queued logout cannot overwrite a committed expenditure. */
export async function commitWizardCast(characterId:string,command:unknown,callbacks:{
 current:()=>boolean;
 plan:(profile:WizardProfileV1,gear:GearStateV1,cast:SpellCast)=>SpellPlan;
 applyProfile:(profile:WizardProfileV1)=>void;
},db:CastStorage=storage){
 const fail=(reason:string)=>({ok:false as const,reason});
 if(!command||typeof command!=="object"||Array.isArray(command))return fail("invalid_command");
 const c=command as Record<string,unknown>;
 if(typeof c.spellId!=="string"||c.spellId.length>64||!Number.isSafeInteger(c.expectedRevision)||!Number.isInteger(c.slot))return fail("invalid_command");
 if(!callbacks.current())return fail("unavailable");
 const row=await db.load(characterId);
 if(!row||row.job!=="wizard"||row.drakHealthVersion!==1||!callbacks.current())return fail("unavailable");
 const gear=readDrakGearJson(row.drakGearJson),profile=gear&&readWizardProfile(row.drakProfileJson,gear);
 if(!gear||!profile)return fail("invalid_profile");
 const plan=callbacks.plan(profile,gear,{spellId:c.spellId,slot:c.slot,expectedRevision:c.expectedRevision});
 if(!plan.ok)return plan;
 if(!callbacks.current())return fail("unavailable");
 if(!await db.compareAndSet(characterId,row,JSON.stringify(plan.profile)))return fail("profile_conflict");
 callbacks.applyProfile(plan.profile);
 return {ok:true as const,profile:plan.profile,applied:plan.fire()};
}
