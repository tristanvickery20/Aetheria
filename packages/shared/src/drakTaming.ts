import {readDrakGear, type GearStateV1} from "./drakEquipment.js";

// Native Drak P9 rules, limited to the two approved species. Pending attempts
// are room-local; only the existing bag and pet roster are saved. This module
// does not import Wildwire game-local code or run an additional simulation.
export const DRAK_TAME_REACH=2.5;
export const DRAK_TAME_CAP=8;
export const DRAK_TAME_FEED_MS=5000;
export const DRAK_TAME_RESERVATION_MS=60000;
export const DRAK_WOLF_TORPOR=12;
export const DRAK_WOLF_TAME_FOOD="wolf_meat" as const;
const WOLF_DRAIN=0.3, WOLF_WAKE_TORPOR=0.024, WOLF_AFFINITY=3;
const FEED_PENALTY=0.03, HUNGER_LOSS_PER_SECOND=0.001;
export type DrakTameActor=Readonly<{id:string;alive:boolean;x:number;z:number}>;
export type DrakTameTarget=Readonly<{id:string;kind:string;alive:boolean;x:number;z:number}>;
export type DrakPetRecord={id:string;kind:string;rare?:boolean;tamedAt?:number;effectiveness?:number;[key:string]:unknown};
export type DrakTameAttempt=Readonly<{ownerId:string;spawnId:string;lastFeedAt:number;feeds:number}>;
export type DrakWolfAttempt=Readonly<{ownerId:string;spawnId:string;updatedAt:number;torpor:number;subdued:boolean;affinity:number;penalty:number;digestUntil:number}>;
export type DrakWolfRead=Readonly<{torpor:number;maxTorpor:number;subdued:boolean;progress:number;effectiveness:number;belly:number;wakesIn:number}>;
type Reason="invalid"|"ineligible"|"range"|"busy"|"full"|"food"|"digesting"|"stale";
type Failure<R extends string=Reason>={ok:false;reason:R};
type FeedSuccess<A>={ok:true;gear:GearStateV1;petsJson:string;attempt:A|null;progress:number;pet:DrakPetRecord|null};
export type DrakTamePlan=Failure|FeedSuccess<DrakTameAttempt>;
export type DrakWolfFeedResult=Failure<Reason|"awake"|"subdued">|FeedSuccess<DrakWolfAttempt>;
type StrikeResult=Failure<Reason|"subdued">|{ok:true;attempt:DrakWolfAttempt|null;state:DrakWolfRead|null};
type FeedInput<A>={actor:DrakTameActor;target:DrakTameTarget;gear:GearStateV1;petsJson:string;attempt:A|null;expectedRevision:number;now:number;newPetId:string};

function readPets(json:string):DrakPetRecord[]|null{
  try{
    const pets:unknown=JSON.parse(json);
    if(!Array.isArray(pets)||pets.length>DRAK_TAME_CAP||pets.some(p=>!p||typeof p!=="object"||typeof p.id!=="string"||!p.id||typeof p.kind!=="string"||!p.kind))return null;
    return new Set(pets.map(p=>p.id)).size===pets.length?pets as DrakPetRecord[]:null;
  }catch{return null;}
}
function eligibility(actor:DrakTameActor,target:DrakTameTarget,now:number,kind:string):Failure|null{
  if(!actor.id||!target.id||!Number.isSafeInteger(now)||now<0||![actor.x,actor.z,target.x,target.z].every(Number.isFinite))return {ok:false,reason:"invalid"};
  if(!actor.alive||!target.alive||target.kind!==kind)return {ok:false,reason:"ineligible"};
  if(Math.hypot(actor.x-target.x,actor.z-target.z)>DRAK_TAME_REACH)return {ok:false,reason:"range"};
  return null;
}
function bagAndRoster<A>(input:FeedInput<A>):Failure|{ok:true;gear:GearStateV1;pets:DrakPetRecord[]}{
  const gear=readDrakGear(input.gear),pets=readPets(input.petsJson);
  if(!gear||!pets||gear.revision>=Number.MAX_SAFE_INTEGER||typeof input.newPetId!=="string"||!input.newPetId||pets.some(p=>p.id===input.newPetId))return {ok:false,reason:"invalid"};
  if(gear.revision!==input.expectedRevision)return {ok:false,reason:"stale"};
  if(pets.length>=DRAK_TAME_CAP)return {ok:false,reason:"full"};
  return {ok:true,gear,pets};
}
function debit(gear:GearStateV1,id:"berry"|typeof DRAK_WOLF_TAME_FOOD):boolean{
  const n=gear.bag[id]??0;
  if(n<1)return false;
  if(n===1)delete gear.bag[id];else gear.bag[id]=n-1;
  gear.revision++;
  return true;
}
function finish<A>(input:FeedInput<A>,gear:GearStateV1,pets:DrakPetRecord[],penalty:number):FeedSuccess<A>{
  const pet:DrakPetRecord={id:input.newPetId,kind:input.target.kind,rare:false,tamedAt:input.now,effectiveness:1/(1+penalty)};
  return {ok:true,gear,petsJson:JSON.stringify([...pets,pet]),attempt:null,progress:1,pet};
}
export function planDrakPassiveFeed(input:FeedInput<DrakTameAttempt>):DrakTamePlan{
  const {actor,target,now,attempt}=input;
  const bad=eligibility(actor,target,now,"chicken");if(bad)return bad;
  const data=bagAndRoster(input);if(!data.ok)return data;
  if(attempt&&(attempt.spawnId!==target.id||!attempt.ownerId||!Number.isSafeInteger(attempt.lastFeedAt)||attempt.lastFeedAt<0||now<attempt.lastFeedAt||!Number.isInteger(attempt.feeds)||attempt.feeds<1||attempt.feeds>2))return {ok:false,reason:"invalid"};
  const active=attempt&&now-attempt.lastFeedAt<DRAK_TAME_RESERVATION_MS?attempt:null;
  if(active&&active.ownerId!==actor.id)return {ok:false,reason:"busy"};
  if(active&&now-active.lastFeedAt<DRAK_TAME_FEED_MS)return {ok:false,reason:"digesting"};
  if(!debit(data.gear,"berry"))return {ok:false,reason:"food"};
  const feeds=(active?.feeds??0)+1;
  if(feeds===3)return finish(input,data.gear,data.pets,feeds*FEED_PENALTY);
  return {ok:true,gear:data.gear,petsJson:input.petsJson,attempt:{ownerId:actor.id,spawnId:target.id,lastFeedAt:now,feeds},progress:feeds/3,pet:null};
}

function validWolf(a:DrakWolfAttempt,now:number):boolean{
  return !!a.ownerId&&!!a.spawnId&&Number.isSafeInteger(now)&&Number.isSafeInteger(a.updatedAt)&&a.updatedAt>=0&&now>=a.updatedAt&&
    Number.isFinite(a.torpor)&&a.torpor>0&&a.torpor<=DRAK_WOLF_TORPOR&&typeof a.subdued==="boolean"&&
    Number.isFinite(a.affinity)&&a.affinity>=0&&a.affinity<WOLF_AFFINITY&&Number.isFinite(a.penalty)&&a.penalty>=0&&
    Number.isSafeInteger(a.digestUntil)&&a.digestUntil>=0;
}
function present(a:DrakWolfAttempt):DrakWolfRead{
  return {torpor:a.torpor,maxTorpor:DRAK_WOLF_TORPOR,subdued:a.subdued,progress:a.affinity/WOLF_AFFINITY,
    effectiveness:1/(1+a.penalty),belly:Math.max(0,(a.digestUntil-a.updatedAt)/1000),
    wakesIn:Math.max(0,(a.torpor-WOLF_WAKE_TORPOR)/WOLF_DRAIN)};
}
export function advanceDrakWolfAttempt(a:DrakWolfAttempt,now:number):{attempt:DrakWolfAttempt;state:DrakWolfRead}|null{
  if(!validWolf(a,now))return null;
  const remaining=Math.max(0,a.torpor-WOLF_DRAIN*(now-a.updatedAt)/1000);
  // Losing consciousness and then waking clears the entire claim. Never
  // carry old food or affinity into a new knockout.
  if(remaining<=0||(a.subdued&&remaining<=WOLF_WAKE_TORPOR))return null;
  const hungrySeconds=a.subdued?Math.max(0,now-Math.max(a.updatedAt,a.digestUntil))/1000:0;
  const next:DrakWolfAttempt={...a,updatedAt:now,torpor:remaining,affinity:Math.max(0,a.affinity-hungrySeconds*HUNGER_LOSS_PER_SECOND)};
  return {attempt:next,state:present(next)};
}
export function planDrakWolfStrike(input:{actor:DrakTameActor;target:DrakTameTarget;attempt:DrakWolfAttempt|null;now:number;hitDamage:number}):StrikeResult{
  const {actor,target,attempt,now,hitDamage}=input;
  const bad=eligibility(actor,target,now,"wolf");if(bad)return bad;
  if(!Number.isSafeInteger(hitDamage)||hitDamage<0||hitDamage>1000000||attempt&&(!validWolf(attempt,now)||attempt.spawnId!==target.id))return {ok:false,reason:"invalid"};
  const current=attempt?advanceDrakWolfAttempt(attempt,now):null;
  if(current?.state.subdued)return {ok:false,reason:"subdued"};
  if(current&&current.attempt.ownerId!==actor.id)return {ok:false,reason:"busy"};
  if(hitDamage===0)return {ok:true,attempt:current?.attempt??null,state:current?.state??null};
  const torpor=Math.min(DRAK_WOLF_TORPOR,(current?.attempt.torpor??0)+hitDamage);
  const next:DrakWolfAttempt={ownerId:actor.id,spawnId:target.id,updatedAt:now,torpor,subdued:torpor===DRAK_WOLF_TORPOR,affinity:0,penalty:0,digestUntil:0};
  return {ok:true,attempt:next,state:present(next)};
}
export function hurtDrakWolfAttempt(attempt:DrakWolfAttempt,now:number,damageShare:number):{attempt:DrakWolfAttempt;state:DrakWolfRead}|null{
  if(!Number.isFinite(damageShare)||damageShare<0||damageShare>1)return null;
  const current=advanceDrakWolfAttempt(attempt,now);if(!current)return null;
  const next:DrakWolfAttempt={...current.attempt,penalty:current.attempt.penalty+(current.state.subdued?2*damageShare:0)};
  return {attempt:next,state:present(next)};
}
export function planDrakWolfFeed(input:FeedInput<DrakWolfAttempt>):DrakWolfFeedResult{
  const {actor,target,now,attempt}=input;
  const bad=eligibility(actor,target,now,"wolf");if(bad)return bad;
  const data=bagAndRoster(input);if(!data.ok)return data;
  if(!attempt)return {ok:false,reason:"awake"};
  if(attempt.spawnId!==target.id||!validWolf(attempt,now))return {ok:false,reason:"invalid"};
  const current=advanceDrakWolfAttempt(attempt,now);
  if(!current?.state.subdued)return {ok:false,reason:"awake"};
  if(current.attempt.ownerId!==actor.id)return {ok:false,reason:"busy"};
  if(current.attempt.digestUntil>now)return {ok:false,reason:"digesting"};
  if(!debit(data.gear,DRAK_WOLF_TAME_FOOD))return {ok:false,reason:"food"};
  const affinity=current.attempt.affinity+1.1,penalty=current.attempt.penalty+FEED_PENALTY;
  if(affinity>=WOLF_AFFINITY)return finish(input,data.gear,data.pets,penalty);
  const next:DrakWolfAttempt={...current.attempt,affinity,penalty,digestUntil:now+DRAK_TAME_FEED_MS};
  return {ok:true,gear:data.gear,petsJson:input.petsJson,attempt:next,progress:affinity/WOLF_AFFINITY,pet:null};
}

/** Idle chicken roaming formerly teleported 2–6m each interval. Advance the
 * same chosen stride gradually; capped dt prevents catch-up leaps on stalls.
 * Flee, locks, reservations and feed reach remain separate unchanged rules. */
export function stepDrakChickenWander(pos:{x:number;z:number},target:{x:number;z:number},dt:number,speed:number){
 const dx=target.x-pos.x,dz=target.z-pos.z,d=Math.hypot(dx,dz);
 const stride=Math.min(d,Math.max(0,Math.min(1.2,speed))*Math.max(0,Math.min(.1,dt)));
 if(!Number.isFinite(d)||!Number.isFinite(stride)||d===0)return {...pos,done:true};
 return {x:pos.x+dx/d*stride,z:pos.z+dz/d*stride,done:d-stride<.001};
}
