import {abilityModifier,attackRoll,rollDamage,applyDamageAffinity,testModifier,die,applyHpDelta,maximumHitPoints,type Dice,type RandomSource,type DamageAffinity,type RollMode} from "./drakRules.js";
import {deriveDrakWeapon,deriveDrakArmor,drakItem,readDrakGear,canTwoWeaponAttack,type GearStateV1} from "./drakEquipment.js";
import type {FighterProfileV1} from "./drakCharacter.js";

/** Stateless combat rules. The owning room supplies validated gear, live HP,
 * positions, recovery and randomness; these helpers never own a second actor,
 * inventory, timer or persistent record. */
export const DRAK_MELEE_REACH=2.5;
// Real-time basic attacks, separate from draft tabletop-derived ability recovery.
export const DRAK_BASIC_ATTACK_MS=1250;
export function fighterAttacksPerAction(level:number){return level>=5?2:1;}
export function fighterHasActionSurge(level:number){return level>=2;}
export function fighterAttackBonus(profile:FighterProfileV1,gear:GearStateV1){
 return deriveDrakWeapon(gear,"fighter",profile.scores,profile.level,"main_hand")?.attackBonus??testModifier(profile.scores.str,profile.level,true);
}
export function fighterArmorClass(profile:FighterProfileV1,gear:GearStateV1){
 return deriveDrakArmor(gear,"fighter",profile.scores).ac+(profile.fightingStyle==="defense"&&drakItem(gear.slots.chest)?.kind==="armor"?1:0);
}
export function fighterMeleeSupported(gear:GearStateV1){
 const item=drakItem(gear.slots.main_hand);
 return item?.kind!=="weapon"||item.mode!=="ranged";
}
/** Provisional compressed world-unit ranges for the small field map.
 * Not a literal conversion of tabletop feet; tune with device playtests. */
export function fighterWeaponRange(gear:GearStateV1){
 const item=drakItem(gear.slots.main_hand);
 if(item?.kind!=="weapon"||item.mode!=="ranged")return {ranged:false,normal:DRAK_MELEE_REACH,max:DRAK_MELEE_REACH,loading:false};
 const normal=gear.slots.main_hand==="longbow"?12:8;
 return {ranged:true,normal,max:normal*2,loading:item.properties.includes("loading")};
}
export function fighterAmmoId(gear:GearStateV1):"arrows"|"bolts"|null{
 const item=drakItem(gear.slots.main_hand);
 return item?.kind==="weapon"&&item.mode==="ranged"&&item.properties.includes("ammunition")?(item.properties.includes("loading")?"bolts":"arrows"):null;
}
/** Trusted server reducer: consumes only ammunition for the equipped weapon. */
export function spendFighterAmmo(gear:GearStateV1,qty:number):GearStateV1|null{
 const next=readDrakGear(gear);
 if(!next||!Number.isSafeInteger(qty)||qty<1||qty>2||next.revision>=Number.MAX_SAFE_INTEGER)return null;
 const id=fighterAmmoId(next);if(!id)return null;
 const n=next.bag[id]??0;if(n<qty)return null;
 if(n===qty)delete next.bag[id];else next.bag[id]=n-qty;
 next.revision++;return next;
}
export function fighterWeaponAttackMode(gear:GearStateV1,distance:number):RollMode|null{
 const range=fighterWeaponRange(gear);
 if(!Number.isFinite(distance)||distance<0||distance>range.max)return null;
 return range.ranged&&(distance<=DRAK_MELEE_REACH||distance>range.normal)?"disadvantage":"normal";
}
export function fighterWeaponAttacksPerAction(level:number,gear:GearStateV1){
 return fighterWeaponRange(gear).loading?1:fighterAttacksPerAction(level);
}
export function fighterWeaponDamageModifier(profile:FighterProfileV1,gear:GearStateV1){
 const weapon=deriveDrakWeapon(gear,"fighter",profile.scores,profile.level,"main_hand");
 const off=drakItem(gear.slots.off_hand);
 return (weapon?.damageModifier??abilityModifier(profile.scores.str))+
  (profile.fightingStyle==="dueling"&&weapon&&drakItem(gear.slots.main_hand)?.kind==="weapon"&&gear.grip==="one"&&off?.kind!=="weapon"&&fighterMeleeSupported(gear)?2:0);
}
export function resolveFighterMelee(profile:FighterProfileV1,gear:GearStateV1,target:{ac:number;affinity:DamageAffinity},rng:RandomSource,mode:RollMode="normal"){
 if(!fighterMeleeSupported(gear))return null;
 const weapon=deriveDrakWeapon(gear,"fighter",profile.scores,profile.level,"main_hand");
 const roll=attackRoll(fighterAttackBonus(profile,gear),target.ac,mode,rng);
 const critical=roll.critical||!!(weapon&&profile.subclass==="champion"&&profile.level>=3&&roll.natural===19);
 const hit=roll.hit||critical;
 const reroll=profile.fightingStyle==="great_weapon_fighting"&&gear.grip==="two"&&!!weapon&&weapon.properties.some(p=>p==="two_handed"||p==="versatile");
 let raw=0;
 if(hit){
  if(weapon){
   const damage=rollDamage(weapon.dice,fighterWeaponDamageModifier(profile,gear),critical,rng);
   raw=reroll?Math.max(0,damage.rolls.reduce((sum,n)=>sum+(n<=2?die(weapon.dice.sides,rng):n),0)+damage.modifier):damage.total;
  }else raw=Math.max(0,1+abilityModifier(profile.scores.str));
 }
 return {natural:roll.natural,attackTotal:roll.total,hit,critical,damage:applyDamageAffinity(raw,target.affinity)};
}
/** Normal-world ranged resolver uses Dexterity and existing weapon dice;
 * ammunition, projectile presentation and obstacle checks are separate gates. */
export function resolveFighterWeapon(profile:FighterProfileV1,gear:GearStateV1,target:{ac:number;affinity:DamageAffinity},distance:number,rng:RandomSource){
 const mode=fighterWeaponAttackMode(gear,distance);
 if(mode===null)return null;
 if(!fighterWeaponRange(gear).ranged){
  const result=resolveFighterMelee(profile,gear,target,rng,mode);
  return result?{...result,mode,ranged:false}:null;
 }
 const weapon=deriveDrakWeapon(gear,"fighter",profile.scores,profile.level,"main_hand");
 if(!weapon)return null;
 const roll=attackRoll(weapon.attackBonus,target.ac,mode,rng);
 const critical=roll.critical||!!(profile.subclass==="champion"&&profile.level>=3&&roll.natural===19);
 const hit=roll.hit||critical;
 const damage=hit?rollDamage(weapon.dice,weapon.damageModifier,critical,rng).total:0;
 return {natural:roll.natural,attackTotal:roll.total,hit,critical,damage:applyDamageAffinity(damage,target.affinity),mode,ranged:true};
}
/** 2014-style two-weapon bonus attack: a positive ability modifier does not
 * contribute to damage, but a negative modifier still does. */
export function resolveFighterOffHand(profile:FighterProfileV1,gear:GearStateV1,target:{ac:number;affinity:DamageAffinity},rng:RandomSource){
 if(!canTwoWeaponAttack(gear))return null;
 const weapon=deriveDrakWeapon(gear,"fighter",profile.scores,profile.level,"off_hand",{bonusAttack:true});
 if(!weapon)return null;
 const roll=attackRoll(weapon.attackBonus,target.ac,"normal",rng);
 const critical=roll.critical||!!(profile.subclass==="champion"&&profile.level>=3&&roll.natural===19);
 const hit=roll.hit||critical;
 const damage=hit?rollDamage(weapon.dice,weapon.damageModifier,critical,rng).total:0;
 return {natural:roll.natural,attackTotal:roll.total,hit,critical,damage:applyDamageAffinity(damage,target.affinity)};
}
export function resolveFighterIncoming(profile:FighterProfileV1,gear:GearStateV1,attack:{bonus:number;dice:Dice;modifier:number},rng:RandomSource,mode:RollMode="normal"){
 return resolveDrakIncoming(fighterArmorClass(profile,gear),attack,rng,mode);
}
/** One shared incoming D20 resolver for every class; class supplies live AC. */
export function resolveDrakIncoming(ac:number,attack:{bonus:number;dice:Dice;modifier:number},rng:RandomSource,mode:RollMode="normal"){
 const roll=attackRoll(attack.bonus,ac,mode,rng);
 return {ac,natural:roll.natural,attackTotal:roll.total,hit:roll.hit,critical:roll.critical,damage:roll.hit?rollDamage(attack.dice,attack.modifier,roll.critical,rng).total:0};
}
export function resolveSecondWind(level:number,hp:number,maxHp:number,rng:RandomSource){
 const targetHp=applyHpDelta(hp,maxHp,die(10,rng)+level);
 return {targetHp,healing:targetHp-hp};
}

/** Temporary wolf attack definition shared by the normal-world bridge. */
export const DRAK_WOLF={ac:12,affinity:"normal" as const,bonus:3,dice:{count:1,sides:4},modifier:1,recoveryMs:6000};
/** Provisional first-slice profiles. Preserve existing spawn/reward identity. */
export const DRAK_CREATURES={
 wolf:{...DRAK_WOLF,hp:11},
 slime:{hp:9,ac:10,affinity:"normal",bonus:2,dice:{count:1,sides:4},modifier:0,recoveryMs:4000},
 bat:{hp:7,ac:12,affinity:"normal",bonus:3,dice:{count:1,sides:4},modifier:0,recoveryMs:5000},
 spider:{hp:16,ac:13,affinity:"normal",bonus:3,dice:{count:1,sides:6},modifier:1,recoveryMs:5000},
 fox:{hp:10,ac:13,affinity:"normal",bonus:3,dice:{count:1,sides:4},modifier:1,recoveryMs:5000},
 boar:{hp:22,ac:12,affinity:"normal",bonus:3,dice:{count:1,sides:6},modifier:1,recoveryMs:5000},
 orc:{hp:30,ac:14,affinity:"normal",bonus:4,dice:{count:1,sides:8},modifier:2,recoveryMs:5000},
 scorpion:{hp:20,ac:14,affinity:"normal",bonus:3,dice:{count:1,sides:6},modifier:1,recoveryMs:5000},
 ghost:{hp:24,ac:12,affinity:"normal",bonus:4,dice:{count:1,sides:8},modifier:2,recoveryMs:5000},
 yeti:{hp:42,ac:13,affinity:"normal",bonus:4,dice:{count:1,sides:8},modifier:2,recoveryMs:5000},
 golem:{hp:58,ac:16,affinity:"normal",bonus:4,dice:{count:1,sides:8},modifier:2,recoveryMs:5000},
 // First-slice provisional elite and boss profiles; preserve existing incoming
 // attack tiers and map/reward identity until encounter design is reviewed.
 sand_worm:{hp:40,ac:14,affinity:"normal",bonus:5,dice:{count:2,sides:6},modifier:2,recoveryMs:6000},
 ice_wraith:{hp:38,ac:14,affinity:"normal",bonus:5,dice:{count:2,sides:6},modifier:2,recoveryMs:6000},
 swamp_serpent:{hp:65,ac:15,affinity:"normal",bonus:5,dice:{count:2,sides:6},modifier:2,recoveryMs:6000},
 shadow_wolf:{hp:24,ac:14,affinity:"normal",bonus:4,dice:{count:1,sides:8},modifier:2,recoveryMs:5000},
 frost_spider:{hp:24,ac:14,affinity:"normal",bonus:3,dice:{count:1,sides:6},modifier:1,recoveryMs:5000},
 banshee:{hp:32,ac:14,affinity:"normal",bonus:4,dice:{count:1,sides:8},modifier:2,recoveryMs:5000},
 skeleton_captain:{hp:45,ac:16,affinity:"normal",bonus:4,dice:{count:1,sides:8},modifier:2,recoveryMs:5000},
 darklord:{hp:90,ac:16,affinity:"normal",bonus:4,dice:{count:1,sides:8},modifier:2,recoveryMs:5000},
 scorpion_lord:{hp:110,ac:17,affinity:"normal",bonus:5,dice:{count:2,sides:6},modifier:2,recoveryMs:6000},
 snowman_giant:{hp:125,ac:15,affinity:"normal",bonus:5,dice:{count:2,sides:6},modifier:2,recoveryMs:6000},
 bog_witch:{hp:80,ac:14,affinity:"normal",bonus:5,dice:{count:2,sides:6},modifier:2,recoveryMs:6000},
 shadow_lord:{hp:115,ac:17,affinity:"normal",bonus:4,dice:{count:1,sides:8},modifier:2,recoveryMs:5000},
 ice_giant:{hp:140,ac:16,affinity:"normal",bonus:4,dice:{count:1,sides:8},modifier:2,recoveryMs:5000},
} as const;
export function drakCreature(kind:unknown):typeof DRAK_CREATURES[keyof typeof DRAK_CREATURES]|null{
 return typeof kind==="string"&&Object.hasOwn(DRAK_CREATURES,kind)?DRAK_CREATURES[kind as keyof typeof DRAK_CREATURES]:null;
}

/** V1 persists HP in the same Character.hp/maxHp fields, never a shadow HP pool.
 * Migration preserves the fraction of health remaining, rounding living heroes
 * up to at least 1. Zero remains zero; respawn is a separate lifecycle event.
 */
export const DRAK_HEALTH_VERSION=1;
export function fighterMaxHp(profile:FighterProfileV1){return maximumHitPoints(profile.level,10,profile.scores.con);}
export function restoreFighterHealth(profile:FighterProfileV1,saved:{hp:number;maxHp:number;version:number}){
 const maxHp=fighterMaxHp(profile);
 if(saved.version!==0&&saved.version!==DRAK_HEALTH_VERSION)throw Error("unsupported Fighter health version");
 if(!Number.isFinite(saved.hp)||!Number.isFinite(saved.maxHp)||saved.maxHp<=0)throw Error("invalid saved health");
 const hp=saved.hp<=0?0:saved.version===0?Math.min(maxHp,Math.max(1,Math.ceil(saved.hp/saved.maxHp*maxHp))):Math.min(maxHp,Math.max(1,Math.floor(saved.hp)));
 return {hp,maxHp,version:DRAK_HEALTH_VERSION};
}
/** Transitional enemy damage tiers, not canonical creature stat blocks.
 * Keep danger proportional without importing the legacy 100+ damage scale.
 */
export function drakEnemyAttack(kind:string,legacyAttack:number){
 if(kind==="wolf")return DRAK_WOLF;
 const creature=drakCreature(kind);if(creature){const {hp,ac,affinity,...attack}=creature;return attack;}
 if(legacyAttack<=5)return {bonus:2,dice:{count:1,sides:4},modifier:0,recoveryMs:4000};
 if(legacyAttack<=12)return {bonus:3,dice:{count:1,sides:6},modifier:1,recoveryMs:5000};
 if(legacyAttack<=25)return {bonus:4,dice:{count:1,sides:8},modifier:2,recoveryMs:5000};
 return {bonus:5,dice:{count:2,sides:6},modifier:2,recoveryMs:6000};
}

/** Compressed real-time rest durations for the private preview. */
export const DRAK_SHORT_REST_MS=20000;
export const DRAK_LONG_REST_MS=60000;
export const DRAK_LONG_REST_INTERVAL_MS=480000;
export type DrakRestKind="short"|"long";
export type FighterRestResources={secondWindSpent:boolean;hitDiceSpent:number};
export function resolveFighterRest(profile:FighterProfileV1,hp:number,maxHp:number,resources:FighterRestResources,kind:DrakRestKind,rng:RandomSource){
 if(hp<=0)throw Error("cannot rest while dead");
 if(kind==="long")return {hp:maxHp,secondWindSpent:false,hitDiceSpent:Math.max(0,resources.hitDiceSpent-Math.max(1,Math.floor(profile.level/2)))};
 // Automatically spend at most one available hit die when injured.
 const spend=hp<maxHp&&resources.hitDiceSpent<profile.level;
 return {hp:spend?applyHpDelta(hp,maxHp,Math.max(0,die(10,rng)+abilityModifier(profile.scores.con))):hp,secondWindSpent:false,hitDiceSpent:resources.hitDiceSpent+(spend?1:0)};
}
