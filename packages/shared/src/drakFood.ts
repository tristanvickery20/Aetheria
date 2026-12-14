import {readDrakGear,type GearStateV1,type DrakItemId} from "./drakEquipment.js";
/** Existing survival meter is 0–100. Food is nutrition, not spell-like healing.
 * No raw meat consumption, health recovery, stacking buffs or new status bars. */
export const DRAK_FOOD=Object.freeze({berry:8,cooked_wolf_meat:35} as const);
export function drakFoodNutrition(id:unknown):number{
 return typeof id==="string"&&Object.hasOwn(DRAK_FOOD,id)?DRAK_FOOD[id as keyof typeof DRAK_FOOD]:0;
}
export type FoodResult={ok:true;gear:GearStateV1;hunger:number;restored:number}|{ok:false;reason:"invalid"|"stale"|"full"|"not_owned"|"capacity"|"unavailable"|"conflict"};
export function planDrakFood(gear:GearStateV1,hunger:number,input:unknown):FoodResult{
 const g=readDrakGear(gear);
 if(!g||!Number.isFinite(hunger)||hunger<0||hunger>100||!input||typeof input!=="object"||Array.isArray(input))return {ok:false,reason:"invalid"};
 const cmd=input as Record<string,unknown>,nutrition=drakFoodNutrition(cmd.itemId);
 if(!nutrition)return {ok:false,reason:"invalid"};
 if(cmd.gearRevision!==g.revision)return {ok:false,reason:"stale"};
 if(hunger>=100)return {ok:false,reason:"full"};
 if(g.revision>=Number.MAX_SAFE_INTEGER)return {ok:false,reason:"capacity"};
 const id=cmd.itemId as DrakItemId,qty=g.bag[id]??0;
 if(qty<1)return {ok:false,reason:"not_owned"};
 if(qty===1)delete g.bag[id];else g.bag[id]=qty-1;
 g.revision++;
 const next=Math.min(100,hunger+nutrition);
 return {ok:true,gear:g,hunger:next,restored:next-hunger};
}
