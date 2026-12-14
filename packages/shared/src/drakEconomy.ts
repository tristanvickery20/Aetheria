import {addDrakReward,readDrakGear,type DrakItemId,type GearStateV1} from "./drakEquipment.js";
import {NPCS} from "./npcs.js";

/** Preview gold values, not a conversion of the original zeny balance. */
export const DRAK_MAX_GOLD=2147483647;
export const DRAK_MERCHANT_BUY={dagger:20,handaxe:50,shortsword:100,longsword:150,greatsword:500,shield:100,leather:100,chain_mail:750,torch:5,shortbow:250,longbow:500,light_crossbow:250,arrows:1,bolts:1} as const satisfies Partial<Record<DrakItemId,number>>;
export const DRAK_MERCHANT_SELL={wolf_pelt:10,wolf_meat:4,wolf_fang:6} as const satisfies Partial<Record<DrakItemId,number>>;
export type DrakMerchantCommand={kind:"buy"|"sell";itemId:string;qty:number;revision:number;npcId:string};
export type DrakMerchantFailure="invalid"|"stale"|"funds"|"not_owned"|"capacity"|"conflict"|"unavailable";
export function drakMerchantPrice(kind:unknown,itemId:unknown):number|undefined{
 const table=kind==="buy"?DRAK_MERCHANT_BUY:kind==="sell"?DRAK_MERCHANT_SELL:null;
 if(!table||typeof itemId!=="string"||!Object.hasOwn(table,itemId))return undefined;
 return (table as Record<string,number>)[itemId];
}
export function drakMerchantNearby(npcId:unknown,mapId:string,x:number,z:number){
 if(npcId!=="merchant_field"||!Number.isFinite(x)||!Number.isFinite(z))return false;
 const npc=NPCS.find(n=>n.id===npcId);
 return !!npc&&npc.kind==="shop"&&npc.mapId===mapId&&Math.hypot(x-npc.x,z-npc.z)<=4;
}
export function readDrakMerchantCommand(value:unknown):DrakMerchantCommand|null{
 if(!value||typeof value!=="object")return null;
 const c=value as DrakMerchantCommand;
 if(c.npcId!=="merchant_field"||(c.kind!=="buy"&&c.kind!=="sell")||!drakMerchantPrice(c.kind,c.itemId)||!Number.isSafeInteger(c.qty)||c.qty<1||c.qty>99||!Number.isSafeInteger(c.revision)||c.revision<0)return null;
 return {kind:c.kind,itemId:c.itemId,qty:c.qty,revision:c.revision,npcId:c.npcId};
}
export type DrakMerchantResult={ok:true;gear:GearStateV1;gold:number;change:number}|{ok:false;reason:DrakMerchantFailure};
export function planDrakMerchant(current:GearStateV1,gold:number,input:unknown):DrakMerchantResult{
 const c=readDrakMerchantCommand(input),s=readDrakGear(current);
 if(!c||!s||!Number.isSafeInteger(gold)||gold<0||gold>DRAK_MAX_GOLD)return {ok:false,reason:"invalid"};
 if(c.revision!==s.revision)return {ok:false,reason:"stale"};
 const total=drakMerchantPrice(c.kind,c.itemId)!*c.qty;
 if(c.kind==="buy"){
  if(gold<total)return {ok:false,reason:"funds"};
  const gear=addDrakReward(s,c.itemId,c.qty);
  return gear?{ok:true,gear,gold:gold-total,change:-total}:{ok:false,reason:"capacity"};
 }
 const id=c.itemId as DrakItemId,n=s.bag[id]??0;
 if(n<c.qty)return {ok:false,reason:"not_owned"};
 if(s.revision>=Number.MAX_SAFE_INTEGER||gold+total>DRAK_MAX_GOLD)return {ok:false,reason:"capacity"};
 if(n===c.qty)delete s.bag[id];else s.bag[id]=n-c.qty;
 s.revision++;
 return {ok:true,gear:s,gold:gold+total,change:total};
}
