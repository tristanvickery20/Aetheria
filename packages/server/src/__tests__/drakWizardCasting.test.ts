import {afterEach,describe,it,expect,vi} from "vitest";
import {Player,Monster,createWizardProfile,makeDrakStarterGear,readWizardProfile,type WizardProfileV1} from "@game/shared";
import {Combat} from "../services/Combat.js";
import {commitWizardCast} from "../services/DrakWizardCasting.js";
function setup(){
 const p=new Player();p.id="a";p.job="wizard";p.hp=8;p.maxHp=8;
 const wolf=new Monster();wolf.id="w";wolf.kind="wolf";wolf.hp=11;wolf.maxHp=11;wolf.pos.x=5;
 const state={players:new Map([[p.id,p]]),monsters:new Map([[wolf.id,wolf]])};
 const gear=makeDrakStarterGear("wizard","wizard_staff")!;
 let profile=createWizardProfile("elf");
 let row={job:"wizard",drakHealthVersion:1,drakProfileJson:JSON.stringify(profile),drakGearJson:JSON.stringify(gear)};
 let los=true;
 const dropLoot=vi.fn(),grantExp=vi.fn(),broadcast=vi.fn();
 const combat=new Combat(state,new Map(),new Map(),new Map(),new Set(),{setTimeout:()=>({clear:()=>{}})},{
 broadcast,grantExp,dropLoot,onMonsterKilled:vi.fn(),bumpAchievement:vi.fn(),bumpDailyChallenge:vi.fn(),monsterSpawn:new Map(),rangedLineOfSight:()=>los
 });
 const db={load:vi.fn(async()=>({...row})),compareAndSet:vi.fn(async(_id:string,before:{drakProfileJson:string|null;drakGearJson:string|null},next:string)=>{
  if(before.drakProfileJson!==row.drakProfileJson||before.drakGearJson!==row.drakGearJson)return false;
  row={...row,drakProfileJson:next};return true;
 })};
 const callbacks={current:()=>state.players.get("a")===p,plan:(pr:WizardProfileV1,g:typeof gear,c:Parameters<Combat["prepareWizardAttack"]>[4])=>combat.prepareWizardAttack("a","w",pr,g,c,()=>.5),applyProfile:vi.fn((next:WizardProfileV1)=>{profile=next;})};
 return {p,wolf,state,combat,gear,db,callbacks,dropLoot,grantExp,broadcast,setLos:(value:boolean)=>{los=value;},profile:()=>profile,cast:(revision=0,spellId="magic_missile",slot=1)=>commitWizardCast("character",{spellId,slot,expectedRevision:revision},callbacks,db)};
}
afterEach(()=>vi.restoreAllMocks());
describe("server Wizard cast transaction",()=>{
 it("commits a slot before applying real enemy damage and grants death rewards once",async()=>{
  vi.spyOn(Date,"now").mockReturnValue(10000);
  const s=setup();const result=await s.cast();expect(result).toMatchObject({ok:true,applied:true,profile:{spells:{revision:1,spent:[1,0,0]}}});
  expect(s.wolf.dead).toBe(true);expect(s.dropLoot).toHaveBeenCalledTimes(1);expect(s.grantExp).toHaveBeenCalledTimes(1);
  expect(readWizardProfile((await s.db.load()).drakProfileJson,s.gear)).toEqual(s.profile());
  expect((await s.cast()).ok).toBe(false);expect(s.dropLoot).toHaveBeenCalledTimes(1);
 });
 it("rejects stale revisions, blocked sight, invalid casts and CAS conflict before damage",async()=>{
  vi.spyOn(Date,"now").mockReturnValue(10000);
  const s=setup();expect(await s.cast(7)).toMatchObject({ok:false,reason:"stale_revision"});
  s.setLos(false);expect(await s.cast()).toMatchObject({ok:false,reason:"line_of_sight"});
  s.setLos(true);expect(await s.cast(0,"cure_wounds")).toMatchObject({ok:false,reason:"not_prepared"});
  expect(s.db.compareAndSet).not.toHaveBeenCalled();
  s.db.compareAndSet.mockResolvedValueOnce(false);expect(await s.cast()).toMatchObject({ok:false,reason:"profile_conflict"});
  expect(s.wolf.hp).toBe(11);expect(s.callbacks.applyProfile).not.toHaveBeenCalled();
 });
 it("keeps a committed slot spent if the target disappears during the write",async()=>{
  vi.spyOn(Date,"now").mockReturnValue(10000);
  const s=setup();s.db.compareAndSet.mockImplementationOnce(async()=>{s.state.monsters.delete("w");return true;});
  expect(await s.cast()).toMatchObject({ok:true,applied:false,profile:{spells:{spent:[1,0,0]}}});
  expect(s.callbacks.applyProfile).toHaveBeenCalledTimes(1);expect(s.dropLoot).not.toHaveBeenCalled();
 });
 it("prevents repeated effects and shares ordinary recovery",()=>{
  vi.spyOn(Date,"now").mockReturnValue(10000);
  const s=setup();const result=s.combat.prepareWizardAttack("a","w",s.profile(),s.gear,{spellId:"fire_bolt",slot:0,expectedRevision:0},()=>.5);
  if(!result.ok)throw Error(result.reason);
  expect(result.fire()).toBe(true);expect(result.fire()).toBe(false);expect(s.wolf.hp).toBe(5);
  expect(s.combat.prepareWizardAttack("a","w",result.profile,s.gear,{spellId:"fire_bolt",slot:0,expectedRevision:1},()=>.5)).toMatchObject({ok:false,reason:"action_recovering"});
 });
});
