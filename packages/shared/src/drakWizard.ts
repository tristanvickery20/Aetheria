import {ABILITIES,abilityModifier,maximumHitPoints,proficiencyBonus,testModifier,spellSaveDc,applyHpDelta,die,type AbilityScores} from "./drakRules.js";
import {isDrakRace,type DrakRace} from "./appearance.js";
import {readDrakGear,deriveDrakArmor,type GearStateV1} from "./drakEquipment.js";
import {getDrakStarter,makeDrakStarterGear} from "./drakStarterGear.js";
import {fullCasterSlots,readSpellResources,restoreFullCasterSlots,planSpellCast,type SpellResources,type SpellCaster,type SpellCast,type SpellTarget,type SpellCastContext} from "./drakSpells.js";
import type {RandomSource} from "./drakRules.js";
import {DRAK_XP_THRESHOLDS,drakLevelForXp} from "./drakProgression.js";

/** Wizard profile is a separate discriminated shape in the existing
 * drakProfileJson column, not a second character or inventory. Fighter
 * readers remain unchanged. Do not enable creation until room dispatch,
 * durable CAS and recovery are wired. */
export type WizardProfileV1={version:1;classId:"wizard";race:DrakRace;level:number;scores:AbilityScores;spells:SpellResources};
export const DRAK_WIZARD_SAVES=["int","wis"] as const;
const DEFAULT_SCORES:Readonly<AbilityScores>={str:8,dex:13,con:14,int:15,wis:12,cha:10};
const casterFor=(p:WizardProfileV1,gear:GearStateV1):SpellCaster=>({classId:"wizard",level:p.level,scores:p.scores,gear});

/** Fixed first-slice loadout, not a complete spellbook or spell-choice UI. */
export function createWizardProfile(race:DrakRace,starterId="wizard_staff"):WizardProfileV1{
 if(!isDrakRace(race)||!getDrakStarter("wizard",starterId)||!makeDrakStarterGear("wizard",starterId))throw RangeError("invalid Wizard starter");
 return {version:1,classId:"wizard",race,level:1,scores:{...DEFAULT_SCORES},spells:{version:1,revision:0,spent:[0,0,0],known:["fire_bolt","acid_splash","magic_missile"],prepared:["magic_missile"]}};
}

/** Read only Wizard saves. Corrupt/unknown data never creates a new profile,
 * restores slots, or falls through to Fighter. Gear stays in drakGearJson. */
export function readWizardProfile(json:unknown,gear:GearStateV1):WizardProfileV1|null{
 if(typeof json!=="string"||json.length>4096||!readDrakGear(gear))return null;
 try{
  const p=JSON.parse(json);
  if(!p||p.version!==1||p.classId!=="wizard"||!isDrakRace(p.race)||!Number.isInteger(p.level)||p.level<1||p.level>5||!p.scores||!ABILITIES.every(k=>Number.isInteger(p.scores[k])&&p.scores[k]>=1&&p.scores[k]<=30))return null;
  const scores:AbilityScores={str:p.scores.str,dex:p.scores.dex,con:p.scores.con,int:p.scores.int,wis:p.scores.wis,cha:p.scores.cha};
  const spells=readSpellResources({classId:"wizard",level:p.level,scores,gear},p.spells);
  if(!spells)return null;
  return {version:1,classId:"wizard",race:p.race,level:p.level,scores,spells};
 }catch{return null;}
}
export function deriveWizardProfile(profile:WizardProfileV1,gear:GearStateV1){
 const p=readWizardProfile(JSON.stringify(profile),gear);
 if(!p)throw RangeError("invalid Wizard profile");
 const maxSlots=fullCasterSlots(p.level);
 return {maxHp:maximumHitPoints(p.level,6,p.scores.con),hitDie:6,ac:deriveDrakArmor(gear,"wizard",p.scores).ac,
  proficiency:proficiencyBonus(p.level),spellAttack:testModifier(p.scores.int,p.level,true),spellDC:spellSaveDc(p.scores.int,p.level),
  modifiers:Object.fromEntries(ABILITIES.map(k=>[k,abilityModifier(p.scores[k])])) as AbilityScores,
  saves:Object.fromEntries(ABILITIES.map(k=>[k,testModifier(p.scores[k],p.level,k==="int"||k==="wis")])) as AbilityScores,
  maxSlots,remainingSlots:maxSlots.map((n,i)=>n-p.spells.spent[i])};
}
/** Pure transition for the existing profile CAS path. Caller must serialize
 * action recovery and gear/profile revisions with effect application. */
export function planWizardCast(profile:WizardProfileV1,gear:GearStateV1,command:SpellCast,target:SpellTarget,ctx:SpellCastContext,rng:RandomSource){
 const p=readWizardProfile(JSON.stringify(profile),gear);
 if(!p)return {ok:false as const,reason:"invalid_profile"};
 const result=planSpellCast(casterFor(p,gear),p.spells,command,target,ctx,rng);
 if(!result.ok)return result;
 return {...result,profile:{...p,spells:result.resources}};
}
export function restoreWizardProfileSlots(profile:WizardProfileV1,gear:GearStateV1,kind:"short"|"long"):WizardProfileV1|null{
 const p=readWizardProfile(JSON.stringify(profile),gear);if(!p)return null;
 const spells=restoreFullCasterSlots(casterFor(p,gear),p.spells,kind);
 return spells?{...p,spells}:null;
}
/** Use existing XP thresholds and preserve spent slots and missing HP.
 * Leveling alone does not finish a rest or choose new spells. */
export function advanceDrakWizard(profile:WizardProfileV1,gear:GearStateV1,xp:number,hp:number,award:number){
 const p=readWizardProfile(JSON.stringify(profile),gear),limit=2147483647;
 if(!p||!Number.isSafeInteger(xp)||xp<0||xp>limit||!Number.isSafeInteger(award)||award<0||!Number.isSafeInteger(hp)||hp<0)throw RangeError("invalid progression");
 const total=Math.min(limit,Math.max(xp,DRAK_XP_THRESHOLDS[p.level-1])+award),level=drakLevelForXp(total);
 const oldMax=maximumHitPoints(p.level,6,p.scores.con),maxHp=maximumHitPoints(level,6,p.scores.con);
 const nextHp=hp===0?0:Math.min(maxHp,Math.min(hp,oldMax)+maxHp-oldMax);
 return {profile:{...p,level},xp:total,hp:nextHp,maxHp,levelsGained:level-p.level,proficiency:proficiencyBonus(level)};
}

/** Same first-slice rest rules as Fighter, with a d6 and caster slots. */
export function resolveWizardRest(profile:WizardProfileV1,gear:GearStateV1,hp:number,maxHp:number,hitDiceSpent:number,kind:"short"|"long",rng:RandomSource){
 const next=restoreWizardProfileSlots(profile,gear,kind);
 if(!next||!Number.isSafeInteger(hp)||hp<=0||!Number.isSafeInteger(maxHp)||maxHp<hp||!Number.isSafeInteger(hitDiceSpent)||hitDiceSpent<0||hitDiceSpent>profile.level)return null;
 if(kind==="long")return {profile:next,hp:maxHp,hitDiceSpent:Math.max(0,hitDiceSpent-Math.max(1,Math.floor(profile.level/2)))};
 const spend=hp<maxHp&&hitDiceSpent<profile.level;
 return {profile:next,hp:spend?applyHpDelta(hp,maxHp,Math.max(0,die(6,rng)+abilityModifier(profile.scores.con))):hp,hitDiceSpent:hitDiceSpent+(spend?1:0)};
}
