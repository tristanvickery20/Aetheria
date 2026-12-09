import {abilityModifier,attackRoll,rollDamage,applyDamageAffinity,testModifier,die,applyHpDelta,type Dice,type RandomSource,type DamageAffinity,type RollMode} from "./drakRules.js";
import {deriveDrakWeapon,deriveDrakArmor,drakItem,type GearStateV1} from "./drakEquipment.js";
import type {FighterProfileV1} from "./drakCharacter.js";

/** Stateless combat rules. The owning room supplies validated gear, live HP,
 * positions, recovery and randomness; these helpers never own a second actor,
 * inventory, timer or persistent record. */
export const DRAK_MELEE_REACH=2.5;
// Real-time basic attacks, separate from draft tabletop-derived ability recovery.
export const DRAK_BASIC_ATTACK_MS=1250;
export function fighterAttackBonus(profile:FighterProfileV1,gear:GearStateV1){
 return deriveDrakWeapon(gear,"fighter",profile.scores,profile.level,"main_hand")?.attackBonus??testModifier(profile.scores.str,profile.level,true);
}
export function fighterArmorClass(profile:FighterProfileV1,gear:GearStateV1){
 return deriveDrakArmor(gear,"fighter",profile.scores).ac;
}
export function fighterMeleeSupported(gear:GearStateV1){
 const item=drakItem(gear.slots.main_hand);
 return item?.kind!=="weapon"||item.mode!=="ranged";
}
export function resolveFighterMelee(profile:FighterProfileV1,gear:GearStateV1,target:{ac:number;affinity:DamageAffinity},rng:RandomSource,mode:RollMode="normal"){
 if(!fighterMeleeSupported(gear))return null;
 const weapon=deriveDrakWeapon(gear,"fighter",profile.scores,profile.level,"main_hand");
 const roll=attackRoll(fighterAttackBonus(profile,gear),target.ac,mode,rng);
 const raw=roll.hit?(weapon?rollDamage(weapon.dice,weapon.damageModifier,roll.critical,rng).total:Math.max(0,1+abilityModifier(profile.scores.str))):0;
 return {natural:roll.natural,attackTotal:roll.total,hit:roll.hit,critical:roll.critical,damage:applyDamageAffinity(raw,target.affinity)};
}
export function resolveFighterIncoming(profile:FighterProfileV1,gear:GearStateV1,attack:{bonus:number;dice:Dice;modifier:number},rng:RandomSource,mode:RollMode="normal"){
 const ac=fighterArmorClass(profile,gear),roll=attackRoll(attack.bonus,ac,mode,rng);
 return {ac,natural:roll.natural,attackTotal:roll.total,hit:roll.hit,critical:roll.critical,damage:roll.hit?rollDamage(attack.dice,attack.modifier,roll.critical,rng).total:0};
}
export function resolveSecondWind(level:number,hp:number,maxHp:number,rng:RandomSource){
 const targetHp=applyHpDelta(hp,maxHp,die(10,rng)+level);
 return {targetHp,healing:targetHp-hp};
}

/** Temporary normal-world wolf rules match the existing practice encounter.
 * HP and XP are deliberately left in the legacy scale until the migration.
 */
export const DRAK_WOLF={ac:12,affinity:"normal" as const,bonus:3,dice:{count:1,sides:4},modifier:1,recoveryMs:6000};
