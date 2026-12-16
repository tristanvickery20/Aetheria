import {describe,it,expect} from "vitest";
import {createFighterProfile,deriveFighterProfile,readDrakProfile} from "../drakCharacter.js";
import {DRAK_RACES} from "../appearance.js";

describe("versioned Fighter character profile",()=>{
  it.each(DRAK_RACES.map(r=>r.id))("creates and round trips %s",race=>{
    const p=createFighterProfile(race);
    expect(readDrakProfile(JSON.stringify(p))).toEqual(p);
    expect(deriveFighterProfile(p)).toMatchObject({maxHp:12,ac:18,proficiency:2,attackBonus:4,damageModifier:2,hitDie:10,saves:{str:4,dex:1,con:4,int:0,wis:1,cha:-1}});
  });
  it("allocates independent score records",()=>{
    const a=createFighterProfile("elf"),b=createFighterProfile("elf");
    a.scores.str=20;expect(b.scores.str).toBe(15);
  });
  it("derives level five without using legacy level",()=>{
    const p=createFighterProfile("dwarf");p.level=5;
    expect(deriveFighterProfile(p)).toMatchObject({maxHp:44,proficiency:3,attackBonus:5});
  });
  it("uses dexterity for ranged attacks",()=>{
    const p=createFighterProfile("orc");p.equipment={weapon:"longbow",armor:"leather",shield:false};
    expect(deriveFighterProfile(p)).toMatchObject({ac:12,attackBonus:3,damageModifier:1,weapon:{dice:{count:1,sides:8}}});
  });
  it("rejects conflicting equipment and unknown versions",()=>{
    const p=createFighterProfile("elf");
    expect(readDrakProfile(JSON.stringify({...p,version:2}))).toBeNull();
    expect(readDrakProfile(JSON.stringify({...p,level:8}))).toBeNull();
    expect(readDrakProfile(JSON.stringify({...p,equipment:{...p.equipment,weapon:"greatsword"}}))).toBeNull();
    expect(readDrakProfile(JSON.stringify({...p,equipment:{...p.equipment,weapon:"constructor"}}))).toBeNull();
    expect(readDrakProfile(JSON.stringify({...p,scores:{...p.scores,str:999}}))).toBeNull();
    expect(readDrakProfile("")).toBeNull();
    expect(readDrakProfile("{")).toBeNull();
  });
});
