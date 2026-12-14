import {readDrakGear,type GearStateV1} from "./drakEquipment.js";
/** Existing hunger meter is 0–100. Food does not grant HP, spell slots or
 * automatic regeneration. Raw meat remains a cooking ingredient. */
export const DRAK_FOOD=Object.freeze({berry:12,cooked_wolf_meat:40} as const);
export type DrakFoodId=keyof typeof DRAK_FOOD;
export function drakFoodValue(id:unknown):number{
 return typeof id==="string"&&Object.hasOwn(DRAK_FOOD,id)?DRAK_FOOD[id as DrakFoodId]:0;
}
export type FoodResult={ok:true;gear:GearStateV1;hunger:number;restored:number;itemId:DrakFoodId}|{ok:false;reason:"invalid"|"stale"|"not_owned"|"full"|"capacity"|"unavailable"|"conflict"};
export function planDrakFood(gear:GearStateV1,hunger:number,input:unknown):FoodResult{
 const g=readDrakGear(gear);
 if(!g||!Number.isFinite(hunger)||hunger<0||hunger>100||!input||typeof input!=="object"||Array.isArray(input))return {ok:false,reason:"invalid"};
 const cmd=input as Record<string,unknown>,value=drakFoodValue(cmd.itemId);
 if(!value)return {ok:false,reason:"invalid"};
 if(cmd.gearRevision!==g.revision)return {ok:false,reason:"stale"};
 const id=cmd.itemId as DrakFoodId,qty=g.bag[id]??0;
 if(qty<1)return {ok:false,reason:"not_owned"};
 // Don't accidentally consume food at a nearly full meter.
 if(hunger>=99)return {ok:false,reason:"full"};
 if(g.revision>=Number.MAX_SAFE_INTEGER)return {ok:false,reason:"capacity"};
 const next=Math.min(100,hunger+value);
 if(qty===1)delete g.bag[id];else g.bag[id]=qty-1;
 g.revision++;
 return {ok:true,gear:g,hunger:next,restored:next-hunger,itemId:id};
}
