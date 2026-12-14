import {readDrakExplorationSlots,DRAK_EXPLORATION_SLOTS,drakQuickAction,type DrakItemId,type GearStateV1} from "@game/shared";
const key=(id:string)=>"drak.quickbar.v1."+id;
export function loadQuickbar(id:string,gear:GearStateV1):(DrakItemId|null)[]{
 try{const raw=localStorage.getItem(key(id));if(raw){const saved=readDrakExplorationSlots(JSON.parse(raw));if(saved)return saved;}}catch{}
 const owned=Array.from(new Set([gear.slots.main_hand,gear.slots.off_hand,...Object.keys(gear.bag)])).filter((v):v is DrakItemId=>!!drakQuickAction(v));
 return Array.from({length:DRAK_EXPLORATION_SLOTS},(_,i)=>owned[i]??null);
}
export function saveQuickbar(id:string,slots:(DrakItemId|null)[]){
 if(!readDrakExplorationSlots(slots))return;
 try{localStorage.setItem(key(id),JSON.stringify(slots));}catch{}
 window.dispatchEvent(new CustomEvent("drak-quickbar-changed",{detail:{id,slots}}));
}
