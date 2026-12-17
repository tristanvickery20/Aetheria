import {readDrakExplorationSlots,DRAK_EXPLORATION_SLOTS,drakQuickAction,drakItem,type DrakItemId,type GearStateV1} from "@game/shared";
export type QuickbarItem=DrakItemId|"hp_potion";
const key=(id:string)=>"drak.quickbar.v1."+id;
export function readQuickbar(value:unknown):(QuickbarItem|null)[]|null{
 if(!Array.isArray(value)||value.length!==DRAK_EXPLORATION_SLOTS)return null;
 if(!readDrakExplorationSlots(value.map(x=>x==="hp_potion"?null:x)))return null;
 return value.slice() as (QuickbarItem|null)[];
}
export function quickbarAssignable(value:unknown):value is QuickbarItem{return value==="hp_potion"||!!drakQuickAction(value);}
export function quickbarName(item:QuickbarItem|null){return item==="hp_potion"?"Healing potion":drakItem(item)?.name??"Empty";}
export function loadQuickbar(id:string,_gear:GearStateV1):(QuickbarItem|null)[]{
 try{const raw=localStorage.getItem(key(id));if(raw){const saved=readQuickbar(JSON.parse(raw));if(saved)return saved;}}catch{}
 return Array(DRAK_EXPLORATION_SLOTS).fill(null);
}
export function saveQuickbar(id:string,slots:(QuickbarItem|null)[]){
 const valid=readQuickbar(slots);if(!valid)return false;
 try{localStorage.setItem(key(id),JSON.stringify(valid));}catch{return false;}
 window.dispatchEvent(new CustomEvent("drak-quickbar-changed",{detail:{id,slots:valid}}));return true;
}
export function assignQuickbar(slots:(QuickbarItem|null)[],to:number,item:QuickbarItem|null,from?:number){
 const next=slots.slice();if(!Number.isInteger(to)||to<0||to>=next.length||item!==null&&!quickbarAssignable(item))return next;
 if(from!==undefined){if(!Number.isInteger(from)||from<0||from>=next.length)return next;[next[from],next[to]]=[next[to],next[from]];return next;}
 const prior=item===null?-1:next.indexOf(item);
 if(prior>=0&&prior!==to)next[prior]=next[to];
 next[to]=item;return next;
}
