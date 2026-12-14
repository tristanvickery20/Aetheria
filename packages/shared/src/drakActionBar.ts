import {drakItem,readDrakGear,changeDrakGear,type GearStateV1,type DrakItemId} from "./drakEquipment.js";
import {drakFoodNutrition} from "./drakFood.js";
import {DRAK_BUILD_KITS,type BuildKind} from "./drakBuilding.js";
/** Design foundation only. No live control is enabled by this module.
 * The host supplies genuine hostile engagement, never target selection,
 * lastAttack (also used for harvesting), or client-provided mode changes. */
export type DrakBarMode="exploration"|"combat";
export const DRAK_COMBAT_QUIET_MS=0;
export const DRAK_EXPLORATION_SLOTS=12;
export type DrakQuickAction={kind:"equip";itemId:DrakItemId}|{kind:"eat";itemId:DrakItemId}|{kind:"place";itemId:DrakItemId;piece:BuildKind};
export function drakQuickAction(id:unknown):DrakQuickAction|null{
 const item=drakItem(id);if(!item)return null;
 const itemId=id as DrakItemId;
 const kind=(Object.keys(DRAK_BUILD_KITS) as BuildKind[]).find(k=>DRAK_BUILD_KITS[k]===itemId);
 if(kind)return {kind:"place",itemId,piece:kind};
 if(drakFoodNutrition(id)>0)return {kind:"eat",itemId};
 if(item.kind==="weapon"||item.kind==="held"||item.kind==="shield")return {kind:"equip",itemId};
 return null;
}
export function drakBarMode(now:number,lastHostileAt:number|null,pursued:boolean,dead:boolean):DrakBarMode{
 if(dead||!Number.isFinite(now))return "exploration";
 if(pursued)return "combat";
 return "exploration"; // no post-combat grace period
}
/** Item IDs only. Assignment is presentation, never a grant or a usable
 * inventory index; the authoritative bag/equipment is rechecked on activation. */
export function readDrakExplorationSlots(value:unknown):(DrakItemId|null)[]|null{
 if(!Array.isArray(value)||value.length!==DRAK_EXPLORATION_SLOTS)return null;
 const result:(DrakItemId|null)[]=[];
 for(const entry of value){if(entry===null)result.push(null);else{const action=drakQuickAction(entry);if(!action)return null;result.push(action.itemId);}}
 return result;
}

export function drakPendingPreferredWeapon(gear:GearStateV1):DrakItemId|undefined{
 const id=gear.preferredWeapon;
 return id&&gear.slots.main_hand!==id&&(gear.bag[id]??0)>0&&drakItem(id)?.kind==="weapon"?id:undefined;
}
export function planDrakDrawWeapon(current:GearStateV1):GearStateV1|null{
 const g=readDrakGear(current);if(!g||g.revision>=Number.MAX_SAFE_INTEGER)return null;
 const id=drakPendingPreferredWeapon(g);if(!id)return null;
 const item=drakItem(id);if(item?.kind!=="weapon")return null;
 let next=g;
 if(item.properties.includes("two_handed")&&g.slots.off_hand){
  const off=changeDrakGear(g,g.revision,{kind:"unequip",slot:"off_hand"});
  if(!off.ok)return null;next=off.state;next.revision=g.revision;
 }
 const draw=changeDrakGear(next,next.revision,{kind:"equip",slot:"main_hand",itemId:id});
 return draw.ok?draw.state:null;
}
export function drakDisplayedMode(automatic:DrakBarMode,override:DrakBarMode|null){return override??automatic;}
