import {describe,it,expect} from "vitest";
import {emptyDrakGear} from "../drakEquipment.js";
import {planDrakWolfStrike,planDrakWolfFeed,advanceDrakWolfAttempt,hurtDrakWolfAttempt,type DrakWolfAttempt} from "../drakTaming.js";
const actor={id:"owner",alive:true,x:0,z:0},target={id:"wolf-1",kind:"wolf",alive:true,x:1,z:0};
const strike=(attempt:DrakWolfAttempt|null,now:number,hitDamage:number)=>planDrakWolfStrike({actor,target,attempt,now,hitDamage});
function knockout(){
 const a=strike(null,0,7);if(!a.ok)throw Error("first strike");
 expect(a.state?.subdued).toBe(false);
 const b=strike(a.attempt,1250,7);if(!b.ok||!b.attempt)throw Error("second strike");
 expect(b.state?.subdued).toBe(true);return b.attempt;
}
const input=(attempt:DrakWolfAttempt|null)=>({actor,target,attempt,gear:{...emptyDrakGear(),bag:{wolf_meat:5}},petsJson:"[]",expectedRevision:0,now:1250,newPetId:"wolf-pet"});
describe("Drak wolf knockout adapter",()=>{
 it("uses accepted hit damage as torpor, drains between strikes and never reserves on a miss",()=>{
   expect(strike(null,0,0)).toEqual({ok:true,attempt:null,state:null});
   const a=strike(null,0,7);if(!a.ok||!a.attempt)throw Error("strike");
   expect(a.state?.torpor).toBe(7);
   expect(advanceDrakWolfAttempt(a.attempt,1250)?.state.torpor).toBeCloseTo(6.625);
   expect(strike(a.attempt,1250,7)).toMatchObject({ok:true,state:{subdued:true,torpor:12}});
   expect(planDrakWolfStrike({actor:{...actor,id:"other"},target,attempt:a.attempt,now:1250,hitDamage:7})).toEqual({ok:false,reason:"busy"});
   expect(strike(null,0,-1)).toEqual({ok:false,reason:"invalid"});
 });
 it("only feeds a subdued owned wolf; consumes three real rations and preserves preferred weapon",()=>{
   const a=knockout(),f=input(a);f.gear={...f.gear,preferredWeapon:"longsword"} as typeof f.gear;
   expect(planDrakWolfFeed(input(null))).toEqual({ok:false,reason:"awake"});
   expect(planDrakWolfFeed({...f,actor:{...actor,id:"other"}})).toEqual({ok:false,reason:"busy"});
   const first=planDrakWolfFeed(f);if(!first.ok)throw Error("first feed");
   expect(first.gear.bag.wolf_meat).toBe(4);expect(f.gear.bag.wolf_meat).toBe(5);
   expect(planDrakWolfFeed({...f,gear:first.gear,attempt:first.attempt,expectedRevision:1,now:1300})).toEqual({ok:false,reason:"digesting"});
   expect(planDrakWolfFeed({...f,gear:first.gear,attempt:first.attempt})).toEqual({ok:false,reason:"stale"});
   const second=planDrakWolfFeed({...f,gear:first.gear,attempt:first.attempt,expectedRevision:1,now:6250});if(!second.ok)throw Error("second feed");
   const third=planDrakWolfFeed({...f,gear:second.gear,attempt:second.attempt,expectedRevision:2,now:11250});if(!third.ok)throw Error("third feed");
   expect(third.pet).toMatchObject({id:"wolf-pet",kind:"wolf",rare:false});
   expect(third.gear.bag.wolf_meat).toBe(2);expect(third.gear.preferredWeapon).toBe("longsword");
   expect(third.gear.revision).toBe(3);expect(third.attempt).toBeNull();
   expect(JSON.parse(third.petsJson)).toEqual([third.pet]);
 });
 it("waking loses affinity and food cannot be consumed afterward",()=>{
   const a=knockout(),f=input(a),first=planDrakWolfFeed(f);if(!first.ok||!first.attempt)throw Error("feed");
   expect(advanceDrakWolfAttempt(first.attempt,50000)).toBeNull();
   expect(planDrakWolfFeed({...f,gear:first.gear,attempt:first.attempt,expectedRevision:1,now:50000})).toEqual({ok:false,reason:"awake"});
 });
 it("damage while subdued costs effectiveness; missed or failed feeds never spend food",()=>{
   const a=knockout(),damaged=hurtDrakWolfAttempt(a,1250,.25);
   expect(damaged?.state.effectiveness).toBeCloseTo(1/1.5);
   const f=input(a);
   expect(planDrakWolfFeed({...f,gear:emptyDrakGear()})).toEqual({ok:false,reason:"food"});
   expect(planDrakWolfFeed({...f,target:{...target,x:10}})).toEqual({ok:false,reason:"range"});
   expect(planDrakWolfFeed({...f,target:{...target,alive:false}})).toEqual({ok:false,reason:"ineligible"});
   expect(f.gear.bag.wolf_meat).toBe(5);
 });
});
