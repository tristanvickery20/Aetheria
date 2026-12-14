import {abilityModifier,armorClass,testModifier,type AbilityScores,type Dice,type Armor} from "./drakRules.js";

/** New rules catalog. Legacy item IDs/stat values are not silently converted. */
export const DRAK_EQUIPMENT_SLOTS=["main_hand","off_hand","head","chest","hands","wrists","waist","legs","feet","back","neck","ring_left","ring_right"] as const;
export type DrakEquipmentSlot=typeof DRAK_EQUIPMENT_SLOTS[number];
export type DrakClassId="fighter"|"wizard"|"cleric"|"warlock"|"rogue"|"barbarian"|"ranger";
export type WeaponProperty="light"|"finesse"|"two_handed"|"versatile"|"thrown"|"heavy"|"ammunition"|"loading"|"reach";
type WeaponDef={kind:"weapon";name:string;category:"simple"|"martial";mode:"melee"|"ranged";dice:Dice;damageType:"slashing"|"piercing"|"bludgeoning";properties:readonly WeaponProperty[];versatileDice?:Dice;rangeFeet?:readonly [number,number];model:string};
type ArmorDef={kind:"armor";name:string;category:"light"|"medium"|"heavy";baseAC:number;minimumStrength?:number;stealthDisadvantage:boolean;model:string};
type OtherDef={kind:"shield"|"held"|"wearable"|"supply";name:string;slots:readonly DrakEquipmentSlot[];model?:string};
export type DrakItemDef=WeaponDef|ArmorDef|OtherDef;
const weapon=(name:string,category:WeaponDef["category"],mode:WeaponDef["mode"],count:number,sides:number,damageType:WeaponDef["damageType"],properties:readonly WeaponProperty[],model:string,extra:Pick<WeaponDef,"versatileDice"|"rangeFeet">={}):WeaponDef=>({kind:"weapon",name,category,mode,dice:{count,sides},damageType,properties,model,...extra});
const armor=(name:string,category:ArmorDef["category"],baseAC:number,stealthDisadvantage:boolean,model:string,minimumStrength?:number):ArmorDef=>({kind:"armor",name,category,baseAC,stealthDisadvantage,model,minimumStrength});
export const DRAK_ITEM_CATALOG={
  dagger:weapon("Dagger","simple","melee",1,4,"piercing",["light","finesse","thrown"],"dagger",{rangeFeet:[20,60]}),
  handaxe:weapon("Handaxe","simple","melee",1,6,"slashing",["light","thrown"],"handaxe",{rangeFeet:[20,60]}),
  javelin:weapon("Javelin","simple","melee",1,6,"piercing",["thrown"],"javelin",{rangeFeet:[30,120]}),
  mace:weapon("Mace","simple","melee",1,6,"bludgeoning",[],"mace"),
  quarterstaff:weapon("Quarterstaff","simple","melee",1,6,"bludgeoning",["versatile"],"quarterstaff",{versatileDice:{count:1,sides:8}}),
  spear:weapon("Spear","simple","melee",1,6,"piercing",["thrown","versatile"],"spear",{rangeFeet:[20,60],versatileDice:{count:1,sides:8}}),
  shortsword:weapon("Shortsword","martial","melee",1,6,"piercing",["light","finesse"],"shortsword"),
  rapier:weapon("Rapier","martial","melee",1,8,"piercing",["finesse"],"rapier"),
  longsword:weapon("Longsword","martial","melee",1,8,"slashing",["versatile"],"longsword",{versatileDice:{count:1,sides:10}}),
  battleaxe:weapon("Battleaxe","martial","melee",1,8,"slashing",["versatile"],"battleaxe",{versatileDice:{count:1,sides:10}}),
  warhammer:weapon("Warhammer","martial","melee",1,8,"bludgeoning",["versatile"],"warhammer",{versatileDice:{count:1,sides:10}}),
  greatsword:weapon("Greatsword","martial","melee",2,6,"slashing",["heavy","two_handed"],"greatsword"),
  greataxe:weapon("Greataxe","martial","melee",1,12,"slashing",["heavy","two_handed"],"greataxe"),
  shortbow:weapon("Shortbow","simple","ranged",1,6,"piercing",["ammunition","two_handed"],"shortbow",{rangeFeet:[80,320]}),
  longbow:weapon("Longbow","martial","ranged",1,8,"piercing",["ammunition","heavy","two_handed"],"longbow",{rangeFeet:[150,600]}),
  light_crossbow:weapon("Light crossbow","simple","ranged",1,8,"piercing",["ammunition","loading","two_handed"],"crossbow",{rangeFeet:[80,320]}),
  leather:armor("Leather armor","light",11,false,"leather_chest"),
  studded_leather:armor("Studded leather","light",12,false,"studded_chest"),
  hide:armor("Hide armor","medium",12,false,"hide_chest"),
  scale_mail:armor("Scale mail","medium",14,true,"scale_chest"),
  chain_mail:armor("Chain mail","heavy",16,true,"chain_chest",13),
  plate:armor("Plate armor","heavy",18,true,"plate_chest",15),
  shield:{kind:"shield",name:"Shield",slots:["off_hand"],model:"heater"},
  torch:{kind:"held",name:"Torch",slots:["main_hand","off_hand"],model:"torch"},
  arcane_focus:{kind:"held",name:"Arcane focus",slots:["main_hand","off_hand"]},
  holy_symbol:{kind:"held",name:"Holy symbol",slots:["main_hand","off_hand","neck"]},
  travel_cloak:{kind:"wearable",name:"Travel cloak",slots:["back"]},
  leather_boots:{kind:"wearable",name:"Leather boots",slots:["feet"]},
  leather_gloves:{kind:"wearable",name:"Leather gloves",slots:["hands"]},
  iron_helm:{kind:"wearable",name:"Iron helm",slots:["head"]},
  spellbook:{kind:"supply",name:"Spellbook",slots:[]},
  arrows:{kind:"supply",name:"Arrows",slots:[]},
  bolts:{kind:"supply",name:"Crossbow bolts",slots:[]},
  explorer_pack:{kind:"supply",name:"Explorer's pack",slots:[]},
  component_pouch:{kind:"supply",name:"Component pouch",slots:[]},
  wolf_pelt:{kind:"supply",name:"Wolf pelt",slots:[]},
  wolf_fang:{kind:"supply",name:"Wolf fang",slots:[]},
  wolf_meat:{kind:"supply",name:"Raw wolf meat",slots:[]},
  wood_log:{kind:"supply",name:"Wood log",slots:[]},
  stone_chunk:{kind:"supply",name:"Stone",slots:[]},
  berry:{kind:"supply",name:"Wild berries",slots:[]},
  iron_ore:{kind:"supply",name:"Iron ore",slots:[]},
  crystal:{kind:"supply",name:"Magic crystal",slots:[]},
  wood_axe:{kind:"held",name:"Wooden axe",slots:["main_hand"]},
  iron_pickaxe:{kind:"held",name:"Iron pickaxe",slots:["main_hand"]},
  timber_foundation_kit:{kind:"supply",name:"Timber foundation kit",slots:[]},
  timber_wall_kit:{kind:"supply",name:"Timber wall kit",slots:[]},
  timber_doorway_kit:{kind:"supply",name:"Timber doorway kit",slots:[]},
  timber_door_kit:{kind:"supply",name:"Timber door kit",slots:[]},
  timber_roof_kit:{kind:"supply",name:"Timber roof kit",slots:[]},
  workbench_kit:{kind:"supply",name:"Woodworking bench kit",slots:[]},
  campfire_kit:{kind:"supply",name:"Campfire kit",slots:[]},
  storage_chest_kit:{kind:"supply",name:"Storage chest kit",slots:[]},
  forge_kit:{kind:"supply",name:"Forge kit",slots:[]},
  iron_ingot:{kind:"supply",name:"Iron ingot",slots:[]},
  cooked_wolf_meat:{kind:"supply",name:"Cooked wolf meat",slots:[]},
} as const satisfies Record<string,DrakItemDef>;
export type DrakItemId=keyof typeof DRAK_ITEM_CATALOG;
export function drakItem(id:unknown):DrakItemDef|undefined{
  return typeof id==="string"&&Object.hasOwn(DRAK_ITEM_CATALOG,id)?DRAK_ITEM_CATALOG[id as DrakItemId]:undefined;
}
type Training={weapons:readonly ("simple"|"martial")[];extra:readonly DrakItemId[];armor:readonly ArmorDef["category"][];shield:boolean};
const allArmor=["light","medium","heavy"] as const;
const lightMedium=["light","medium"] as const;
export const DRAK_CLASS_TRAINING:Readonly<Record<DrakClassId,Training>>={
 fighter:{weapons:["simple","martial"],extra:[],armor:allArmor,shield:true},
 barbarian:{weapons:["simple","martial"],extra:[],armor:lightMedium,shield:true},
 ranger:{weapons:["simple","martial"],extra:[],armor:lightMedium,shield:true},
 rogue:{weapons:["simple"],extra:["shortsword","rapier","longsword"],armor:["light"],shield:false},
 cleric:{weapons:["simple"],extra:[],armor:lightMedium,shield:true},
 wizard:{weapons:[],extra:["dagger","quarterstaff","light_crossbow"],armor:[],shield:false},
 warlock:{weapons:["simple"],extra:[],armor:["light"],shield:false},
};
export function weaponTrained(classId:DrakClassId,id:DrakItemId):boolean{
 const item=drakItem(id),t=DRAK_CLASS_TRAINING[classId];
 return !!t&&item?.kind==="weapon"&&(t.weapons.includes(item.category)||t.extra.includes(id));
}
export type GearStateV1={version:1;revision:number;bag:Partial<Record<DrakItemId,number>>;slots:Partial<Record<DrakEquipmentSlot,DrakItemId>>;grip:"one"|"two";preferredWeapon?:DrakItemId};
export const emptyDrakGear=():GearStateV1=>({version:1,revision:0,bag:{},slots:{},grip:"one"});
function canOccupy(item:DrakItemDef,slot:DrakEquipmentSlot){
 return item.kind==="weapon"?slot==="main_hand"||(slot==="off_hand"&&!item.properties.includes("two_handed")):item.kind==="armor"?slot==="chest":item.slots.includes(slot);
}
/** Validate trusted persisted state before applying a pure inventory transaction. */
export function readDrakGear(value:unknown):GearStateV1|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const v=value as GearStateV1;
 if(v.version!==1||!Number.isSafeInteger(v.revision)||v.revision<0||!v.bag||typeof v.bag!=="object"||Array.isArray(v.bag)||!v.slots||typeof v.slots!=="object"||Array.isArray(v.slots)||(v.grip!=="one"&&v.grip!=="two"))return null;
 const bag:GearStateV1["bag"]={},slots:GearStateV1["slots"]={};
 for(const [id,n] of Object.entries(v.bag)){
   if(!drakItem(id)||!Number.isSafeInteger(n)||n<1||n>1000000)return null;
   bag[id as DrakItemId]=n;
 }
 for(const [slot,id] of Object.entries(v.slots)){
   const item=drakItem(id);
   if(!DRAK_EQUIPMENT_SLOTS.includes(slot as DrakEquipmentSlot)||!item||!canOccupy(item,slot as DrakEquipmentSlot))return null;
   slots[slot as DrakEquipmentSlot]=id;
 }
 const main=drakItem(slots.main_hand);
 if(v.grip==="two"&&(slots.off_hand||main?.kind!=="weapon"||!main.properties.some(p=>p==="two_handed"||p==="versatile")))return null;
 if(main?.kind==="weapon"&&main.properties.includes("two_handed")&&v.grip!=="two")return null;
 if(v.preferredWeapon!==undefined&&drakItem(v.preferredWeapon)?.kind!=="weapon")return null;
 return {version:1,revision:v.revision,bag,slots,grip:v.grip,...(v.preferredWeapon?{preferredWeapon:v.preferredWeapon}:{})};
}
export type GearCommand={kind:"prefer_weapon";itemId:DrakItemId}|{kind:"equip";slot:DrakEquipmentSlot;itemId:DrakItemId}|{kind:"unequip";slot:DrakEquipmentSlot}|{kind:"grip";grip:"one"|"two"};
export type GearResult={ok:true;state:GearStateV1}|{ok:false;reason:"invalid_state"|"stale_revision"|"invalid_command"|"not_owned"|"invalid_slot"|"hands_occupied"|"invalid_grip"|"capacity"};
/** Server must compare-and-swap revision and persist the returned state atomically.
 * No item grant is exposed by this client-command reducer. Equipped items leave the bag.
 */
export function changeDrakGear(current:GearStateV1,expectedRevision:number,command:unknown):GearResult{
 const s=readDrakGear(current);
 if(!s)return {ok:false,reason:"invalid_state"};
 if(expectedRevision!==s.revision)return {ok:false,reason:"stale_revision"};
 if(!command||typeof command!=="object")return {ok:false,reason:"invalid_command"};
 const c=command as GearCommand;
 const oldRevision=s.revision;
 if(c.kind==="prefer_weapon"){
  if(drakItem(c.itemId)?.kind!=="weapon"||(!(s.bag[c.itemId]??0)&&s.slots.main_hand!==c.itemId))return {ok:false,reason:"not_owned"};
  s.preferredWeapon=c.itemId;
 }else if(c.kind==="grip"){
  const main=drakItem(s.slots.main_hand);
  if(c.grip!=="one"&&c.grip!=="two")return {ok:false,reason:"invalid_grip"};
  if(c.grip==="two"&&s.slots.off_hand)return {ok:false,reason:"hands_occupied"};
  if(c.grip==="two"&&(main?.kind!=="weapon"||!main.properties.some(p=>p==="two_handed"||p==="versatile")))return {ok:false,reason:"invalid_grip"};
  if(c.grip==="one"&&main?.kind==="weapon"&&main.properties.includes("two_handed"))return {ok:false,reason:"invalid_grip"};
  s.grip=c.grip;
 }else if(c.kind==="equip"||c.kind==="unequip"){
  if(!DRAK_EQUIPMENT_SLOTS.includes(c.slot))return {ok:false,reason:"invalid_slot"};
  const previous=s.slots[c.slot];
  if(c.kind==="equip"){
    const item=drakItem(c.itemId);
    if(!item||!canOccupy(item,c.slot))return {ok:false,reason:"invalid_slot"};
    if(!(s.bag[c.itemId]&&s.bag[c.itemId]!>0))return {ok:false,reason:"not_owned"};
    if(c.slot==="off_hand"&&s.grip==="two")return {ok:false,reason:"hands_occupied"};
    const two=item.kind==="weapon"&&item.properties.includes("two_handed");
    if(c.slot==="main_hand"&&two&&s.slots.off_hand)return {ok:false,reason:"hands_occupied"};
    const n=s.bag[c.itemId]!-1;
    if(n)s.bag[c.itemId]=n;else delete s.bag[c.itemId];
    s.slots[c.slot]=c.itemId;
    if(c.slot==="main_hand"){
     s.grip=two?"two":"one";
     if(item.kind==="weapon")s.preferredWeapon=c.itemId;
     else if(!s.preferredWeapon&&previous&&drakItem(previous)?.kind==="weapon")s.preferredWeapon=previous;
    }
  }else{
    delete s.slots[c.slot];
    if(c.slot==="main_hand"){s.grip="one";if(!s.preferredWeapon&&previous&&drakItem(previous)?.kind==="weapon")s.preferredWeapon=previous;}
  }
  if(previous){const n=(s.bag[previous]??0)+1;if(n>1000000)return {ok:false,reason:"capacity"};s.bag[previous]=n;}
 }else return {ok:false,reason:"invalid_command"};
 if(oldRevision>=Number.MAX_SAFE_INTEGER)return {ok:false,reason:"capacity"};
 s.revision=oldRevision+1;
 return {ok:true,state:s};
}
export function deriveDrakArmor(s:GearStateV1,classId:DrakClassId,scores:AbilityScores){
 const worn=drakItem(s.slots.chest),shield=drakItem(s.slots.off_hand)?.kind==="shield",t=DRAK_CLASS_TRAINING[classId];
 const a:Armor=worn?.kind==="armor"?{kind:worn.category,base:worn.baseAC,shield}:{kind:"unarmored",base:10,shield};
 return {ac:armorClass(scores.dex,a),trained:(worn?.kind!=="armor"||t.armor.includes(worn.category))&&(!shield||t.shield),
 stealthDisadvantage:worn?.kind==="armor"&&worn.stealthDisadvantage,
 strengthRequirementMet:worn?.kind!=="armor"||scores.str>=(worn.minimumStrength??0)};
}
/** Eligibility only; the combat resolver must enforce the prior attack and bonus-action cost. */
export function canTwoWeaponAttack(s:GearStateV1){
 const a=drakItem(s.slots.main_hand),b=drakItem(s.slots.off_hand);
 return s.grip==="one"&&a?.kind==="weapon"&&b?.kind==="weapon"&&a.mode==="melee"&&b.mode==="melee"&&a.properties.includes("light")&&b.properties.includes("light");
}
export function deriveDrakWeapon(s:GearStateV1,classId:DrakClassId,scores:AbilityScores,level:number,hand:"main_hand"|"off_hand",options:{finesseAbility?:"str"|"dex";bonusAttack?:boolean;twoWeaponStyle?:boolean}={}){
 const id=s.slots[hand],item=drakItem(id);
 if(!id||item?.kind!=="weapon")return null;
 const ability=item.mode==="ranged"?"dex":item.properties.includes("finesse")?(options.finesseAbility??(scores.dex>scores.str?"dex":"str")):"str";
 const mod=abilityModifier(scores[ability]);
 const trained=weaponTrained(classId,id);
 return {id,ability,trained,attackBonus:testModifier(scores[ability],level,trained),damageModifier:options.bonusAttack&&!options.twoWeaponStyle?Math.min(0,mod):mod,
 dice:hand==="main_hand"&&s.grip==="two"&&item.versatileDice?item.versatileDice:item.dice,damageType:item.damageType,properties:item.properties};
}

/** Trusted reward path only. Never expose this as a client gear command. */
export function addDrakReward(current:GearStateV1,itemId:unknown,qty:number):GearStateV1|null{
 const s=readDrakGear(current);
 if(!s||!drakItem(itemId)||!Number.isSafeInteger(qty)||qty<1||s.revision>=Number.MAX_SAFE_INTEGER)return null;
 const id=itemId as DrakItemId,n=(s.bag[id]??0)+qty;
 if(n>1000000)return null;
 s.bag[id]=n;s.revision++;return s;
}
export function rollDrakWolfLoot(rng:()=>number):{itemId:DrakItemId;qty:number}[]{
 const drops:{itemId:DrakItemId;qty:number}[]=[{itemId:"wolf_pelt",qty:1},{itemId:"wolf_meat",qty:1}];
 if(rng()<.7)drops.push({itemId:"wolf_fang",qty:1});
 return drops;
}
