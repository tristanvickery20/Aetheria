import { readDrakGear, type GearStateV1 } from "./drakEquipment.js";
import { createKnockoutTaming, type TamingSave } from "./vendor/jgengine/knockoutTaming.js";
import { food, tamingTable } from "./vendor/jgengine/taming.js";

/** Initial passive species uses existing berry item and pet roster. Tuning is provisional. */
export const DRAK_TAME_REACH=2.5;
export const DRAK_TAME_CAP=8;
export const DRAK_TAME_FEED_MS=5000;
export const DRAK_TAME_RESERVATION_MS=60000;
const species={chicken:{...tamingTable({base:30,perLevel:0},[3,3],{berry:food(1,DRAK_TAME_FEED_MS/1000)}),awake:true}};
export type DrakTameAttempt = Readonly<{ownerId:string;spawnId:string;lastFeedAt:number;body:TamingSave}>;
export type DrakTameTarget = Readonly<{id:string;kind:string;alive:boolean;x:number;z:number}>;
export type DrakTameActor = Readonly<{id:string;alive:boolean;x:number;z:number}>;
type PetRecord = {id:string;kind:string;rare?:boolean;tamedAt?:number;effectiveness?:number;[key:string]:unknown};
export type DrakTamePlan =
 | {ok:true;gear:GearStateV1;petsJson:string;attempt:DrakTameAttempt|null;progress:number;pet:PetRecord|null}
 | {ok:false;reason:"invalid"|"ineligible"|"range"|"busy"|"full"|"food"|"digesting"|"stale"};
/** Parse without replacing unknown legacy fields or silently discarding malformed data. */
function readPets(json:string):PetRecord[]|null {
 try {
   const p:unknown=JSON.parse(json);
   if(!Array.isArray(p)||p.length>DRAK_TAME_CAP||p.some(x=>!x||typeof x!=="object"||typeof x.id!=="string"||!x.id||typeof x.kind!=="string"||!x.kind))return null;
   if(new Set(p.map(x=>x.id)).size!==p.length)return null;
   return p as PetRecord[];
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
   const pet:PetRecord={id:input.newPetId,kind:"chicken",rare:false,tamedAt:now,effectiveness:won.effectiveness};
   return {ok:true,gear,petsJson:JSON.stringify([...pets,pet]),attempt:null,progress:1,pet};
 }
 const body=run.snapshot()[target.id],progress=run.state(target.id)?.progress;
 if(!body||progress===undefined)return {ok:false,reason:"invalid"};
 return {ok:true,gear,petsJson:input.petsJson,attempt:{ownerId:actor.id,spawnId:target.id,lastFeedAt:now,body},progress,pet:null};
}
