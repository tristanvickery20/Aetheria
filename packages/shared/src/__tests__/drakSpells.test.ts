import {describe,it,expect,vi} from "vitest";
import {fullCasterSlots,readSpellResources,restoreFullCasterSlots,planSpellCast,concentrationAfterDamage,type SpellResources,type SpellCaster,type SpellTarget,type SpellCastContext} from "../drakSpells.js";
import {makeDrakStarterGear} from "../drakStarterGear.js";
const wizard=(level=1):SpellCaster=>({classId:"wizard",level,scores:{str:8,dex:13,con:14,int:15,wis:12,cha:10},gear:makeDrakStarterGear("wizard","wizard_staff")!});
const cleric=(level=1):SpellCaster=>({classId:"cleric",level,scores:{str:13,dex:10,con:14,int:8,wis:15,cha:12},gear:makeDrakStarterGear("cleric","cleric_mace")!});
const resources:SpellResources={version:1,revision:0,spent:[0,0,0],known:["fire_bolt","acid_splash","magic_missile"],prepared:["magic_missile"]};
const divine:SpellResources={version:1,revision:0,spent:[0,0,0],known:["sacred_flame","cure_wounds"],prepared:["cure_wounds"]};
const target:SpellTarget={relation:"enemy",hp:100,maxHp:100,ac:12,saveModifier:2,affinity:"normal"};
const ctx:SpellCastContext={now:1000,actionReadyAt:0,casterAlive:true,incapacitated:false,resting:false,distance:4,lineOfSight:true,attackMode:"normal",saveMode:"normal"};
const cast=(id:string,slot=0,revision=0)=>({spellId:id,slot,expectedRevision:revision});
describe("Drak spell foundation",()=>{
 it("uses full caster slots and retains spent slots across short rest",()=>{
  expect([1,2,3,4,5].map(fullCasterSlots)).toEqual([[2,0,0],[3,0,0],[4,2,0],[4,3,0],[4,3,2]]);
  const spent={...resources,spent:[2,1,0] as const};
  expect(restoreFullCasterSlots(wizard(3),spent,"short")).toEqual(spent);
  expect(restoreFullCasterSlots(wizard(3),spent,"long")).toMatchObject({revision:1,spent:[0,0,0]});
  expect(readSpellResources(wizard(),spent)).toBeNull();
 });
 it("rejects cross-class knowledge, duplicates, unlearned preparations and corrupt slot usage",()=>{
  expect(readSpellResources(wizard(),{...resources,known:["cure_wounds"]})).toBeNull();
  expect(readSpellResources(wizard(),{...resources,known:["fire_bolt","fire_bolt"]})).toBeNull();
  expect(readSpellResources(wizard(),{...resources,prepared:["fire_bolt"]})).toBeNull();
  expect(readSpellResources(wizard(),{...resources,spent:[3,0,0]})).toBeNull();
  for(const invalid of ["__proto__","constructor","not_a_spell",null,7,{}]){
   expect(readSpellResources(wizard(),{...resources,known:[invalid]})).toBeNull();
   expect(readSpellResources(wizard(),{...resources,prepared:[invalid]})).toBeNull();
  }
  expect(readSpellResources(wizard(),resources)).toEqual(resources);
 });
 it("casts a cantrip without spending slots, scales dice at level five, and respects a natural one",()=>{
  const a=planSpellCast(wizard(5),resources,cast("fire_bolt"),target,ctx,()=>.5);
  expect(a).toMatchObject({ok:true,damage:12,roll:{natural:11,total:16},resources:{revision:1,spent:[0,0,0]},actionReadyAt:2250});
  expect(planSpellCast(wizard(),resources,cast("fire_bolt"),target,ctx,()=>0)).toMatchObject({ok:true,damage:0,resources:{revision:1}});
  expect(planSpellCast(wizard(),resources,cast("fire_bolt"),target,ctx,()=>.99)).toMatchObject({ok:true,damage:20,roll:{critical:true}});
 });
 it("resolves target saving throws and resistance without attack-roll crits",()=>{
  expect(planSpellCast(wizard(),resources,cast("acid_splash"),target,ctx,()=>.99)).toMatchObject({ok:true,damage:0,roll:{success:true,critical:false}});
  expect(planSpellCast(wizard(5),resources,cast("acid_splash"),{...target,affinity:"resistant"},ctx,()=>0)).toMatchObject({ok:true,damage:1,roll:{success:false,dc:13}});
 });
 it("consumes a slot once, upcasts missiles and rejects stale revision or unavailable tiers",()=>{
  const a=planSpellCast(wizard(3),resources,cast("magic_missile",2),target,ctx,()=>.5);
  expect(a).toMatchObject({ok:true,damage:16,roll:null,resources:{revision:1,spent:[0,1,0]}});
  if(!a.ok)throw Error("expected success");
  expect(planSpellCast(wizard(3),a.resources,cast("magic_missile",2),target,ctx,()=>.5)).toMatchObject({ok:false,reason:"stale_revision"});
  expect(planSpellCast(wizard(),resources,cast("magic_missile",2),target,ctx,()=>.5)).toMatchObject({ok:false,reason:"no_spell_slot"});
 });
 it("rejects invalid casts before RNG or slot expenditure",()=>{
  const rng=vi.fn(()=>.5);
  const variants=[{...ctx,lineOfSight:false},{...ctx,distance:100},{...ctx,actionReadyAt:1001},{...ctx,incapacitated:true},{...ctx,resting:true},{...ctx,casterAlive:false}];
  for(const v of variants)expect(planSpellCast(wizard(),resources,cast("magic_missile",1),target,v,rng).ok).toBe(false);
  expect(planSpellCast(wizard(),{...resources,prepared:[]},cast("magic_missile",1),target,ctx,rng)).toMatchObject({ok:false,reason:"not_prepared"});
  expect(planSpellCast(wizard(),resources,cast("fire_bolt"),{...target,relation:"ally"},ctx,rng)).toMatchObject({ok:false,reason:"invalid_target"});
  const untrained=wizard();untrained.gear.slots.chest="chain_mail";
  expect(planSpellCast(untrained,resources,cast("fire_bolt"),target,ctx,rng)).toMatchObject({ok:false,reason:"untrained_armor"});
  expect(rng).not.toHaveBeenCalled();expect(resources.spent).toEqual([0,0,0]);
 });
 it("heals only living allies within touch range without exceeding max HP",()=>{
  const p=cleric();delete p.gear.slots.main_hand;
  const ally={...target,relation:"ally" as const,hp:8,maxHp:10};
  expect(planSpellCast(p,divine,cast("cure_wounds",1),ally,{...ctx,distance:2},()=>.5)).toMatchObject({ok:true,healing:2,targetHp:10,resources:{spent:[1,0,0]}});
  expect(planSpellCast(p,divine,cast("cure_wounds",1),{...ally,hp:0},{...ctx,distance:2},()=>.5)).toMatchObject({ok:false,reason:"invalid_target"});
  expect(planSpellCast(p,divine,cast("cure_wounds",1),ally,ctx,()=>.5)).toMatchObject({ok:false,reason:"out_of_range"});
 });
 it("checks concentration at DC 10 or half damage, expires and skips zero damage",()=>{
  const active={effectId:"server-effect",until:2000};
  expect(concentrationAfterDamage(active,1000,8,2,()=>.5)).toMatchObject({concentration:active,roll:{dc:10,success:true}});
  expect(concentrationAfterDamage(active,1000,26,2,()=>0)).toMatchObject({concentration:null,roll:{dc:13,success:false}});
  expect(concentrationAfterDamage(active,2000,8,2,()=>.5).concentration).toBeNull();
  expect(concentrationAfterDamage(active,1000,0,2,()=>{throw Error("no roll")}).concentration).toEqual(active);
 });
});
