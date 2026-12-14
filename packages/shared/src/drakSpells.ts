import {abilityModifier,attackRoll,rollDamage,applyDamageAffinity,applyHpDelta,spellSaveDc,testModifier,rollD20,die,type Ability,type AbilityScores,type DamageAffinity,type RandomSource,type RollMode} from "./drakRules.js";
import {deriveDrakArmor,readDrakGear,type GearStateV1} from "./drakEquipment.js";
import {DRAK_BASIC_ATTACK_MS} from "./drakCombat.js";

/** First-slice full casters. Warlock pact slots and Ranger half-caster
 * progression are deliberately separate future adapters. No live actors here. */
export type DrakFullCaster="wizard"|"cleric";
export type SpellSlotTier=1|2|3;
export type SpellSlots=readonly [number,number,number];
const FULL_CASTER_SLOTS:readonly SpellSlots[]=[[2,0,0],[3,0,0],[4,2,0],[4,3,0],[4,3,2]];
export function fullCasterSlots(level:number):SpellSlots{
 if(!Number.isInteger(level)||level<1||level>5)throw RangeError("unsupported caster level");
 return [...FULL_CASTER_SLOTS[level-1]] as [number,number,number];
}
export const DRAK_SPELLS={
 fire_bolt:{name:"Fire Bolt",classes:["wizard"],level:0,range:18,kind:"attack",damageType:"fire",sides:10},
 acid_splash:{name:"Acid Splash",classes:["wizard"],level:0,range:12,kind:"save",save:"dex",damageType:"acid",sides:6},
 magic_missile:{name:"Magic Missile",classes:["wizard"],level:1,range:18,kind:"missile",damageType:"force"},
 sacred_flame:{name:"Sacred Flame",classes:["cleric"],level:0,range:12,kind:"save",save:"dex",damageType:"radiant",sides:8},
 cure_wounds:{name:"Cure Wounds",classes:["cleric"],level:1,range:2.5,kind:"heal",sides:8},
} as const;
export type DrakSpellId=keyof typeof DRAK_SPELLS;
export type SpellDamageType="fire"|"acid"|"force"|"radiant";
export type SpellCaster={classId:DrakFullCaster;level:number;scores:AbilityScores;gear:GearStateV1};
/** The caller owns persistence of selected knowledge/preparation and slots.
 * Revision is a compare-and-set token, not client authority. */
export type SpellResources={version:1;revision:number;spent:SpellSlots;known:readonly DrakSpellId[];prepared:readonly DrakSpellId[]};
export function drakSpell(id:unknown){
 return typeof id==="string"&&Object.hasOwn(DRAK_SPELLS,id)?DRAK_SPELLS[id as DrakSpellId]:null;
}
function belongs(id:DrakSpellId,cls:DrakFullCaster){return (DRAK_SPELLS[id].classes as readonly string[]).includes(cls);}
export function readSpellResources(caster:SpellCaster,input:unknown):SpellResources|null{
 if(!input||typeof input!=="object"||(caster.classId!=="wizard"&&caster.classId!=="cleric")||!Number.isInteger(caster.level)||caster.level<1||caster.level>5)return null;
 const s=input as SpellResources,max=fullCasterSlots(caster.level);
 const ability=caster.classId==="wizard"?"int":"wis";
 if(!Number.isInteger(caster.scores[ability])||caster.scores[ability]<1||caster.scores[ability]>30)return null;
 if(s.version!==1||!Number.isSafeInteger(s.revision)||s.revision<0||s.revision>=Number.MAX_SAFE_INTEGER||
 !Array.isArray(s.spent)||s.spent.length!==3||!s.spent.every((v,i)=>Number.isSafeInteger(v)&&v>=0&&v<=max[i])||
 !Array.isArray(s.known)||!Array.isArray(s.prepared)||s.known.length>Object.keys(DRAK_SPELLS).length||s.prepared.length>Object.keys(DRAK_SPELLS).length)return null;
 if(new Set(s.known).size!==s.known.length||new Set(s.prepared).size!==s.prepared.length)return null;
 // Array.isArray narrows readonly arrays to any[] in TypeScript. Check
 // untrusted entries explicitly, then retain the validated spell-id type.
 const isSpellId=(id:unknown):id is DrakSpellId=>typeof id==="string"&&Object.hasOwn(DRAK_SPELLS,id);
 const known:readonly unknown[]=s.known,prepared:readonly unknown[]=s.prepared;
 if(!known.every((id):id is DrakSpellId=>isSpellId(id)&&belongs(id,caster.classId)))return null;
 if(known.filter(id=>DRAK_SPELLS[id].level===0).length>(caster.level>=4?4:3))return null;
 if(!prepared.every((id):id is DrakSpellId=>isSpellId(id)&&known.includes(id)&&DRAK_SPELLS[id].level>0))return null;
 if(s.prepared.length>Math.max(1,caster.level+abilityModifier(caster.scores[ability])))return null;
 return {version:1,revision:s.revision,spent:[...s.spent] as [number,number,number],known:[...known],prepared:[...prepared]};
}
export function restoreFullCasterSlots(caster:SpellCaster,resources:SpellResources,rest:"short"|"long"):SpellResources|null{
 const s=readSpellResources(caster,resources);if(!s)return null;
 if(rest==="short"||s.spent.every(v=>v===0))return s;
 return {...s,revision:s.revision+1,spent:[0,0,0]};
}
export type SpellTarget={relation:"self"|"ally"|"enemy";hp:number;maxHp:number;ac:number;saveModifier:number;affinity:DamageAffinity};
export type SpellCast={spellId:unknown;slot:unknown;expectedRevision:unknown};
export type SpellCastContext={now:number;actionReadyAt:number;casterAlive:boolean;incapacitated:boolean;resting:boolean;distance:number;lineOfSight:boolean;attackMode:RollMode;saveMode:RollMode};
/** This pure transaction plans a single target effect and next resource
 * state. The room must obtain ALL context from authoritative state and
 * serialize slot persistence, action recovery and effect application. */
export function planSpellCast(caster:SpellCaster,resources:SpellResources,command:SpellCast,target:SpellTarget,ctx:SpellCastContext,rng:RandomSource){
 const fail=(reason:string)=>({ok:false as const,reason});
 const s=readSpellResources(caster,resources),spell=drakSpell(command.spellId);
 if(!s||!spell)return fail("invalid_spell");
 const id=command.spellId as DrakSpellId;
 if(command.expectedRevision!==s.revision)return fail("stale_revision");
 if(!s.known.includes(id)||(spell.level>0&&!s.prepared.includes(id)))return fail("not_prepared");
 if(!ctx.casterAlive||ctx.incapacitated||ctx.resting)return fail("unable_to_cast");
 if(!Number.isSafeInteger(ctx.now)||ctx.now<0||ctx.now>Number.MAX_SAFE_INTEGER-DRAK_BASIC_ATTACK_MS||!Number.isSafeInteger(ctx.actionReadyAt)||ctx.actionReadyAt<0)return fail("invalid_clock");
 if(ctx.now<ctx.actionReadyAt)return fail("action_recovering");
 const gear=readDrakGear(caster.gear);
 if(!gear||!deriveDrakArmor(gear,caster.classId,caster.scores).trained)return fail("untrained_armor");
 // Provisional real-time somatic adaptation: a held casting focus can
 // substitute for a free hand; a two-handed weapon can release one hand.
 const main=gear.slots.main_hand,off=gear.slots.off_hand;
 if(main&&off&&main!=="arcane_focus"&&off!=="arcane_focus"&&main!=="holy_symbol"&&off!=="holy_symbol")return fail("hands_occupied");
 if(!Number.isFinite(ctx.distance)||ctx.distance<0||ctx.distance>spell.range)return fail("out_of_range");
 if(!ctx.lineOfSight)return fail("line_of_sight");
 if(!Number.isSafeInteger(target.hp)||!Number.isSafeInteger(target.maxHp)||target.hp<=0||target.maxHp<target.hp||target.maxHp>1000000)return fail("invalid_target");
 if(spell.kind==="heal"?target.relation!=="self"&&target.relation!=="ally":target.relation!=="enemy")return fail("invalid_target");
 if(spell.kind==="heal"&&target.hp===target.maxHp)return fail("full_health");
 const slot=command.slot;
 if(typeof slot!=="number"||!Number.isInteger(slot)||slot<0||slot>3||(spell.level===0?slot!==0:slot<spell.level))return fail("invalid_slot");
 const spent=[...s.spent] as [number,number,number];
 if(slot>0){const index=slot-1;if(spent[index]>=fullCasterSlots(caster.level)[index])return fail("no_spell_slot");spent[index]++;}
 const ability=caster.classId==="wizard"?"int":"wis",score=caster.scores[ability],dc=spellSaveDc(score,caster.level);
 const cantripDice=caster.level>=5?2:1;
 let damage=0,healing=0,roll:null|{natural:number;total:number;dc:number;success:boolean;critical:boolean}=null;
 if(spell.kind==="attack"){
  const attack=attackRoll(testModifier(score,caster.level,true),target.ac,ctx.attackMode,rng);
  roll={natural:attack.natural,total:attack.total,dc:target.ac,success:attack.hit,critical:attack.critical};
  if(attack.hit)damage=rollDamage({count:cantripDice,sides:spell.sides},0,attack.critical,rng).total;
 }else if(spell.kind==="save"){
  const save=rollD20(target.saveModifier,ctx.saveMode,rng);
  roll={natural:save.natural,total:save.total,dc,success:save.total>=dc,critical:false};
  if(!roll.success)damage=rollDamage({count:cantripDice,sides:spell.sides},0,false,rng).total;
 }else if(spell.kind==="missile"){
  // Single-target first-slice adaptation; individual dart dice, no attack roll.
  damage=rollDamage({count:slot+2,sides:4},slot+2,false,rng).total;
 }else{
  healing=rollDamage({count:slot,sides:spell.sides},abilityModifier(score),false,rng).total;
 }
 const actualDamage=Math.min(target.hp,applyDamageAffinity(damage,target.affinity));
 const targetHp=applyHpDelta(target.hp,target.maxHp,healing-actualDamage);
 return {ok:true as const,spellId:id,resources:{...s,revision:s.revision+1,spent},actionReadyAt:ctx.now+DRAK_BASIC_ATTACK_MS,damage:actualDamage,healing:Math.max(0,targetHp-target.hp),targetHp,roll};
}
/** Concentration is a server-owned effect handle. No concentration spell is
 * exposed until its actual effect and cleanup are wired to the world. */
export type ConcentrationHandle={effectId:string;until:number};
export function concentrationAfterDamage(current:ConcentrationHandle|null,now:number,damage:number,conSaveModifier:number,rng:RandomSource,mode:RollMode="normal"){
 if(!current||now>=current.until)return {concentration:null,roll:null};
 if(!Number.isSafeInteger(damage)||damage<0)throw RangeError("invalid damage");
 if(damage===0)return {concentration:current,roll:null};
 const dc=Math.max(10,Math.floor(damage/2)),roll=rollD20(conSaveModifier,mode,rng);
 return {concentration:roll.total>=dc?current:null,roll:{...roll,dc,success:roll.total>=dc}};
}
