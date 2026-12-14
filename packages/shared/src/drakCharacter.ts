import { ABILITIES, abilityModifier, armorClass, maximumHitPoints, proficiencyBonus, testModifier, type Ability, type AbilityScores, type Armor, type Dice } from "./drakRules.js";
import { isDrakRace, type DrakRace } from "./appearance.js";
import { DEFAULT_FIGHTER_STARTER, makeDrakStarterGear } from "./drakStarterGear.js";

/** Versioned test profile, deliberately independent of legacy level, HP and gear. */
export type FighterProfileV1 = {
  version: 1;
  classId: "fighter";
  race: DrakRace;
  level: number;
  fightingStyle?: FighterStyle;
  subclass?: "champion";
  asiTaken?: true;
  scores: AbilityScores;
  equipment: { weapon: FighterWeapon; armor: FighterArmor; shield: boolean };
};
export const FIGHTER_STYLES = ["defense","dueling","great_weapon_fighting"] as const;
export type FighterStyle = typeof FIGHTER_STYLES[number];
export type FighterFeatureChoice = {kind:"style"|"subclass";choice:string}|{kind:"asi";choice:[Ability,Ability]};
export type FighterWeapon = "longsword" | "greatsword" | "longbow";
export type FighterArmor = "unarmored" | "leather" | "chain_mail";
export const FIGHTER_SAVES: readonly Ability[] = ["str","con"];
export const FIGHTER_WEAPONS: Record<FighterWeapon,{name:string;ability:Ability;dice:Dice;twoHanded:boolean;range:number}> = {
  longsword:{name:"Longsword",ability:"str",dice:{count:1,sides:8},twoHanded:false,range:2.5},
  greatsword:{name:"Greatsword",ability:"str",dice:{count:2,sides:6},twoHanded:true,range:2.5},
  longbow:{name:"Longbow",ability:"dex",dice:{count:1,sides:8},twoHanded:true,range:12},
};
export const FIGHTER_ARMOR: Record<FighterArmor,{name:string;kind:Armor["kind"];base:number}> = {
  unarmored:{name:"Unarmored",kind:"unarmored",base:10},
  leather:{name:"Leather armor",kind:"light",base:11},
  chain_mail:{name:"Chain mail",kind:"heavy",base:16},
};
const DEFAULT_SCORES: Readonly<AbilityScores> = {str:15,dex:13,con:14,int:10,wis:12,cha:8};
/** Standard-array draft; no racial adjustments or feats until approved. */
export function createFighterProfile(race:DrakRace,starterId:string=DEFAULT_FIGHTER_STARTER):FighterProfileV1 {
  if(!isDrakRace(race))throw new RangeError("invalid race");
  const gear=makeDrakStarterGear("fighter",starterId);
  const weapon=gear?.slots.main_hand,armor=gear?.slots.chest;
  if(!gear||!hasOwn(FIGHTER_WEAPONS,weapon)||!hasOwn(FIGHTER_ARMOR,armor))throw new RangeError("invalid Fighter starter");
  return {version:1,classId:"fighter",race,level:1,scores:{...DEFAULT_SCORES},
    equipment:{weapon:weapon as FighterWeapon,armor:armor as FighterArmor,shield:gear.slots.off_hand==="shield"}};
}
function hasOwn(o:object,key:unknown):key is string {
  return typeof key==="string"&&Object.prototype.hasOwnProperty.call(o,key);
}
/** Fail closed on corrupt/future versions; never silently overwrite a save. */
export function readDrakProfile(json:unknown):FighterProfileV1|null {
  if(typeof json!=="string"||json.length>4096)return null;
  try {
    const p=JSON.parse(json);
    if(!p||p.version!==1||p.classId!=="fighter"||!isDrakRace(p.race)||
      !Number.isInteger(p.level)||p.level<1||p.level>5||
      !p.scores||!ABILITIES.every(k=>Number.isInteger(p.scores[k])&&p.scores[k]>=1&&p.scores[k]<=30)||
      !p.equipment||!hasOwn(FIGHTER_WEAPONS,p.equipment.weapon)||!hasOwn(FIGHTER_ARMOR,p.equipment.armor)||
      typeof p.equipment.shield!=="boolean")return null;
    if(p.fightingStyle!==undefined&&!FIGHTER_STYLES.includes(p.fightingStyle))return null;
    if(p.subclass!==undefined&&(p.subclass!=="champion"||p.level<3))return null;
    if(p.asiTaken!==undefined&&(p.asiTaken!==true||p.level<4))return null;
    const weapon=p.equipment.weapon as FighterWeapon;
    const armor=p.equipment.armor as FighterArmor;
    if(FIGHTER_WEAPONS[weapon].twoHanded&&p.equipment.shield)return null;
    return {version:1,classId:"fighter",race:p.race,level:p.level,
      ...(p.fightingStyle?{fightingStyle:p.fightingStyle as FighterStyle}:{}),...(p.subclass?{subclass:"champion" as const}:{}),
      ...(p.asiTaken?{asiTaken:true as const}:{}),
      scores:{str:p.scores.str,dex:p.scores.dex,con:p.scores.con,int:p.scores.int,wis:p.scores.wis,cha:p.scores.cha},
      equipment:{weapon,armor,shield:p.equipment.shield}};
  }catch{return null;}
}
export function deriveFighterProfile(p:FighterProfileV1) {
  const validated=readDrakProfile(JSON.stringify(p));
  if(!validated)throw new RangeError("invalid Fighter profile");
  const {scores,level,equipment}=validated;
  const weapon=FIGHTER_WEAPONS[equipment.weapon], armor=FIGHTER_ARMOR[equipment.armor];
  const modifiers=Object.fromEntries(ABILITIES.map(k=>[k,abilityModifier(scores[k])])) as AbilityScores;
  const saves=Object.fromEntries(ABILITIES.map(k=>[k,testModifier(scores[k],level,FIGHTER_SAVES.includes(k))])) as AbilityScores;
  return {modifiers,saves,proficiency:proficiencyBonus(level),
    maxHp:maximumHitPoints(level,10,scores.con),
    ac:armorClass(scores.dex,{...armor,shield:equipment.shield}),
    attackBonus:testModifier(scores[weapon.ability],level,true),
    damageModifier:modifiers[weapon.ability],
    hitDie:10,weapon,armor};
}

/** Permanent first-slice choices; caller must persist on the authoritative server.
 * No auto-selection: old characters and future builds remain uncommitted. */
export function chooseFighterFeature(profile:FighterProfileV1,input:unknown):FighterProfileV1|null{
 const p=readDrakProfile(JSON.stringify(profile));
 if(!p||!input||typeof input!=="object")return null;
 const c=input as {kind?:unknown;choice?:unknown};
 if(c.kind==="style"&&!p.fightingStyle&&FIGHTER_STYLES.includes(c.choice as FighterStyle))return {...p,fightingStyle:c.choice as FighterStyle};
 if(c.kind==="subclass"&&!p.subclass&&p.level>=3&&c.choice==="champion")return {...p,subclass:"champion"};
 // First-slice level 4 ASI: two points in one or two abilities, capped at 20.
 if(c.kind==="asi"&&p.level>=4&&!p.asiTaken&&Array.isArray(c.choice)&&c.choice.length===2){
  const scores={...p.scores};
  for(const a of c.choice){
   if(!(ABILITIES as readonly unknown[]).includes(a))return null;
   const ability=a as Ability;
   if(scores[ability]>=20)return null;
   scores[ability]++;
  }
  return {...p,scores,asiTaken:true};
 }
 return null;
}

/** Keep missing HP unchanged when Constitution raises the maximum. Never revive a dead character. */
export function fighterFeatureHealth(before:FighterProfileV1,after:FighterProfileV1,hp:number){
 const oldMax=maximumHitPoints(before.level,10,before.scores.con),maxHp=maximumHitPoints(after.level,10,after.scores.con);
 return {maxHp,hp:hp<=0?0:Math.max(1,Math.min(maxHp,Math.min(hp,oldMax)+maxHp-oldMax))};
}
