import { readDrakGear, type GearStateV1 } from "./drakEquipment.js";
import { createKnockoutTaming, type TamingSave } from "./vendor/jgengine/knockoutTaming.js";
import { food, tamingTable } from "./vendor/jgengine/taming.js";

/** Initial passive species uses existing berry item and pet roster. Tuning is provisional. */
export const DRAK_TAME_REACH=2.5;
export const DRAK_TAME_CAP=8;
export const DRAK_TAME_FEED_MS=5000;
export const DRAK_TAME_RESERVATION_MS=60000;
// Provisional level-one wolf: ordinary melee hit damage converted to torpor by
// an explicit nonlethal action, never by the normal lethal attack path.
export const DRAK_WOLF_TORPOR=12;
export const DRAK_WOLF_TAME_FOOD="wolf_meat" as const;
const species={
 chicken:{...tamingTable({base:30,perLevel:0},[3,3],{berry:food(1,DRAK_TAME_FEED_MS/1000)}),awake:true},
 wolf:tamingTable({base:DRAK_WOLF_TORPOR,perLevel:0},[3,3],{[DRAK_WOLF_TAME_FOOD]:food(1.1,DRAK_TAME_FEED_MS/1000)}),
};
export type DrakTameAttempt = Readonly<{ownerId:string;spawnId:string;lastFeedAt:number;body:TamingSave}>;
export type DrakTameTarget = Readonly<{id:string;kind:string;alive:boolean;x:number;z:number}>;
export type DrakTameActor = Readonly<{id:string;alive:boolean;x:number;z:number}>;
export type DrakPetRecord = {id:string;kind:string;rare?:boolean;tamedAt?:number;effectiveness?:number;[key:string]:unknown};
export type DrakTamePlan =
 | {ok:true;gear:GearStateV1;petsJson:string;attempt:DrakTameAttempt|null;progress:number;pet:DrakPetRecord|null}
 | {ok:false;reason:"invalid"|"ineligible"|"range"|"busy"|"full"|"food"|"digesting"|"stale"};
/** Parse without replacing unknown legacy fields or silently discarding malformed data. */
function readPets(json:string):DrakPetRecord[]|null {
 try {
   const p:unknown=JSON.parse(json);
   if(!Array.isArray(p)||p.length>DRAK_TAME_CAP||p.some(x=>!x||typeof x!=="object"||typeof x.id!=="string"||!x.id||typeof x.kind!=="string"||!x.kind))return null;
   if(new Set(p.map(x=>x.id)).size!==p.length)return null;
   return p as DrakPetRecord[];
 } catch {return null;}
}
/** Pure staged transaction, no live state mutation. Target, actor, attempt, clock and pet
 * identity are server-supplied; client only requests a target and expected bag revision.
 * On success atomically persist bag + existing petsJson before adopting attempt or removing target.
 * Caller serializes the creature and character across the awaited commit.
 */
export function planDrakPassiveFeed(input:{
 actor:DrakTameActor;target:DrakTameTarget;gear:GearStateV1;petsJson:string;
 attempt:DrakTameAttempt|null;expectedRevision:number;now:number;newPetId:string;
}):DrakTamePlan{
 const {actor,target,now}=input;
 const gear=readDrakGear(input.gear),pets=readPets(input.petsJson);
 if(!gear||!pets||!actor.id||!target.id||!Number.isSafeInteger(now)||now<0||
    ![actor.x,actor.z,target.x,target.z].every(Number.isFinite)||
    typeof input.newPetId!=="string"||!input.newPetId||pets.some(p=>p.id===input.newPetId)||
    gear.revision>=Number.MAX_SAFE_INTEGER)return {ok:false,reason:"invalid"};
 if(input.expectedRevision!==gear.revision)return {ok:false,reason:"stale"};
 if(!actor.alive||!target.alive||target.kind!=="chicken")return {ok:false,reason:"ineligible"};
 if(Math.hypot(actor.x-target.x,actor.z-target.z)>DRAK_TAME_REACH)return {ok:false,reason:"range"};
 if(pets.length>=DRAK_TAME_CAP)return {ok:false,reason:"full"};
 const previous=input.attempt;
 if(previous&&(previous.spawnId!==target.id||now<previous.lastFeedAt))return {ok:false,reason:"invalid"};
 const active=previous&&now-previous.lastFeedAt<DRAK_TAME_RESERVATION_MS?previous:null;
 if(active&&active.ownerId!==actor.id)return {ok:false,reason:"busy"};
 if(active&&now-active.lastFeedAt<DRAK_TAME_FEED_MS)return {ok:false,reason:"digesting"};
 if((gear.bag.berry??0)<1)return {ok:false,reason:"food"};
 const run=createKnockoutTaming(species);
 if(active){
   run.restore({[target.id]:active.body});
   run.tick((now-active.lastFeedAt)/1000,()=>null);
 }else run.track(target.id,"chicken",1);
 const result=run.offer(target.id,{count:id=>id==="berry"?gear.bag.berry??0:0,take:id=>{
   if(id!=="berry"||!gear.bag.berry)return false;
   if(gear.bag.berry===1)delete gear.bag.berry;else gear.bag.berry--;
   return true;
 }});
 if(result.type!=="ate")return {ok:false,reason:result.type==="full"?"digesting":"invalid"};
 // Donor dispatches immediate-dose flag changes on a positive simulation tick.
 const won=run.tick(0.001,()=>null).find(e=>e.id===target.id&&e.event.type==="won")?.event;
 gear.revision++;
 if(won?.type==="won"){
   const pet:DrakPetRecord={id:input.newPetId,kind:"chicken",rare:false,tamedAt:now,effectiveness:won.effectiveness};
   return {ok:true,gear,petsJson:JSON.stringify([...pets,pet]),attempt:null,progress:1,pet};
 }
 const body=run.snapshot()[target.id],progress=run.state(target.id)?.progress;
 if(!body||progress===undefined)return {ok:false,reason:"invalid"};
 return {ok:true,gear,petsJson:input.petsJson,attempt:{ownerId:actor.id,spawnId:target.id,lastFeedAt:now,body},progress,pet:null};
}

/** The same donor kernel, not a parallel creature simulation. A room supplies
 * the real spawn identity and its accepted melee roll; HP remains owned by
 * ordinary combat. Pending wolf progress is room-local, just like chicken.
 */
export type DrakWolfAttempt=Readonly<{ownerId:string;spawnId:string;updatedAt:number;body:TamingSave}>;
export type DrakWolfRead=NonNullable<ReturnType<ReturnType<typeof createKnockoutTaming>["state"]>>;
type WolfRun=ReturnType<typeof createKnockoutTaming>;
type WolfFailure={ok:false;reason:"invalid"|"ineligible"|"range"|"busy"|"subdued"|"awake"|"digesting"|"food"|"full"|"stale"};
function restoreWolf(attempt:DrakWolfAttempt,now:number):WolfRun|null{
 if(!attempt.ownerId||!attempt.spawnId||attempt.body.kind!=="wolf"||attempt.body.level!==1||
    !Number.isSafeInteger(now)||!Number.isSafeInteger(attempt.updatedAt)||now<attempt.updatedAt)return null;
 const run=createKnockoutTaming(species);
 run.restore({[attempt.spawnId]:attempt.body});
 const state=run.state(attempt.spawnId);if(!state)return null;
 // The kernel checks hunger before a tick. Split at the end of digestion so
 // a long elapsed time neither skips starvation nor charges it while full.
 const seconds=(now-attempt.updatedAt)/1000;
 const belly=Math.min(seconds,state.belly);
 if(belly>0)run.tick(belly,()=>null);
 if(seconds>belly)run.tick(seconds-belly,()=>null);
 return run;
}
function wolfSnapshot(run:WolfRun,id:string,ownerId:string,now:number){
 const body=run.snapshot()[id],state=run.state(id);
 if(!body||!state)return null;
 return {attempt:{ownerId,spawnId:id,updatedAt:now,body} satisfies DrakWolfAttempt,state};
}
export function advanceDrakWolfAttempt(attempt:DrakWolfAttempt,now:number){
 const run=restoreWolf(attempt,now);
 if(!run)return null;
 const next=wolfSnapshot(run,attempt.spawnId,attempt.ownerId,now);
 return next&&(next.state.subdued||next.state.torpor>0)?next:null;
}
function wolfEligible(actor:DrakTameActor,target:DrakTameTarget,now:number):WolfFailure|null{
 if(!actor.id||!target.id||!Number.isSafeInteger(now)||now<0||
    ![actor.x,actor.z,target.x,target.z].every(Number.isFinite))return {ok:false,reason:"invalid"};
 if(!actor.alive||!target.alive||target.kind!=="wolf")return {ok:false,reason:"ineligible"};
 if(Math.hypot(actor.x-target.x,actor.z-target.z)>DRAK_TAME_REACH)return {ok:false,reason:"range"};
 return null;
}
/** Input damage is from a server-accepted D20 melee roll, never the request.
 * The room must share ordinary combat recovery, LOS and target validation.
 * A miss consumes the combat action but does not reserve or add torpor.
 * Claim begins on first positive hit and ends once torpor drains away.
 */
export function planDrakWolfStrike(input:{
 actor:DrakTameActor;target:DrakTameTarget;attempt:DrakWolfAttempt|null;now:number;hitDamage:number;
}):WolfFailure|{ok:true;attempt:DrakWolfAttempt|null;state:DrakWolfRead|null}{
 const {actor,target,attempt,now,hitDamage}=input;
 const bad=wolfEligible(actor,target,now);if(bad)return bad;
 if(!Number.isSafeInteger(hitDamage)||hitDamage<0||hitDamage>1000000||attempt&&attempt.spawnId!==target.id)return {ok:false,reason:"invalid"};
 let run=attempt?restoreWolf(attempt,now):null;
 if(attempt&&!run)return {ok:false,reason:"invalid"};
 const current=run?.state(target.id);
 if(current?.subdued)return {ok:false,reason:"subdued"};
 if(current&&current.torpor>0&&attempt?.ownerId!==actor.id)return {ok:false,reason:"busy"};
 if(!hitDamage){
   const next=current&&current.torpor>0&&attempt&&run?wolfSnapshot(run,target.id,attempt.ownerId,now):null;
   return {ok:true,attempt:next?.attempt??null,state:next?.state??null};
 }
 if(!run||!current||current.torpor<=0){run=createKnockoutTaming(species);run.track(target.id,"wolf",1);}
 run.hit(target.id,[{vital:"torpor",amount:hitDamage}]);
 const next=wolfSnapshot(run,target.id,actor.id,now);
 return next?{ok:true,...next}:{ok:false,reason:"invalid"};
}
/** Real damage to a subdued wolf reduces effectiveness. A lethal hit is still
 * handled by normal combat and must delete the attempt instead of calling this.
 */
export function hurtDrakWolfAttempt(attempt:DrakWolfAttempt,now:number,damageShare:number){
 if(!Number.isFinite(damageShare)||damageShare<0||damageShare>1)return null;
 const run=restoreWolf(attempt,now);
 if(!run)return null;
 run.hurt(attempt.spawnId,damageShare);
 const next=wolfSnapshot(run,attempt.spawnId,attempt.ownerId,now);
 return next&&(next.state.subdued||next.state.torpor>0)?next:null;
}
export type DrakWolfFeedResult=WolfFailure|{ok:true;gear:GearStateV1;petsJson:string;attempt:DrakWolfAttempt|null;progress:number;pet:DrakPetRecord|null};
/** Same existing bag and petsJson commit contract as passive feeding.
 * One manual ration is offered to the donor's unconscious digestion tick.
 * No automatic access to a player's bag and no new storage model.
 */
export function planDrakWolfFeed(input:{
 actor:DrakTameActor;target:DrakTameTarget;gear:GearStateV1;petsJson:string;
 attempt:DrakWolfAttempt|null;expectedRevision:number;now:number;newPetId:string;
}):DrakWolfFeedResult{
 const {actor,target,now,attempt}=input;
 const bad=wolfEligible(actor,target,now);if(bad)return bad;
 const gear=readDrakGear(input.gear),pets=readPets(input.petsJson);
 if(!gear||!pets||gear.revision>=Number.MAX_SAFE_INTEGER||typeof input.newPetId!=="string"||!input.newPetId||pets.some(p=>p.id===input.newPetId))return {ok:false,reason:"invalid"};
 if(input.expectedRevision!==gear.revision)return {ok:false,reason:"stale"};
 if(pets.length>=DRAK_TAME_CAP)return {ok:false,reason:"full"};
 if(!attempt)return {ok:false,reason:"awake"};
 if(attempt.spawnId!==target.id)return {ok:false,reason:"invalid"};
 const run=restoreWolf(attempt,now);if(!run)return {ok:false,reason:"invalid"};
 const state=run.state(target.id);
 if(!state?.subdued||state.wakesIn<=0.001)return {ok:false,reason:"awake"};
 if(attempt.ownerId!==actor.id)return {ok:false,reason:"busy"};
 if(state.belly>0.000001)return {ok:false,reason:"digesting"};
 const count=gear.bag[DRAK_WOLF_TAME_FOOD]??0;
 if(count<1)return {ok:false,reason:"food"};
 let taken=false;
 const events=run.tick(.001,()=>({
   count:id=>id===DRAK_WOLF_TAME_FOOD&&!taken?count:0,
   take:id=>{
     if(id!==DRAK_WOLF_TAME_FOOD||taken)return false;
     taken=true;if(count===1)delete gear.bag[DRAK_WOLF_TAME_FOOD];else gear.bag[DRAK_WOLF_TAME_FOOD]=count-1;
     return true;
   }
 }));
 if(!taken)return {ok:false,reason:"invalid"};
 gear.revision++;
 const won=events.find(e=>e.id===target.id&&e.event.type==="won")?.event;
 if(won?.type==="won"){
   const pet:DrakPetRecord={id:input.newPetId,kind:"wolf",rare:false,tamedAt:now,effectiveness:won.effectiveness};
   return {ok:true,gear,petsJson:JSON.stringify([...pets,pet]),attempt:null,progress:1,pet};
 }
 const next=wolfSnapshot(run,target.id,actor.id,now);
 if(!next||!next.state.subdued)return {ok:false,reason:"awake"};
 return {ok:true,gear,petsJson:input.petsJson,attempt:next.attempt,progress:next.state.progress,pet:null};
}
