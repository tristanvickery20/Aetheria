import {describe,it,expect,vi} from "vitest";
import {createFighterProfile,advanceDrakFighter,drakLevelForXp,drakXpProgress,deriveFighterProfile,makeDrakStarterGear,DEFAULT_FIGHTER_STARTER,fighterAttackBonus,resolveFighterRest,Player,emptyQuestState} from "@game/shared";
import {Quest} from "../services/Quest.js";
describe("Fighter progression",()=>{
 it("uses cumulative thresholds and banks XP at the preview cap",()=>{
  expect([0,299,300,899,900,2699,2700,6499,6500,9000].map(drakLevelForXp)).toEqual([1,1,2,2,3,3,4,4,5,5]);
  expect(drakXpProgress(600,2)).toMatchObject({current:300,required:600,next:900,fraction:.5});
  expect(drakXpProgress(9000,5)).toMatchObject({atCap:true,next:null,fraction:1});
  const next=advanceDrakFighter(createFighterProfile("variant_human"),0,12,9000);
  expect(next).toMatchObject({xp:9000,profile:{level:5},maxHp:44,hp:44,proficiency:3,levelsGained:4});
  expect(advanceDrakFighter(next.profile,next.xp,next.hp,50)).toMatchObject({xp:9050,levelsGained:0});
 });
 it("keeps missing health, preserves death, and scales proficiency and hit dice",()=>{
  const p=createFighterProfile("variant_human"),gear=makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)!;
  const next=advanceDrakFighter(p,295,7,5);
  expect(next).toMatchObject({xp:300,profile:{level:2},hp:15,maxHp:20,proficiency:2});
  expect(p.level).toBe(1);
  expect(advanceDrakFighter(p,295,0,5).hp).toBe(0);
  const last=advanceDrakFighter(p,6495,7,5);
  expect(last.hp).toBe(39);expect(fighterAttackBonus(last.profile,gear)).toBe(fighterAttackBonus(p,gear)+1);
  expect(deriveFighterProfile(last.profile).proficiency).toBe(3);
  expect(resolveFighterRest(next.profile,15,20,{secondWindSpent:true,hitDiceSpent:1},"short",()=>.5)).toMatchObject({hp:20,hitDiceSpent:2,secondWindSpent:false});
  expect(advanceDrakFighter(next.profile,0,15,0)).toMatchObject({xp:300,profile:{level:2},hp:15});
  expect(()=>advanceDrakFighter(p,0,12,-1)).toThrow();
 });
 it("prevents simultaneous duplicate quest rewards before async item grant finishes",async()=>{
  const p=new Player();p.id="hero";p.drakRulesLevel=1;p.level=1;p.zeny=0;
  const state=emptyQuestState();state.active.q_slime_starter=5;
  let release!:()=>void;const pending=new Promise<void>(resolve=>release=resolve);
  const grantExp=vi.fn(),addToInventoryOrMail=vi.fn(()=>pending);
  const service=new Quest({players:new Map([[p.id,p]])},new Map([[p.id,state]]),{grantExp,addToInventoryOrMail,sendToClient:vi.fn()});
  const first=service.handleQuestTurnIn(p.id,"q_slime_starter");
  await service.handleQuestTurnIn(p.id,"q_slime_starter");
  expect(grantExp).toHaveBeenCalledTimes(1);expect(p.zeny).toBe(150);
  expect(state.completed).toContain("q_slime_starter");release();await first;
  expect(addToInventoryOrMail).toHaveBeenCalledTimes(1);
 });
});
