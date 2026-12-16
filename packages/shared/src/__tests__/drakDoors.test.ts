import {describe,it,expect} from "vitest";
import {planDrakDoor,drakBuildObstacles,type BuildPiece} from "../drakBuilding.js";
const door:BuildPiece={id:"d",ownerId:"a",kind:"door",ix:8,iz:8,y:0,edge:"north",slot:"door:z:8:7",doorOpen:true,revision:0};
describe("persistent door state planner",()=>{
 it("closes with collision and reopens without collision",()=>{
  const r=planDrakDoor(door,"a",{x:32,z:32},{open:false,revision:0},()=>false);
  if(!r.ok)throw Error(r.reason);
  expect(r.piece).toMatchObject({doorOpen:false,revision:1});
  expect(drakBuildObstacles(r.piece).length).toBeGreaterThan(0);
  const o=planDrakDoor(r.piece,"a",{x:32,z:32},{open:true,revision:1},()=>false);
  if(!o.ok)throw Error(o.reason);
  expect(drakBuildObstacles(o.piece)).toEqual([]);
  expect(planDrakDoor(r.piece,"a",{x:32,z:32},{open:true,revision:0},()=>false)).toMatchObject({ok:false,reason:"stale"});
 });
 it("rejects other owners, distance and blocked doorway",()=>{
  expect(planDrakDoor(door,"b",{x:32,z:32},{open:false,revision:0},()=>false)).toMatchObject({ok:false,reason:"permission"});
  expect(planDrakDoor(door,"a",{x:0,z:0},{open:false,revision:0},()=>false)).toMatchObject({ok:false,reason:"range"});
  expect(planDrakDoor(door,"a",{x:32,z:32},{open:false,revision:0},()=>true)).toMatchObject({ok:false,reason:"blocked"});
 });
});
