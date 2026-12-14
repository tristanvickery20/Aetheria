import {describe,it,expect} from "vitest";
import {emptyDrakGear} from "../drakEquipment.js";
import {planDrakPassiveFeed,type DrakTameAttempt} from "../drakTaming.js";
const actor={id:"owner",alive:true,x:0,z:0};
const target={id:"chicken_spawn_1",kind:"chicken",alive:true,x:1,z:0};
const fresh=()=>({actor,target,gear:{...emptyDrakGear(),bag:{berry:5}},petsJson:"[]",attempt:null as DrakTameAttempt|null,expectedRevision:0,now:0,newPetId:"new_pet"});
describe("Drak passive taming adapter",()=>{
 it("consumes three real berries, retains one pet in existing roster, and does not mutate original gear",()=>{
   const input=fresh();const a=planDrakPassiveFeed(input);
   expect(a.ok).toBe(true);if(!a.ok)throw Error("feed");
   expect(a.progress).toBeCloseTo(1/3);expect(input.gear.bag.berry).toBe(5);
   const b=planDrakPassiveFeed({...input,gear:a.gear,attempt:a.attempt,expectedRevision:1,now:5000});
   expect(b.ok).toBe(true);if(!b.ok)throw Error("feed");
   const c=planDrakPassiveFeed({...input,gear:b.gear,attempt:b.attempt,expectedRevision:2,now:10000});
   expect(c.ok).toBe(true);if(!c.ok)throw Error("feed");
   expect(c.gear.bag.berry).toBe(2);expect(c.gear.revision).toBe(3);expect(c.attempt).toBeNull();
   expect(JSON.parse(c.petsJson)).toEqual([c.pet]);expect(c.pet).toMatchObject({id:"new_pet",kind:"chicken",rare:false});
 });
 it("rejects rapid, stale, out of range, wrong species, dead, empty bag and competing feeds",()=>{
   const input=fresh();const a=planDrakPassiveFeed(input);if(!a.ok)throw Error("feed");
   expect(planDrakPassiveFeed({...input,gear:a.gear,attempt:a.attempt,expectedRevision:1,now:100})).toEqual({ok:false,reason:"digesting"});
   expect(planDrakPassiveFeed({...input,gear:a.gear})).toEqual({ok:false,reason:"stale"});
   expect(planDrakPassiveFeed({...input,actor:{...actor,id:"other"},attempt:a.attempt,now:5000})).toEqual({ok:false,reason:"busy"});
   expect(planDrakPassiveFeed({...input,target:{...target,x:10}})).toEqual({ok:false,reason:"range"});
   expect(planDrakPassiveFeed({...input,target:{...target,kind:"wolf"}})).toEqual({ok:false,reason:"ineligible"});
   expect(planDrakPassiveFeed({...input,target:{...target,alive:false}})).toEqual({ok:false,reason:"ineligible"});
   expect(planDrakPassiveFeed({...input,gear:emptyDrakGear()})).toEqual({ok:false,reason:"food"});
 });
 it("expires reservations without granting another owner's progress",()=>{
   const input=fresh();const a=planDrakPassiveFeed(input);if(!a.ok)throw Error("feed");
   const b=planDrakPassiveFeed({...input,actor:{...actor,id:"other"},attempt:a.attempt,now:60000});
   expect(b.ok).toBe(true);if(!b.ok)throw Error("feed");
   expect(b.progress).toBeCloseTo(1/3);expect(b.attempt?.ownerId).toBe("other");
 });
 it("fails closed on malformed/full existing rosters and does not rewrite unknown fields",()=>{
   const input=fresh();
   expect(planDrakPassiveFeed({...input,petsJson:"broken"})).toEqual({ok:false,reason:"invalid"});
   expect(planDrakPassiveFeed({...input,petsJson:JSON.stringify(Array.from({length:8},(_,i)=>({id:"p"+i,kind:"pig"})))})).toEqual({ok:false,reason:"full"});
   const petsJson='[{"id":"old","kind":"pig","custom":123}]';
   const a=planDrakPassiveFeed({...input,petsJson});if(!a.ok)throw Error("feed");expect(a.petsJson).toBe(petsJson);
 });
});
