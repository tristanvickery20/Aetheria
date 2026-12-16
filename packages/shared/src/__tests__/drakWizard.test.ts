import {describe,it,expect} from "vitest";
import {createWizardProfile,readWizardProfile,deriveWizardProfile,planWizardCast,restoreWizardProfileSlots,advanceDrakWizard} from "../drakWizard.js";
import {createFighterProfile,readDrakProfile} from "../drakCharacter.js";
import {makeDrakStarterGear} from "../drakStarterGear.js";
import type {SpellTarget,SpellCastContext} from "../drakSpells.js";
const gear=()=>makeDrakStarterGear("wizard","wizard_staff")!;
const wizard=()=>createWizardProfile("elf");
const target:SpellTarget={relation:"enemy",hp:30,maxHp:30,ac:12,saveModifier:0,affinity:"normal"};
const ctx:SpellCastContext={now:1000,actionReadyAt:0,casterAlive:true,incapacitated:false,resting:false,distance:5,lineOfSight:true,attackMode:"normal",saveMode:"normal"};
describe("persistent Wizard profile foundation",()=>{
 it("uses d6 hit dice, Intelligence casting, trained saves and existing gear",()=>{
  const p=wizard();expect(deriveWizardProfile(p,gear())).toMatchObject({maxHp:8,hitDie:6,ac:11,spellAttack:4,spellDC:12,maxSlots:[2,0,0],remainingSlots:[2,0,0],saves:{int:4,wis:3}});
  expect(createWizardProfile("elf","wizard_dagger").classId).toBe("wizard");
  expect(()=>createWizardProfile("elf","fighter_archer")).toThrow();
 });
 it("round-trips the class-specific JSON without altering Fighter parsing",()=>{
  const p=wizard();expect(readWizardProfile(JSON.stringify(p),gear())).toEqual(p);
  const f=createFighterProfile("elf");expect(readDrakProfile(JSON.stringify(f))).toEqual(f);
  expect(readWizardProfile(JSON.stringify(f),gear())).toBeNull();
  expect(readDrakProfile(JSON.stringify(p))).toBeNull();
  for(const corrupt of [{...p,version:2},{...p,level:0},{...p,scores:{...p.scores,int:NaN}},{...p,spells:{...p.spells,spent:[3,0,0]}},{...p,spells:null}]){
   expect(readWizardProfile(JSON.stringify(corrupt),gear())).toBeNull();
  }
 });
 it("serializes spent slots and rejects stale/replayed commands after reload",()=>{
  const p=wizard(),g=gear(),cmd={spellId:"magic_missile",slot:1,expectedRevision:0};
  const a=planWizardCast(p,g,cmd,target,ctx,()=>.5);expect(a.ok).toBe(true);
  if(!a.ok)throw Error("cast rejected");
  const loaded=readWizardProfile(JSON.stringify(a.profile),g)!;
  expect(loaded.spells).toMatchObject({spent:[1,0,0],revision:1});
  expect(p.spells.spent).toEqual([0,0,0]);
  expect(planWizardCast(loaded,g,cmd,target,{...ctx,now:5000},()=>.5)).toMatchObject({ok:false,reason:"stale_revision"});
  expect(restoreWizardProfileSlots(loaded,g,"short")).toEqual(loaded);
  expect(restoreWizardProfileSlots(loaded,g,"long")?.spells).toMatchObject({spent:[0,0,0],revision:2});
 });
 it("preserves injury, slots, existing spell knowledge and death on level gain",()=>{
  const p=wizard(),g=gear();p.spells={...p.spells,spent:[2,0,0],revision:2};
  const a=advanceDrakWizard(p,g,0,3,900);
  expect(a).toMatchObject({xp:900,maxHp:20,hp:15,levelsGained:2,profile:{level:3,spells:p.spells}});
  expect(deriveWizardProfile(a.profile,g).remainingSlots).toEqual([2,2,0]);
  expect(advanceDrakWizard(p,g,0,0,300).hp).toBe(0);
 });
});
