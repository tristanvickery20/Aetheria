import {describe,it,expect} from "vitest";
import {createFighterProfile,makeDrakStarterGear,DEFAULT_FIGHTER_STARTER,changeDrakGear,type GearStateV1} from "@game/shared";
import {DrakEncounter} from "../services/DrakEncounter.js";
function setup(rolls:number[]=[0.5,0.5],enemyHp=20){
  let time=1000,i=0;
  const encounter=new DrakEncounter(()=>time,()=>{
    if(i>=rolls.length)throw new Error("unexpected dice roll");
    return rolls[i++];
  });
  const gear=makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)!;
  encounter.addFighter("a","owner-a",createFighterProfile("elf"),gear,{x:0,z:0});
  encounter.addFighter("b","owner-b",createFighterProfile("orc"),gear,{x:0,z:1});
  encounter.addEnemy("enemy",{x:1,z:0},enemyHp,12);
  return {encounter,advance:(ms:number)=>{time+=ms;},attack:(seq:number)=>encounter.resolve("owner-a","a",{seq,ability:"weapon_attack",targetId:"enemy"}),actor:()=>encounter.snapshot().actors[0],enemy:()=>encounter.snapshot().enemies[0]};
}
describe("Drak authoritative encounter",()=>{
  it("uses saved equipment and server profile, not client-supplied damage or rolls",()=>{
    const {encounter,actor,enemy}=setup();
    expect(encounter.resolve("owner-a","a",{seq:1,ability:"weapon_attack",targetId:"enemy",damage:9999,roll:20})).toMatchObject({ok:true,hit:true,damage:7,natural:11,attackTotal:15,targetHp:13});
    expect(enemy().hp).toBe(13);
    expect(actor().economy.action).toBe(7000);
  });
  it("rejects forged ownership and malformed packets",()=>{
    const {encounter,actor}=setup([]);
    expect(encounter.resolve("owner-b","a",{seq:1,ability:"weapon_attack",targetId:"enemy"})).toMatchObject({ok:false,reason:"unauthorized"});
    expect(encounter.resolve("owner-a","a",{seq:1,ability:"unknown"})).toMatchObject({ok:false,reason:"invalid_request"});
    expect(actor().lastSeq).toBe(0);
  });
  it("rejects out-of-range and nonexistent targets without spending actions",()=>{
    const {encounter,attack,actor}=setup([]);
    expect(encounter.resolve("owner-a","a",{seq:1,ability:"weapon_attack",targetId:"missing"})).toMatchObject({ok:false,reason:"invalid_target"});
    encounter.moveActor("a",{x:10,z:0});
    expect(attack(2)).toMatchObject({ok:false,reason:"out_of_range"});
    expect(actor().economy.action).toBe(0);
    expect(actor().cooldowns.weapon_attack).toBe(0);
    expect(attack(2)).toMatchObject({ok:false,reason:"replay"});
  });
  it("misses still consume an action and enforce exact recovery",()=>{
    const {attack,advance,enemy}=setup([0,0.5,0.5]);
    expect(attack(1)).toMatchObject({ok:true,hit:false,damage:0});
    expect(enemy().hp).toBe(20);
    expect(attack(1)).toMatchObject({ok:false,reason:"replay"});
    expect(attack(2)).toMatchObject({ok:false,reason:"cooldown",remainingMs:1000});
    advance(1000);
    expect(attack(3)).toMatchObject({ok:false,reason:"action_recovering",remainingMs:5000});
    advance(4999);
    expect(attack(4)).toMatchObject({ok:false,reason:"action_recovering",remainingMs:1});
    advance(1);
    expect(attack(5)).toMatchObject({ok:true,damage:7});
  });
  it("critical rolls double dice, not modifiers",()=>{
    const {attack}=setup([0.95,0.5,0.5]);
    expect(attack(1)).toMatchObject({ok:true,critical:true,damage:12});
  });
  it("second wind uses bonus action and one charge, not regular action",()=>{
    const {encounter,attack,actor}=setup([0.5,0.5,0.9]);
    attack(1);
    encounter.damageActor("a",8);
    expect(encounter.resolve("owner-a","a",{seq:2,ability:"second_wind"})).toMatchObject({ok:true,healing:8,targetHp:12});
    expect(actor().economy).toEqual({action:7000,bonus:7000,reaction:0});
    expect(actor().secondWind).toBe(0);
    expect(encounter.resolve("owner-a","a",{seq:3,ability:"second_wind"})).toMatchObject({ok:false,reason:"no_charges"});
  });
  it("full-health healing and dead actors spend nothing",()=>{
    const {encounter,actor,attack}=setup([]);
    expect(encounter.resolve("owner-a","a",{seq:1,ability:"second_wind"})).toMatchObject({ok:false,reason:"full_health"});
    expect(actor().secondWind).toBe(1);
    encounter.damageActor("a",100);
    expect(attack(2)).toMatchObject({ok:false,reason:"dead"});
    expect(actor().economy.action).toBe(0);
  });
  it("two players share enemy health and only one killing hit succeeds",()=>{
    const {encounter,attack,enemy}=setup([0.5,0.5,0.5,0.5],10);
    expect(attack(1)).toMatchObject({ok:true,damage:7,killed:false});
    expect(encounter.resolve("owner-b","b",{seq:1,ability:"weapon_attack",targetId:"enemy"})).toMatchObject({ok:true,damage:3,killed:true,targetHp:0});
    expect(enemy().hp).toBe(0);
    expect(encounter.resolve("owner-a","a",{seq:2,ability:"weapon_attack",targetId:"enemy"})).toMatchObject({ok:false,reason:"invalid_target"});
  });
  it("snapshot cannot mutate authoritative state",()=>{
    const {encounter,actor,enemy}=setup([]);
    const snapshot=encounter.snapshot();
    snapshot.actors[0].hp=0;snapshot.enemies[0].hp=0;snapshot.actors[0].pos.x=999;
    expect(actor().hp).toBe(12);expect(actor().pos.x).toBe(0);expect(enemy().hp).toBe(20);
  });
  it("uses greatsword rather than the stale sword/shield creation profile",()=>{
    const {encounter,attack,actor}=setup([0.5,0.5,0.5]);
    const gear=makeDrakStarterGear("fighter","fighter_greatsword")!;
    expect(encounter.updateGear("a",{...gear,revision:1})).toBe(true);
    expect(actor()).toMatchObject({weaponId:"greatsword",ac:16,gearRevision:1});
    expect(attack(1)).toMatchObject({ok:true,damage:10});
    expect(encounter.updateGear("a",{...gear,revision:0})).toBe(false);
  });
  it("enemy attack rolls use current shield AC and enforce cooldown",()=>{
    const {encounter,advance,actor}=setup([.65,.65,.5]);
    const definition={bonus:3,dice:{count:1,sides:6},modifier:1,range:2.5,recoveryMs:6000};
    expect(encounter.enemyAttack("enemy","a",definition)).toMatchObject({attackTotal:17,ac:18,hit:false,damage:0});
    expect(encounter.enemyAttack("enemy","a",definition)).toBeNull();
    const gear=makeDrakStarterGear("fighter",DEFAULT_FIGHTER_STARTER)!;
    const change=changeDrakGear(gear,0,{kind:"unequip",slot:"off_hand"});
    if(!change.ok)throw Error("fixture");
    expect(encounter.updateGear("a",change.state)).toBe(true);
    advance(6000);
    expect(encounter.enemyAttack("enemy","a",definition)).toMatchObject({attackTotal:17,ac:16,hit:true,damage:5});
    expect(actor().hp).toBe(7);
  });
  it("unarmed damage uses flat strength and ranged waits for ammunition integration",()=>{
    const {encounter,attack,advance}=setup([.95]);
    const empty:GearStateV1={version:1,revision:1,bag:{},slots:{},grip:"one"};
    expect(encounter.updateGear("a",empty)).toBe(true);
    expect(attack(1)).toMatchObject({ok:true,critical:true,damage:3});
    advance(6000);
    expect(encounter.updateGear("a",{...makeDrakStarterGear("fighter","fighter_archer")!,revision:2})).toBe(true);
    expect(attack(2)).toMatchObject({ok:false,reason:"unsupported_weapon"});
  });
  it("rejects invalid enemy data and conflicting actor ids",()=>{
    const {encounter}=setup([]);
    expect(()=>encounter.addEnemy("a",{x:0,z:0},1,10)).toThrow();
    expect(()=>encounter.addEnemy("x",{x:NaN,z:0},1,10)).toThrow();
    expect(()=>encounter.addEnemy("x",{x:0,z:0},0,10)).toThrow();
  });
});
