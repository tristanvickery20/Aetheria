/**
 * Tales of Drak rules kernel v0.1.
 * Pure, deterministic calculations; inject dice on the authoritative server.
 * 5e-inspired provisional rules, not wired into legacy Aetheria combat.
 * SRD 5.1 attribution and design decisions: docs/drak/RULES_ENGINE.md.
 */
export const ABILITIES = ["str","dex","con","int","wis","cha"] as const;
export type Ability = typeof ABILITIES[number];
export type AbilityScores = Record<Ability,number>;
export type RollMode = "normal"|"advantage"|"disadvantage";
export type RandomSource = () => number;
export type Dice = { count:number; sides:number };
export type D20Result = { rolls: readonly number[]; natural:number; modifier:number; total:number; mode:RollMode };

function integer(value:number,min:number,max:number,label:string):number {
  if(!Number.isSafeInteger(value)||value<min||value>max)throw new RangeError(label);
  return value;
}
export function abilityModifier(score:number):number {
  return Math.floor((integer(score,1,30,"ability score")-10)/2);
}
export function proficiencyBonus(level:number):number {
  return 2+Math.floor((integer(level,1,20,"level")-1)/4);
}
export function combineRollMode(advantage:boolean,disadvantage:boolean):RollMode {
  return advantage===disadvantage?"normal":advantage?"advantage":"disadvantage";
}
export function die(sides:number,rng:RandomSource):number {
  integer(sides,2,100,"die sides");
  const n=rng();
  if(!Number.isFinite(n)||n<0||n>=1)throw new RangeError("random source must return [0,1)");
  return Math.floor(n*sides)+1;
}
export function rollD20(modifier:number,mode:RollMode,rng:RandomSource):D20Result {
  integer(modifier,-100,100,"roll modifier");
  if(mode!=="normal"&&mode!=="advantage"&&mode!=="disadvantage")throw new RangeError("roll mode");
  const rolls=mode==="normal"?[die(20,rng)]:[die(20,rng),die(20,rng)];
  const natural=mode==="advantage"?Math.max(...rolls):mode==="disadvantage"?Math.min(...rolls):rolls[0];
  return {rolls,natural,modifier,total:natural+modifier,mode};
}
export function testModifier(score:number,level:number,proficient:boolean):number {
  return abilityModifier(score)+(proficient?proficiencyBonus(level):0);
}
export function abilityCheck(score:number,level:number,proficient:boolean,dc:number,mode:RollMode,rng:RandomSource) {
  integer(dc,0,100,"difficulty class");
  const roll=rollD20(testModifier(score,level,proficient),mode,rng);
  return {...roll,dc,success:roll.total>=dc};
}
export const savingThrow=abilityCheck;
export function passiveCheck(score:number,level:number,proficient:boolean,mode:RollMode="normal"):number {
  return 10+testModifier(score,level,proficient)+(mode==="advantage"?5:mode==="disadvantage"?-5:0);
}
export function attackRoll(modifier:number,ac:number,mode:RollMode,rng:RandomSource) {
  integer(ac,0,100,"armor class");
  const roll=rollD20(modifier,mode,rng);
  return {...roll,ac,hit:roll.natural===20||(roll.natural!==1&&roll.total>=ac),critical:roll.natural===20};
}
export function rollDamage(dice:Dice,modifier:number,critical:boolean,rng:RandomSource) {
  const count=integer(dice.count,1,50,"dice count")*(critical?2:1);
  integer(dice.sides,2,100,"die sides");
  integer(modifier,-100,100,"damage modifier");
  const rolls=Array.from({length:count},()=>die(dice.sides,rng));
  return {rolls,modifier,total:Math.max(0,rolls.reduce((a,b)=>a+b,0)+modifier)};
}
export type DamageAffinity="normal"|"resistant"|"vulnerable"|"immune";
export function applyDamageAffinity(amount:number,affinity:DamageAffinity):number {
  integer(amount,0,1000000,"damage amount");
  return affinity==="immune"?0:affinity==="resistant"?Math.floor(amount/2):affinity==="vulnerable"?amount*2:amount;
}
export type Armor = {kind:"unarmored"|"light"|"medium"|"heavy";base:number;shield:boolean};
export function armorClass(dexterity:number,armor:Armor):number {
  const dex=abilityModifier(dexterity);
  const base=integer(armor.base,0,30,"armor base");
  const bonus=armor.kind==="heavy"?0:armor.kind==="medium"?Math.min(dex,2):dex;
  return base+bonus+(armor.shield?2:0);
}
export function maximumHitPoints(level:number,hitDie:number,constitution:number):number {
  integer(level,1,20,"level");
  integer(hitDie,4,12,"hit die");
  if(hitDie%2!==0)throw new RangeError("hit die");
  const con=abilityModifier(constitution);
  // Fixed advancement instead of random HP; minimum one HP per level.
  return Math.max(1,hitDie+con)+(level-1)*Math.max(1,hitDie/2+1+con);
}
export function spellSaveDc(score:number,level:number):number {
  return 8+testModifier(score,level,true);
}
export function applyHpDelta(hp:number,maxHp:number,delta:number):number {
  integer(maxHp,1,1000000,"maximum hp");integer(hp,0,maxHp,"current hp");
  integer(delta,-1000000,1000000,"hp delta");
  return Math.max(0,Math.min(maxHp,hp+delta));
}

/**
 * Proposed REAL-TIME adaptation: per-actor rolling recovery, not global rounds.
 * Draft timing only. Each action category recovers independently. Movement
 * remains continuous in the live game until a distance budget is approved.
 * No client-supplied time or RNG should ever enter authoritative resolution.
 */
export const DRAFT_RECOVERY_MS = {action:6000,bonus:6000,reaction:6000} as const;
export type ActionKind=keyof typeof DRAFT_RECOVERY_MS;
export type EconomyState=Readonly<Record<ActionKind,number>>;
export type RecoveryConfig=Readonly<Record<ActionKind,number>>;
export const freshEconomy=():EconomyState=>({action:0,bonus:0,reaction:0});
export function remainingRecovery(state:EconomyState,now:number):EconomyState {
  integer(now,0,Number.MAX_SAFE_INTEGER,"server time");
  return {action:Math.max(0,state.action-now),bonus:Math.max(0,state.bonus-now),reaction:Math.max(0,state.reaction-now)};
}
export function spendAction(state:EconomyState,kind:ActionKind,now:number,config:RecoveryConfig=DRAFT_RECOVERY_MS) {
  const remaining=remainingRecovery(state,now)[kind];
  const duration=integer(config[kind],1,60000,"recovery duration");
  if(remaining>0)return {ok:false as const,state,remaining};
  return {ok:true as const,state:{...state,[kind]:integer(now+duration,0,Number.MAX_SAFE_INTEGER,"recovery end")},remaining:0};
}
