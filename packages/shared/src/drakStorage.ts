import {drakItem,readDrakGear,type DrakItemId,type GearStateV1} from "./drakEquipment.js";
export const DRAK_STORAGE_TYPES=20;
export const DRAK_STORAGE_STACK=1000;
export const DRAK_STORAGE_REACH=3;
export type DrakStorage={version:1;revision:number;items:Partial<Record<DrakItemId,number>>};
export const freshDrakStorage=():DrakStorage=>({version:1,revision:0,items:{}});
export function readDrakStorage(value:unknown):DrakStorage|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const v=value as DrakStorage;
 if(v.version!==1||!Number.isSafeInteger(v.revision)||v.revision<0||!v.items||typeof v.items!=="object"||Array.isArray(v.items))return null;
 const entries=Object.entries(v.items);
 if(entries.length>DRAK_STORAGE_TYPES)return null;
 const items:DrakStorage["items"]={};
 for(const [id,n] of entries){if(!drakItem(id)||!Number.isSafeInteger(n)||n<1||n>DRAK_STORAGE_STACK)return null;items[id as DrakItemId]=n;}
 return {version:1,revision:v.revision,items};
}
export function readDrakStorageJson(value:unknown):DrakStorage|null{
 if(value===null)return freshDrakStorage();
 if(typeof value!=="string"||value.length>8192)return null;
 try{return readDrakStorage(JSON.parse(value));}catch{return null;}
}
export type StorageResult={ok:true;gear:GearStateV1;storage:DrakStorage}|{ok:false;reason:"invalid"|"stale"|"not_owned"|"capacity"|"unavailable"|"conflict"};
/** Reuses the Drak trade transfer pattern. Only the unequipped bag moves,
 * and both revisions are advanced once. Neither caller state is mutated. */
export function planDrakStorage(gear:GearStateV1,storage:DrakStorage,input:unknown):StorageResult{
 const g=readDrakGear(gear),s=readDrakStorage(storage);
 if(!g||!s||!input||typeof input!=="object"||Array.isArray(input))return {ok:false,reason:"invalid"};
 const cmd=input as Record<string,unknown>,qty=cmd.qty;
 if(!drakItem(cmd.itemId)||typeof qty!=="number"||!Number.isSafeInteger(qty)||qty<1||qty>DRAK_STORAGE_STACK||(cmd.direction!=="deposit"&&cmd.direction!=="withdraw"))return {ok:false,reason:"invalid"};
 if(cmd.gearRevision!==g.revision||cmd.storageRevision!==s.revision)return {ok:false,reason:"stale"};
 if(g.revision>=Number.MAX_SAFE_INTEGER||s.revision>=Number.MAX_SAFE_INTEGER)return {ok:false,reason:"capacity"};
 const id=cmd.itemId as DrakItemId,deposit=cmd.direction==="deposit";
 const source=deposit?g.bag:s.items,dest=deposit?s.items:g.bag;
 const left=(source[id]??0)-qty,next=(dest[id]??0)+qty;
 if(left<0)return {ok:false,reason:"not_owned"};
 if(next>(deposit?DRAK_STORAGE_STACK:1000000)||(deposit&&!dest[id]&&Object.keys(dest).length>=DRAK_STORAGE_TYPES))return {ok:false,reason:"capacity"};
 if(left)source[id]=left;else delete source[id];
 dest[id]=next;g.revision++;s.revision++;
 return {ok:true,gear:g,storage:s};
}
