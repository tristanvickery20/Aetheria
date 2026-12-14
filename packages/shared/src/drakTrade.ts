import {drakItem,readDrakGear,type DrakItemId,type GearStateV1} from "./drakEquipment.js";
import {DRAK_MAX_GOLD} from "./drakEconomy.js";
export type DrakTradeOffer={items:{itemId:DrakItemId;qty:number}[];gold:number;gearRevision:number};
export type DrakTradeWallet={gear:GearStateV1;gold:number};
export const DRAK_TRADE_RANGE=4;
export function readDrakTradeOffer(value:unknown):DrakTradeOffer|null{
 if(!value||typeof value!=="object")return null;
 const v=value as DrakTradeOffer;
 if(!Array.isArray(v.items)||v.items.length>20||!Number.isSafeInteger(v.gold)||v.gold<0||v.gold>DRAK_MAX_GOLD||!Number.isSafeInteger(v.gearRevision)||v.gearRevision<0)return null;
 const seen=new Set<string>(),items:DrakTradeOffer["items"]=[];
 for(const i of v.items){
  if(!i||!drakItem(i.itemId)||seen.has(i.itemId)||!Number.isSafeInteger(i.qty)||i.qty<1||i.qty>1000000)return null;
  seen.add(i.itemId);items.push({itemId:i.itemId,qty:i.qty});
 }
 return {items,gold:v.gold,gearRevision:v.gearRevision};
}
export function planDrakTrade(a:DrakTradeWallet,b:DrakTradeWallet,ao:unknown,bo:unknown):
 {ok:true;a:DrakTradeWallet;b:DrakTradeWallet}|{ok:false;reason:"invalid"|"stale"|"funds"|"not_owned"|"capacity"}{
 const x=readDrakTradeOffer(ao),y=readDrakTradeOffer(bo),ag=readDrakGear(a.gear),bg=readDrakGear(b.gear);
 if(!x||!y||!ag||!bg||![a.gold,b.gold].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=DRAK_MAX_GOLD))return {ok:false,reason:"invalid"};
 if(x.gearRevision!==ag.revision||y.gearRevision!==bg.revision)return {ok:false,reason:"stale"};
 if(!x.items.length&&!y.items.length&&!x.gold&&!y.gold)return {ok:false,reason:"invalid"};
 if(a.gold<x.gold||b.gold<y.gold)return {ok:false,reason:"funds"};
 const an=a.gold-x.gold+y.gold,bn=b.gold-y.gold+x.gold;
 if(an>DRAK_MAX_GOLD||bn>DRAK_MAX_GOLD||ag.revision>=Number.MAX_SAFE_INTEGER||bg.revision>=Number.MAX_SAFE_INTEGER)return {ok:false,reason:"capacity"};
 for(const [gear,offer] of [[ag,x],[bg,y]] as const)for(const i of offer.items){
  const n=(gear.bag[i.itemId]??0)-i.qty;
  if(n<0)return {ok:false,reason:"not_owned"};
  if(n)gear.bag[i.itemId]=n;else delete gear.bag[i.itemId];
 }
 for(const [gear,offer] of [[ag,y],[bg,x]] as const)for(const i of offer.items){
  const n=(gear.bag[i.itemId]??0)+i.qty;
  if(n>1000000)return {ok:false,reason:"capacity"};
  gear.bag[i.itemId]=n;
 }
 ag.revision++;bg.revision++;
 return {ok:true,a:{gear:ag,gold:an},b:{gear:bg,gold:bn}};
}
export type DrakTradeView={id:string;version:number;partner:string;me:DrakTradeOffer;them:DrakTradeOffer;meConfirmed:boolean;themConfirmed:boolean;committing:boolean};
