import {describe,it,expect} from "vitest";
import {attemptLost} from "../vendor/claudecraft/attemptWipe.js";
import {dungeonRunProgress,dungeonRunComplete,dungeonGateState,dungeonReentryPoint,freshBossSeal,advanceBossSeal,type DungeonClaimView} from "../vendor/claudecraft/dungeonProgress.js";
const rows=[{id:"hydra",bodyIds:["a","b"]},{id:"warden",bodyIds:["c"],finaleId:"finale"}];
const make=(id:string,dead:string[],engaged=false):DungeonClaimView=>({claimId:id,engaged,bodies:new Map(["a","b","c"].map(k=>[k,{dead:dead.includes(k)}]).concat(dead.includes("finale")?[["finale",{dead:true}]]:[]) as [string,{dead:boolean}][])});
describe("Claim-local dungeon progression",()=>{
  it("requires all bodies and a real finale; does not latch or leak between claims",()=>{
    expect(dungeonRunProgress(make("one",["a","c"]),rows)).toEqual([{id:"hydra",defeated:false},{id:"warden",defeated:false}]);
    expect(dungeonRunComplete(make("one",["a","b","c","finale"]),rows)).toBe(true);
    expect(dungeonRunComplete(make("two",[]),rows)).toBe(false);
    expect(dungeonRunProgress(make("one",["a","c","finale"]),rows)[0]?.defeated).toBe(false);
  });
  it("requires a nonempty roster and fails closed on missing body",()=>{
    expect(dungeonRunComplete(make("one",[]),[])).toBe(false);
    expect(dungeonRunComplete(make("one",[]),[{id:"x",bodyIds:[]}])).toBe(false);
    expect(dungeonGateState(make("one",[]),{requiresBodies:["unknown"]})).toBe("closed");
  });
  it("opens progression gates and seals fighting bosses only after delay or doorway approach",()=>{
    const gate={requiresBodies:["a","b"],sealsForBoss:"c"};
    const view=make("one",["a","b"]);
    const fighting={fighting:true,evading:false,inside:true,atDoorway:false};
    let seal=advanceBossSeal(freshBossSeal(),0,fighting);
    expect(dungeonGateState(view,gate,seal)).toBe("open");
    seal=advanceBossSeal(seal,10,{...fighting,inside:false});expect(seal.landed).toBe(false);
    seal=advanceBossSeal(seal,11,fighting);expect(dungeonGateState(view,gate,seal)).toBe("sealed");
    seal=advanceBossSeal(seal,12,{...fighting,fighting:false,evading:true});expect(seal.landed).toBe(true);
    seal=advanceBossSeal(seal,13,{...fighting,fighting:false});expect(seal.landed).toBe(false);
    expect(advanceBossSeal(freshBossSeal(),0,{...fighting,atDoorway:true}).landed).toBe(true);
    expect(dungeonGateState(make("one",["a"]),gate,seal)).toBe("closed");
  });
  it("cancels a pending seal if the boss disengages",()=>{
    const fighting={fighting:true,evading:false,inside:true,atDoorway:false};
    let s=advanceBossSeal(freshBossSeal(),1,fighting);
    s=advanceBossSeal(s,5,{...fighting,fighting:false,evading:true});expect(s.startedAt).toBeNull();
    expect(advanceBossSeal(s,20,fighting).landed).toBe(false);
  });
  it("uses latest safe checkpoint only for a corpse belonging to the same idle claim",()=>{
    const claim=make("one",["a","b","c","finale"]);
    const player={dead:true,ghost:true,corpseClaimId:"one"};
    const cps=[{position:"hall",bosses:["hydra"],gates:["g1"]},{position:"vault",bosses:["warden"],gates:["g2"]}];
    const re=(c:DungeonClaimView,p:typeof player,safe:(p:string)=>boolean,gate:(id:string)=>"open"|"closed"=()=>"open")=>dungeonReentryPoint(c,p,"entrance",cps,rows,gate,safe);
    expect(re(claim,player,()=>true)).toBe("vault");
    expect(re(claim,player,p=>p!=="vault")).toBe("hall");
    expect(re(claim,player,()=>true,id=>id==="g2"?"closed":"open")).toBe("hall");
    expect(re(claim,{...player,corpseClaimId:"two"},()=>true)).toBe("entrance");
    expect(re({...claim,engaged:true},player,()=>true)).toBe("entrance");
  });
  it("a late entrant cannot prevent a wipe of the actual attempt roster",()=>{
    expect(attemptLost(["tank","healer"],[{id:"tank",dead:true},{id:"late",dead:false}])).toBe(true);
    expect(attemptLost(["tank"],[{id:"tank",dead:false}])).toBe(false);
    expect(attemptLost(undefined,[])).toBe(false);
  });
});
