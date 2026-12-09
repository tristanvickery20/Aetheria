import {readDrakGear,type DrakClassId,type GearStateV1,type DrakItemId} from "./drakEquipment.js";

/** Curated 2014-inspired starter packages, not the complete tabletop choice tree.
 * Only Fighter is enabled for creation until the other class engines exist.
 * Equipment is granted from these definitions, never from a client item list.
 */
type StarterPackage={id:string;name:string;slots:GearStateV1["slots"];bag:GearStateV1["bag"];grip:GearStateV1["grip"]};
export const DEFAULT_FIGHTER_STARTER="fighter_sword_shield";
export const DRAK_STARTER_PACKAGES:Readonly<Record<DrakClassId,readonly StarterPackage[]>>={
 fighter:[
  {id:DEFAULT_FIGHTER_STARTER,name:"Sword and shield",slots:{main_hand:"longsword",off_hand:"shield",chest:"chain_mail"},bag:{handaxe:2,explorer_pack:1},grip:"one"},
  {id:"fighter_greatsword",name:"Greatsword",slots:{main_hand:"greatsword",chest:"chain_mail"},bag:{handaxe:2,explorer_pack:1},grip:"two"},
  {id:"fighter_archer",name:"Archer",slots:{main_hand:"longbow",chest:"leather"},bag:{arrows:20,shortsword:2,explorer_pack:1},grip:"two"},
 ],
 barbarian:[
  {id:"barbarian_greataxe",name:"Greataxe",slots:{main_hand:"greataxe"},bag:{handaxe:2,javelin:4,explorer_pack:1},grip:"two"},
  {id:"barbarian_greatsword",name:"Greatsword",slots:{main_hand:"greatsword"},bag:{handaxe:2,javelin:4,explorer_pack:1},grip:"two"},
  {id:"barbarian_dual_axes",name:"Twin handaxes",slots:{main_hand:"handaxe",off_hand:"handaxe"},bag:{battleaxe:1,javelin:4,explorer_pack:1},grip:"one"},
 ],
 rogue:[
  {id:"rogue_rapier",name:"Rapier and shortbow",slots:{main_hand:"rapier",chest:"leather"},bag:{shortbow:1,arrows:20,dagger:2,explorer_pack:1},grip:"one"},
  {id:"rogue_daggers",name:"Twin daggers and shortsword",slots:{main_hand:"dagger",off_hand:"dagger",chest:"leather"},bag:{shortsword:2,explorer_pack:1},grip:"one"},
 ],
 ranger:[
  {id:"ranger_archer",name:"Longbow",slots:{main_hand:"longbow",chest:"leather"},bag:{arrows:20,shortsword:2,explorer_pack:1},grip:"two"},
  {id:"ranger_dual_swords",name:"Twin shortswords",slots:{main_hand:"shortsword",off_hand:"shortsword",chest:"scale_mail"},bag:{longbow:1,arrows:20,explorer_pack:1},grip:"one"},
 ],
 wizard:[
  {id:"wizard_staff",name:"Quarterstaff and focus",slots:{main_hand:"quarterstaff",off_hand:"arcane_focus"},bag:{spellbook:1,explorer_pack:1},grip:"one"},
  {id:"wizard_dagger",name:"Dagger and components",slots:{main_hand:"dagger"},bag:{component_pouch:1,spellbook:1,explorer_pack:1},grip:"one"},
 ],
 cleric:[
  {id:"cleric_mace",name:"Mace and shield",slots:{main_hand:"mace",off_hand:"shield",chest:"scale_mail",neck:"holy_symbol"},bag:{light_crossbow:1,bolts:20,explorer_pack:1},grip:"one"},
  {id:"cleric_spear",name:"Spear and shield",slots:{main_hand:"spear",off_hand:"shield",chest:"leather",neck:"holy_symbol"},bag:{light_crossbow:1,bolts:20,explorer_pack:1},grip:"one"},
 ],
 warlock:[
  {id:"warlock_crossbow",name:"Light crossbow",slots:{main_hand:"light_crossbow",chest:"leather"},bag:{bolts:20,dagger:2,arcane_focus:1,explorer_pack:1},grip:"two"},
  {id:"warlock_dagger",name:"Dagger and focus",slots:{main_hand:"dagger",off_hand:"arcane_focus",chest:"leather"},bag:{dagger:1,quarterstaff:1,explorer_pack:1},grip:"one"},
 ],
};
export function getDrakStarter(classId:unknown,id:unknown):StarterPackage|null{
 if(typeof classId!=="string"||!Object.hasOwn(DRAK_STARTER_PACKAGES,classId)||typeof id!=="string")return null;
 const p=DRAK_STARTER_PACKAGES[classId as DrakClassId].find(p=>p.id===id);
 return p?{...p,slots:{...p.slots},bag:{...p.bag}}:null;
}
/** No mutation of a preexisting gear state. Call only inside initial creation. */
export function makeDrakStarterGear(classId:unknown,id:unknown):GearStateV1|null{
 const p=getDrakStarter(classId,id);
 return p?readDrakGear({version:1,revision:0,slots:p.slots,bag:p.bag,grip:p.grip}):null;
}
export function starterContents(p:StarterPackage):Array<{id:DrakItemId;qty:number}>{
 const count={...p.bag};
 for(const id of Object.values(p.slots))if(id)count[id]=(count[id]??0)+1;
 return Object.entries(count).map(([id,qty])=>({id:id as DrakItemId,qty:qty!}));
}
export function readDrakGearJson(json:unknown):GearStateV1|null{
 if(typeof json!=="string"||json.length>16384)return null;
 try{return readDrakGear(JSON.parse(json));}catch{return null;}
}
