import {describe,it,expect} from "vitest";
import {drakBuildGroundBlocked,drakBuildObstacles,readBuildProjection} from "../drakBuilding.js";
describe("modular structure projection and collision",()=>{
 const base={id:"p",ownerId:"owner",buildKind:"wall",ix:8,iz:8,y:0,edge:"north",supportId:"f",slot:"edge:z:8:7"};
 it("reads only valid modular structures",()=>{
  expect(readBuildProjection({...base,buildKind:"legacy"})).toBeNull();
  expect(readBuildProjection({...base,edge:"bad"})).toBeNull();
  expect(readBuildProjection(base)).toMatchObject({kind:"wall",edge:"north"});
 });
 it("leaves an opening for the doorway and blocks the wall",()=>{
  const wall=readBuildProjection(base)!;
  expect(drakBuildObstacles(wall).some(o=>o.x===32&&o.z===30)).toBe(true);
  expect(drakBuildObstacles({...wall,kind:"doorway"}).some(o=>Math.abs(o.x-32)<.5)).toBe(false);
  expect(drakBuildObstacles({...wall,kind:"door"})).toEqual([]);
 });
 it("protects village plots and authored portal",()=>{
  expect(drakBuildGroundBlocked(14,0,2)).toBe(true);
  expect(drakBuildGroundBlocked(84,-84,2)).toBe(true);
 });
});
