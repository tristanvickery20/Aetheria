import {drakItem,type DrakItemId} from "./drakEquipment.js";
import {drakFoodNutrition} from "./drakFood.js";
import {DRAK_BUILD_KITS,type BuildKind} from "./drakBuilding.js";
/** Design foundation only. No live control is enabled by this module.
 * The host supplies genuine hostile engagement, never target selection,
 * lastAttack (also used for harvesting), or client-provided mode changes. */
export type DrakBarMode="exploration"|"combat";
export const DRAK_COMBAT_QUIET_MS=6000;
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
 return lastHostileAt!==null&&Number.isFinite(lastHostileAt)&&lastHostileAt<=now&&now-lastHostileAt<DRAK_COMBAT_QUIET_MS?"combat":"exploration";
}
/** Item IDs only. Assignment is presentation, never a grant or a usable
 * inventory index; the authoritative bag/equipment is rechecked on activation. */
export function readDrakExplorationSlots(value:unknown):(DrakItemId|null)[]|null{
 if(!Array.isArray(value)||value.length!==DRAK_EXPLORATION_SLOTS)return null;
 const result:(DrakItemId|null)[]=[];
 for(const entry of value){if(entry===null)result.push(null);else{const action=drakQuickAction(entry);if(!action)return null;result.push(action.itemId);}}
 return result;
}
