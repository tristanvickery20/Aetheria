import {describe,it,expect} from "vitest";
import {emptyDrakGear} from "../drakEquipment.js";
import {planDrakPassiveFeed,planDrakWolfStrike,planDrakWolfFeed,advanceDrakWolfAttempt} from "../drakTaming.js";
const actor={id:"owner",alive:true,x:0,z:0}, wolf={id:"wolf",kind:"wolf",alive:true,x:1,z:0};
describe("INT-01 native taming timing",()=>{
 it("does not lose affinity during digestion, loses it when hungry, and drops the claim on waking",()=>{
  const strike=planDrakWolfStrike({actor,target:wolf,attempt:null,now:0,hitDamage:12});
  if(!strike.ok||!strike.attempt)throw Error("strike");
  const first=planDrakWolfFeed({actor,target:wolf,attempt:strike.attempt,gear:{...emptyDrakGear(),bag:{wolf_meat:3}},petsJson:"[]",expectedRevision:0,now:0,newPetId:"p"});
  if(!first.ok||!first.attempt)throw Error("feed");
  expect(advanceDrakWolfAttempt(first.attempt,4000)?.state.progress).toBeCloseTo(first.progress);
  expect(advanceDrakWolfAttempt(first.attempt,8000)!.state.progress).toBeLessThan(first.progress);
  expect(advanceDrakWolfAttempt(first.attempt,40000)).toBeNull();
  const fresh=planDrakWolfStrike({actor:{...actor,id:"other"},target:wolf,attempt:first.attempt,now:40000,hitDamage:2});
  expect(fresh).toMatchObject({ok:true,state:{torpor:2,progress:0,subdued:false}});
 });
 it("keeps a partial chicken attempt exclusive until its original reservation expires",()=>{
  const input={actor,target:{...wolf,kind:"chicken"},gear:{...emptyDrakGear(),bag:{berry:3}},petsJson:"[]",expectedRevision:0,now:0,newPetId:"p"};
  const first=planDrakPassiveFeed({...input,attempt:null});if(!first.ok)throw Error("feed");
  expect(planDrakPassiveFeed({...input,actor:{...actor,id:"other"},attempt:first.attempt,now:59999})).toEqual({ok:false,reason:"busy"});
  expect(planDrakPassiveFeed({...input,actor:{...actor,id:"other"},attempt:first.attempt,now:60000})).toMatchObject({ok:true,progress:1/3});
 });
});
