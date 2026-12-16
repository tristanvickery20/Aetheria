import {readDrakProfile,type FighterProfileV1} from "./drakCharacter.js";
import {fighterMaxHp} from "./drakCombat.js";
import {proficiencyBonus} from "./drakRules.js";

/** 2014 5e cumulative XP thresholds for the approved levels 1–5 slice.
 * XP above the cap remains banked. No separate legacy level or XP pool. */
export const DRAK_XP_THRESHOLDS=[0,300,900,2700,6500] as const;
export const DRAK_LEVEL_CAP=DRAK_XP_THRESHOLDS.length;
const MAX_XP=2147483647; // persisted PostgreSQL Int
export function drakLevelForXp(xp:number){
 if(!Number.isSafeInteger(xp)||xp<0||xp>MAX_XP)throw RangeError("invalid XP");
 let level=1;
 for(let i=1;i<DRAK_LEVEL_CAP;i++)if(xp>=DRAK_XP_THRESHOLDS[i])level=i+1;
 return level;
}
export function drakXpProgress(xp:number,level:number){
 const start=DRAK_XP_THRESHOLDS[level-1]??0,end=DRAK_XP_THRESHOLDS[level];
 return {current:Math.max(0,xp-start),required:end===undefined?0:end-start,next:end??null,atCap:end===undefined,
 fraction:end===undefined?1:Math.max(0,Math.min(1,(xp-start)/(end-start)))};
}
/** Pure trusted-server reducer; no client XP grant. Preserve missing HP and
 * spent rest resources. A dead actor stays dead, not revived by advancement. */
export function advanceDrakFighter(profile:FighterProfileV1,xp:number,hp:number,award:number){
 const p=readDrakProfile(JSON.stringify(profile));
 if(!p||!Number.isSafeInteger(xp)||xp<0||xp>MAX_XP||!Number.isSafeInteger(award)||award<0||!Number.isSafeInteger(hp)||hp<0)throw RangeError("invalid progression");
 // Preserve a previously valid profile's level even if an old XP field was reset.
 const total=Math.min(MAX_XP,Math.max(xp,DRAK_XP_THRESHOLDS[p.level-1])+award);
 const oldMax=fighterMaxHp(p),level=drakLevelForXp(total),next={...p,level},maxHp=fighterMaxHp(next);
 const nextHp=hp===0?0:Math.min(maxHp,Math.min(hp,oldMax)+maxHp-oldMax);
 return {profile:next,xp:total,hp:nextHp,maxHp,levelsGained:level-p.level,proficiency:proficiencyBonus(level)};
}
