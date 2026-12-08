import { describe, expect, it } from "vitest";
import {
  abilityModifier, proficiencyBonus, combineRollMode, die, rollD20,
  abilityCheck, savingThrow, passiveCheck, attackRoll, rollDamage,
  applyDamageAffinity, armorClass, maximumHitPoints, spellSaveDc, applyHpDelta,
  freshEconomy, spendAction, remainingRecovery,
} from "../drakRules.js";

const faces=(...values:number[])=>{
  let i=0;
  return ()=>{
    if(i>=values.length)throw new Error("unexpected extra roll");
    return values[i++];
  };
};
describe("Drak core rules",()=>{
  it.each([[1,-5],[8,-1],[9,-1],[10,0],[11,0],[12,1],[18,4],[20,5],[30,10]])("ability %i gives %i",(score,mod)=>expect(abilityModifier(score)).toBe(mod));
  it.each([[1,2],[4,2],[5,3],[8,3],[9,4],[13,5],[17,6],[20,6]])("level %i proficiency %i",(level,bonus)=>expect(proficiencyBonus(level)).toBe(bonus));
  it("rejects invalid inputs",()=>{
    for(const x of [0,31,NaN,Infinity,10.5])expect(()=>abilityModifier(x)).toThrow();
    expect(()=>proficiencyBonus(0)).toThrow();
    expect(()=>die(20,()=>1)).toThrow();
    expect(()=>die(20,()=>-0.1)).toThrow();
  });
  it("dice bounds",()=>{expect(die(20,()=>0)).toBe(1);expect(die(20,()=>0.99999)).toBe(20);});
  it("advantage and disadvantage cancel",()=>{
    expect(combineRollMode(true,true)).toBe("normal");
    expect(combineRollMode(false,false)).toBe("normal");
    expect(combineRollMode(true,false)).toBe("advantage");
    expect(combineRollMode(false,true)).toBe("disadvantage");
  });
  it("rolls select the correct die",()=>{
    expect(rollD20(3,"advantage",faces(0,0.95))).toMatchObject({natural:20,total:23,rolls:[1,20]});
    expect(rollD20(3,"disadvantage",faces(0,0.95))).toMatchObject({natural:1,total:4,rolls:[1,20]});
  });
  it("checks and saves succeed on equality",()=>{
    expect(abilityCheck(14,1,true,15,"normal",()=>0.5)).toMatchObject({total:15,success:true});
    expect(savingThrow(14,1,true,16,"normal",()=>0.5).success).toBe(false);
  });
  it("natural 1/20 do not override ordinary checks",()=>{
    expect(abilityCheck(20,1,true,8,"normal",()=>0).success).toBe(true);
    expect(abilityCheck(8,1,false,25,"normal",()=>0.95).success).toBe(false);
  });
  it("passive checks use proficiency and roll mode",()=>{
    expect(passiveCheck(14,5,true)).toBe(15);
    expect(passiveCheck(14,5,true,"advantage")).toBe(20);
    expect(passiveCheck(14,5,true,"disadvantage")).toBe(10);
  });
  it("attack natural 1 always misses and natural 20 always crits",()=>{
    expect(attackRoll(50,5,"normal",()=>0)).toMatchObject({hit:false,critical:false});
    expect(attackRoll(-10,30,"normal",()=>0.95)).toMatchObject({hit:true,critical:true});
    expect(attackRoll(4,15,"normal",()=>0.5)).toMatchObject({hit:true,critical:false});
  });
  it("crit doubles dice but not flat damage",()=>{
    expect(rollDamage({count:1,sides:8},3,false,faces(0.5)).total).toBe(8);
    expect(rollDamage({count:1,sides:8},3,true,faces(0.5,0.5)).total).toBe(13);
    expect(rollDamage({count:1,sides:4},-5,false,()=>0).total).toBe(0);
  });
  it("damage affinities round down and apply immunity",()=>{
    expect(applyDamageAffinity(5,"resistant")).toBe(2);
    expect(applyDamageAffinity(5,"vulnerable")).toBe(10);
    expect(applyDamageAffinity(5,"immune")).toBe(0);
  });
  it("armor obeys medium cap, negative dex and heavy armor",()=>{
    expect(armorClass(18,{kind:"light",base:12,shield:false})).toBe(16);
    expect(armorClass(18,{kind:"medium",base:14,shield:true})).toBe(18);
    expect(armorClass(8,{kind:"medium",base:14,shield:false})).toBe(13);
    expect(armorClass(8,{kind:"heavy",base:16,shield:true})).toBe(18);
  });
  it("fixed HP advancement and spell DC",()=>{
    expect(maximumHitPoints(1,10,14)).toBe(12);
    expect(maximumHitPoints(5,10,14)).toBe(44);
    expect(maximumHitPoints(5,6,1)).toBe(5);
    expect(spellSaveDc(16,5)).toBe(14);
  });
  it("HP clamps and rejects invalid values",()=>{
    expect(applyHpDelta(4,10,-10)).toBe(0);
    expect(applyHpDelta(4,10,20)).toBe(10);
    expect(()=>applyHpDelta(11,10,-1)).toThrow();
  });
});
describe("provisional real-time economy",()=>{
  it("spends one action without consuming bonus/reaction",()=>{
    const initial=freshEconomy();
    const a=spendAction(initial,"action",1000);
    expect(a.ok).toBe(true);
    expect(initial).toEqual(freshEconomy());
    expect(remainingRecovery(a.state,1000)).toEqual({action:6000,bonus:0,reaction:0});
    expect(spendAction(a.state,"bonus",1000).ok).toBe(true);
    expect(spendAction(a.state,"reaction",1000).ok).toBe(true);
  });
  it("blocks replay until exact recovery boundary",()=>{
    const a=spendAction(freshEconomy(),"action",1000);
    expect(spendAction(a.state,"action",1000)).toMatchObject({ok:false,remaining:6000});
    expect(spendAction(a.state,"action",6999)).toMatchObject({ok:false,remaining:1});
    expect(spendAction(a.state,"action",7000).ok).toBe(true);
  });
  it("allows independent tuning without changing core logic",()=>{
    const a=spendAction(freshEconomy(),"bonus",5,{action:3000,bonus:4000,reaction:5000});
    expect(a.state.bonus).toBe(4005);
    expect(()=>spendAction(freshEconomy(),"bonus",5,{action:3000,bonus:0,reaction:5000})).toThrow();
  });
});
