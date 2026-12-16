import {randomUUID} from "node:crypto";
import type {Prisma,DrakTamingSpawn} from "@prisma/client";
import {DRAK_TAME_RESERVATION_MS,planDrakPassiveFeed,planDrakWolfStrike,planDrakWolfFeed,advanceDrakWolfAttempt,hurtDrakWolfAttempt,type DrakWolfAttempt,type DrakWolfRead,type DrakWolfFeedResult,readDrakGearJson,type DrakTameActor,type DrakTameTarget,type DrakTameAttempt,type DrakTamePlan} from "@game/shared";
import {prisma} from "../db.js";
import {DrakFieldLease,DrakFieldLeaseLost,DRAK_TAMING_RETENTION_MS} from "./DrakFieldLease.js";
import {publishDrakGear} from "./DrakGearUpdates.js";

type Failure={ok:false;reason:"unavailable"|"conflict"|"consumed"};
export type DrakFeedResult=DrakTamePlan|DrakWolfFeedResult|Failure;
type LiveFeed={actor:DrakTameActor;target:DrakTameTarget};
type FeedAccess=()=>LiveFeed|null;
type FeedRequest={characterId:string;userId:string;targetId:string;expectedRevision:number};
type Location={kind:string;homeX:number;homeZ:number;x:number;z:number;hp:number};
type Attempts={attempt:DrakTameAttempt|null;wolf:DrakWolfAttempt|null};
type SpawnState=Attempts&{id:string;version:string|null;location:Location;wolfRead:DrakWolfRead|null;busy:boolean;consumed:boolean;blocked:boolean};
export type RestoredTamingSpawn={row:DrakTamingSpawn;attempt:DrakTameAttempt|null;wolf:DrakWolfAttempt|null};
type Strike=ReturnType<typeof planDrakWolfStrike>;
class Conflict extends Error {}
const conflict=(e:unknown)=>e instanceof Conflict||e instanceof DrakFieldLeaseLost||!!(e&&typeof e==="object"&&"code" in e&&["P2002","P2034"].includes(String(e.code)));

export class DrakTamingService {
 private readonly spawns=new WeakMap<object,SpawnState>();
 private pending=0;
 constructor(private readonly now:()=>number=Date.now,private readonly locate?:(token:object)=>Location|undefined,private readonly lease?:DrakFieldLease){}
 hasPending():boolean{return this.pending>0;}
 private stateFor(token:object,target:DrakTameTarget):SpawnState{
  let s=this.spawns.get(token);
  if(!s){s={id:target.id,version:null,location:this.locate?.(token)??{kind:target.kind,homeX:target.x,homeZ:target.z,x:target.x,z:target.z,hp:1},attempt:null,wolf:null,wolfRead:null,busy:false,consumed:false,blocked:false};this.spawns.set(token,s);}
  return s;
 }
 private lock(s:SpawnState){s.busy=true;this.pending++;}
 private unlock(s:SpawnState){s.busy=false;this.pending--;}
 isLocked(token:object):boolean{const s=this.spawns.get(token);return !!s&&(s.busy||s.blocked);}
 isConsumed(token:object):boolean{return this.spawns.get(token)?.consumed===true;}
 isReserved(token:object):boolean{
  const s=this.spawns.get(token);
  return !!s&&(s.busy||s.blocked||s.consumed||!!this.wolfState(token)||!!s.attempt&&this.now()-s.attempt.lastFeedAt<DRAK_TAME_RESERVATION_MS);
 }
 // Clocks continue during downtime. An already expired claim is not revived.
 async loadActive():Promise<RestoredTamingSpawn[]>{
  const rows=await prisma.$transaction(async tx=>{
   await this.lease?.fence(tx);
   return tx.drakTamingSpawn.findMany({where:{consumed:false,stateJson:{not:null}}});
  });
  const result:RestoredTamingSpawn[]=[];
  for(const row of rows){
   if(!row.id||!["chicken","wolf"].includes(row.kind)||![row.homeX,row.homeZ,row.x,row.z].every(Number.isFinite)||row.hp<=0)continue;
   try{
    const data=JSON.parse(row.stateJson!) as Attempts;
    const a=data.attempt;
    const passive=row.kind==="chicken"&&a&&a.spawnId===row.id&&typeof a.ownerId==="string"&&a.ownerId&&Number.isSafeInteger(a.lastFeedAt)&&a.lastFeedAt>=0&&a.lastFeedAt<=this.now()&&this.now()-a.lastFeedAt<DRAK_TAME_RESERVATION_MS&&Number.isInteger(a.feeds)&&a.feeds>=1&&a.feeds<=2?a:null;
    const wolf=row.kind==="wolf"&&data.wolf?.spawnId===row.id?advanceDrakWolfAttempt(data.wolf,this.now())?.attempt??null:null;
    if(passive||wolf)result.push({row,attempt:passive,wolf});
   }catch(e){console.error("[Drak taming] invalid durable attempt",row.id,e);}
  }
  return result;
 }
 restore(token:object,record:RestoredTamingSpawn){
  const {row,attempt,wolf}=record;
  this.spawns.set(token,{id:row.id,version:row.version,location:{kind:row.kind,homeX:row.homeX,homeZ:row.homeZ,x:row.x,z:row.z,hp:row.hp},attempt,wolf,wolfRead:wolf?advanceDrakWolfAttempt(wolf,wolf.updatedAt)?.state??null:null,busy:false,consumed:false,blocked:false});
 }
 /** Only a fenced field owner may remove historical records. Never remove a
  * projected life (even an expired claim may be fed again with its CAS).
  * Every valid attempt expires within 60s; 24h retention is deliberately
  * conservative. UUID life IDs are never recycled by the production spawn path. */
 async cleanup(liveIds:ReadonlySet<string>):Promise<number>{
  if(!this.lease)throw new Error("cleanup requires field lease");
  return prisma.$transaction(async tx=>{
   await this.lease!.fence(tx);
   const retired=await tx.drakTamingSpawn.findMany({where:{id:{notIn:[...liveIds]},updatedAt:{lt:new Date(this.now()-DRAK_TAMING_RETENTION_MS)}},select:{id:true,version:true},orderBy:{updatedAt:"asc"},take:500});
   if(!retired.length)return 0;
   const result=await tx.drakTamingSpawn.deleteMany({where:{OR:retired.map(r=>({id:r.id,version:r.version}))}});
   return result.count;
  });
 }
 private async write(tx:Prisma.TransactionClient,token:object,s:SpawnState,attempts:Attempts,consumed=false,hp?:number){
  await this.lease?.fence(tx);
  const location={...(this.locate?.(token)??s.location),...(hp===undefined?{}:{hp})};
  const version=randomUUID(),stateJson=attempts.attempt||attempts.wolf?JSON.stringify(attempts):null;
  const data={...location,version,stateJson,consumed};
  if(s.version===null)await tx.drakTamingSpawn.create({data:{id:s.id,...data}});
  else{
   const changed=await tx.drakTamingSpawn.updateMany({where:{id:s.id,version:s.version,consumed:false},data});
   if(changed.count!==1)throw new Conflict("spawn version");
  }
  return {version,location};
 }
 private adopt(s:SpawnState,write:{version:string;location:Location},attempts:Attempts,consumed=false){
  s.version=write.version;s.location=write.location;s.attempt=attempts.attempt;s.wolf=attempts.wolf;s.wolfRead=s.wolf?advanceDrakWolfAttempt(s.wolf,s.wolf.updatedAt)?.state??null:null;s.consumed=consumed;
 }
 /** Read-only passive progress, including the existing durable claim expiry. */
 passiveProgress(token:object):number{
  const s=this.spawns.get(token),a=s?.attempt;
  return a&&!s?.consumed&&this.now()-a.lastFeedAt<DRAK_TAME_RESERVATION_MS?a.feeds/3:0;
 }
 wolfState(token:object):DrakWolfRead|null{
  const s=this.spawns.get(token);if(!s?.wolf)return null;
  if(!s.busy&&!s.blocked&&this.now()-s.wolf.updatedAt>=250){
   const next=advanceDrakWolfAttempt(s.wolf,this.now());
   s.wolf=next?.attempt??null;s.wolfRead=next?.state??null;
  }
  return s.wolfRead;
 }
 async strike(token:object,actor:DrakTameActor,target:DrakTameTarget,damage:number):Promise<Strike>{
  const s=this.stateFor(token,target);
  if(s.id!==target.id||s.consumed)return {ok:false,reason:"invalid"};
  if(this.isLocked(token))return {ok:false,reason:"busy"};
  const next=planDrakWolfStrike({actor,target,attempt:s.wolf,now:this.now(),hitDamage:damage});
  if(!next.ok)return next;
  if(!next.attempt&&s.version===null)return next; // a miss never claims a new life
  this.lock(s);
  try{
   const attempts={attempt:null,wolf:next.attempt};
   const write=await prisma.$transaction(tx=>this.write(tx,token,s,attempts));
   this.adopt(s,write,attempts);
   return next;
  }catch(e){if(!conflict(e))console.error("[Drak taming] strike commit",e);return {ok:false,reason:"busy"};}
  finally{this.unlock(s);}
 }
 /** True means the combat caller must NOT apply damage itself. For durable
  * lives commit the post-damage HP/claim first, then publish HP and rewards.
  * A DB failure leaves the live HP unchanged; quarantine ambiguous outcomes
  * until room reload, rather than allowing a second conflicting write. */
 hasDurableState(token:object):boolean{return this.spawns.get(token)?.version!=null;}
 persistDamage(token:object,nextHp:number,maxHp:number,apply:()=>void,reject:()=>void=()=>{}):boolean{
  const s=this.spawns.get(token);
  if(!s||s.version===null)return false;
  if(this.isLocked(token)||s.consumed){reject();return true;}
  const location=this.locate?.(token)??s.location;
  if(!Number.isInteger(nextHp)||nextHp<0||nextHp>=location.hp){reject();return true;}
  const dead=nextHp===0;
  const share=Math.min(1,(location.hp-nextHp)/Math.max(1,maxHp));
  const wolf=dead?null:s.wolf?hurtDrakWolfAttempt(s.wolf,this.now(),share)?.attempt??null:null;
  const attempts={attempt:null,wolf};
  this.lock(s);
  void (async()=>{
   try{
    const write=await prisma.$transaction(tx=>this.write(tx,token,s,attempts,dead,nextHp));
    this.adopt(s,write,attempts,dead);
    // Apply synchronously while holding the local spawn lock. No other
    // command may observe a successful hit before its durable invalidation.
    if(!this.lease||this.lease.active)apply();else reject();
   }catch(e){s.blocked=true;console.error("[Drak taming] damage commit failed",s.id,e);reject();}
   finally{this.unlock(s);}
  })();
  return true;
 }
 async feed(token:object,request:FeedRequest,access:FeedAccess):Promise<DrakFeedResult>{
  const {characterId,userId,targetId,expectedRevision}=request;
  if(!characterId||!userId||!targetId||!Number.isSafeInteger(expectedRevision)||expectedRevision<0)return {ok:false,reason:"invalid"};
  const initial=access();
  if(!initial||initial.actor.id!==characterId||initial.target.id!==targetId||!initial.actor.alive||!initial.target.alive)return {ok:false,reason:"unavailable"};
  const state=this.stateFor(token,initial.target);
  if(state.id!==targetId)return {ok:false,reason:"invalid"};
  if(state.consumed)return {ok:false,reason:"consumed"};
  if(this.isLocked(token))return {ok:false,reason:"busy"};
  this.lock(state);
  try{
   const committed=await prisma.$transaction(async tx=>{
    const row=await tx.character.findFirst({where:{id:characterId,userId},select:{drakGearJson:true,petsJson:true,job:true,drakHealthVersion:true}});
    const gear=readDrakGearJson(row?.drakGearJson);
    if(!row||!gear||row.drakHealthVersion!==1||!["fighter","wizard"].includes(row.job))return {ok:false as const,reason:"unavailable" as const};
    const live=access();
    if(!live||live.actor.id!==characterId||live.target.id!==targetId)return {ok:false as const,reason:"unavailable" as const};
    const common={actor:live.actor,target:live.target,gear,petsJson:row.petsJson,expectedRevision,now:this.now(),newPetId:randomUUID()};
    const plan=live.target.kind==="wolf"?planDrakWolfFeed({...common,attempt:state.wolf}):planDrakPassiveFeed({...common,attempt:state.attempt});
    if(!plan.ok)return plan;
    const attempts:Attempts={attempt:plan.attempt&&"lastFeedAt" in plan.attempt?plan.attempt:null,wolf:plan.attempt&&"updatedAt" in plan.attempt?plan.attempt:null};
    // One transaction, two CAS leases. A failed spawn claim rolls back food
    // and roster as well; neither item debit nor ownership is independent.
    const write=await this.write(tx,token,state,attempts,!!plan.pet);
    const updated=await tx.character.updateMany({where:{id:characterId,userId,...row},data:{drakGearJson:JSON.stringify(plan.gear),petsJson:plan.petsJson}});
    if(updated.count!==1)throw new Conflict("character version");
    return {ok:true as const,plan,write,attempts};
   });
   if(!committed.ok)return committed;
   const {plan,write,attempts}=committed;
   this.adopt(state,write,attempts,!!plan.pet);
   publishDrakGear(characterId,plan.gear);
   return plan;
  }catch(e){if(conflict(e))return {ok:false,reason:"conflict"};throw e;}
  finally{this.unlock(state);}
 }
}
