import {randomUUID} from "node:crypto";
import {DRAK_TAME_RESERVATION_MS,planDrakPassiveFeed,readDrakGearJson,type DrakTameActor,type DrakTameTarget,type DrakTameAttempt,type DrakTamePlan} from "@game/shared";
import {prisma} from "../db.js";
import {publishDrakGear} from "./DrakGearUpdates.js";

type Failure = {ok:false;reason:"unavailable"|"conflict"|"consumed"};
export type DrakFeedResult = DrakTamePlan|Failure;
type LiveFeed = {actor:DrakTameActor;target:DrakTameTarget};
type FeedAccess = ()=>LiveFeed|null;
type FeedRequest = {characterId:string;userId:string;targetId:string;expectedRevision:number};
type SpawnState = {id:string;attempt:DrakTameAttempt|null;busy:boolean;consumed:boolean};

/** One instance per room. Spawn tokens must be the actual server-owned monster
 * objects (stable per life, never reused after respawn), NOT client data.
 * The room must serialize character writes and prevent damage/removal/legacy
 * feed or roster changes racing a locked spawn; see integration notes.
 * This service is deliberately not exposed as an RPC by itself.
 */
export class DrakTamingService {
 private readonly spawns=new WeakMap<object,SpawnState>();
 private pending=0;
 hasPending():boolean{return this.pending>0;}
 isReserved(token:object):boolean{const s=this.spawns.get(token);return !!s&&(s.busy||s.consumed||!!s.attempt&&this.now()-s.attempt.lastFeedAt<DRAK_TAME_RESERVATION_MS);}
 forget(token:object):void{if(!this.isLocked(token))this.spawns.delete(token);}
 constructor(private readonly now:()=>number=Date.now){}
 isLocked(token:object):boolean{return this.spawns.get(token)?.busy===true;}
 isConsumed(token:object):boolean{return this.spawns.get(token)?.consumed===true;}
 async feed(token:object,request:FeedRequest,access:FeedAccess):Promise<DrakFeedResult>{
  const {characterId,userId,targetId,expectedRevision}=request;
  if(!characterId||!userId||!targetId||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)return {ok:false,reason:"invalid"};
  const initial=access();
  if(!initial||initial.actor.id!==characterId||initial.target.id!==targetId||!initial.actor.alive||!initial.target.alive)return {ok:false,reason:"unavailable"};
  let state=this.spawns.get(token);
  if(!state){state={id:targetId,attempt:null,busy:false,consumed:false};this.spawns.set(token,state);}
  if(state.id!==targetId)return {ok:false,reason:"invalid"};
  if(state.consumed)return {ok:false,reason:"consumed"};
  if(state.busy)return {ok:false,reason:"busy"};
  state.busy=true;this.pending++;
  try{
   const row=await prisma.character.findFirst({where:{id:characterId,userId},select:{drakGearJson:true,petsJson:true,job:true,drakHealthVersion:true}});
   const gear=readDrakGearJson(row?.drakGearJson);
   if(!row||!gear||row.drakHealthVersion!==1||!["fighter","wizard"].includes(row.job))return {ok:false,reason:"unavailable"};
   const live=access();
   if(!live||live.actor.id!==characterId||live.target.id!==targetId)return {ok:false,reason:"unavailable"};
   const plan=planDrakPassiveFeed({actor:live.actor,target:live.target,gear,petsJson:row.petsJson,attempt:state.attempt,expectedRevision,now:this.now(),newPetId:randomUUID()});
   if(!plan.ok)return plan;
   // One atomic compare-and-swap on the existing character row: no separate
   // pet insert, debit, legacy save or grant can win independently.
   const updated=await prisma.character.updateMany({where:{id:characterId,userId,...row},data:{drakGearJson:JSON.stringify(plan.gear),petsJson:plan.petsJson}});
   if(updated.count!==1)return {ok:false,reason:"conflict"};
   state.attempt=plan.attempt;
   if(plan.pet)state.consumed=true;
   publishDrakGear(characterId,plan.gear);
   return plan;
  }catch(e){
   if(e&&typeof e==="object"&&"code" in e&&e.code==="P2034")return {ok:false,reason:"conflict"};
   throw e;
  }finally{state.busy=false;this.pending--;}
 }
}
