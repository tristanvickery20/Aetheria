import { describe, expect, it } from "vitest";
import { createThreatTable } from "../vendor/jgengine/threat.js";
import { collectEngagedPlayers, selectThreatTarget, spreadHealingThreat, TAUNT_FORCE_SECONDS, type EngagedEnemy } from "../vendor/claudecraft/combatThreatPolicy.js";

describe("ClaudeCraft combat policy on the existing donor threat table", () => {
  it("requires strictly greater than 110% melee or 130% ranged", () => {
    const table = createThreatTable(); table.set("tank",100); table.set("melee",110); table.set("ranged",130);
    const candidates = [{id:"tank",inMelee:true},{id:"melee",inMelee:true},{id:"ranged",inMelee:false}];
    expect(selectThreatTarget(table,"tank",candidates)).toBe("tank");
    table.set("melee",111); expect(selectThreatTarget(table,"tank",candidates)).toBe("melee");
    table.set("ranged",131); expect(selectThreatTarget(table,"tank",candidates)).toBe("ranged");
  });
  it("respects a valid forced target and ignores invalid ones", () => {
    const table=createThreatTable();table.set("tank",100);table.set("damage",200);table.taunt("tank",TAUNT_FORCE_SECONDS);
    const a=[{id:"tank",inMelee:true},{id:"damage",inMelee:true}];
    expect(selectThreatTarget(table,"damage",a)).toBe("tank");
    expect(selectThreatTarget(table,"damage",[a[1]!])).toBe("damage");
    table.decay(3);table.add("damage",100);
    expect(selectThreatTarget(table,"tank",a)).toBe("damage");
  });
  it("splits effective healing threat across unique enemies", () => {
    const a=createThreatTable(), b=createThreatTable();
    expect(spreadHealingThreat("healer",100,[a,b,a])).toBe(25);
    expect(a.threatOf("healer")).toBe(25);expect(b.threatOf("healer")).toBe(25);
    expect(spreadHealingThreat("healer",0,[a,b])).toBe(0);
  });
  it("holds tank, healer and pet owner, excludes departed attackers and clears immediately on defeat", () => {
    const threat=createThreatTable();for(const id of ["tank","healer","pet","departed"])threat.set(id,1);
    const foe:EngagedEnemy={hostile:true,alive:true,evading:false,engaged:true,threat,currentTarget:"tank"};
    const ctx={playerBehind:(id:string)=>id==="pet"?"owner":id,remainsInFight:(_e:EngagedEnemy,id:string)=>id!=="departed"};
    expect([...collectEngagedPlayers([foe],ctx)].sort()).toEqual(["healer","owner","tank"]);
    expect(collectEngagedPlayers([{...foe,alive:false}],ctx).size).toBe(0);
    expect(collectEngagedPlayers([{...foe,evading:true}],ctx).size).toBe(0);
  });
  it("supports eligible boss party members without flagging unrelated players", () => {
    const threat=createThreatTable();threat.set("tank",5);
    const foe={hostile:true,alive:true,evading:false,engaged:true,threat,currentTarget:"tank"};
    expect([...collectEngagedPlayers([foe],{playerBehind:id=>id,remainsInFight:()=>true,encounterParty:()=>["support"]})]).toEqual(["tank","support"]);
  });
});
