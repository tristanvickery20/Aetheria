import {describe,it,expect} from "vitest";
import {planDrakBuild,drakBuildTransform,drakEdgeSlot,type BuildPiece,type BuildContext} from "../drakBuilding.js";
const ctx:BuildContext={ownerId:"a",mapId:"field",position:{x:32,z:32},halfExtent:100,ground:()=>0,blocked:()=>false};
function place(cmd:unknown,placed:BuildPiece[]=[],context=ctx):BuildPiece{
 const p=planDrakBuild(cmd,placed,context);if(!p.ok)throw Error(p.reason);
 return {...p.piece,id:"p"+placed.length};
}
describe("single-storey construction snap rules",()=>{
 it("snaps foundations and canonicalizes shared edges",()=>{
  const a=place({kind:"foundation",ix:8,iz:8}),b=place({kind:"foundation",supportId:a.id,edge:"east"},[a]);
  expect(drakBuildTransform(b)).toMatchObject({x:36,z:32,y:0});
  expect(drakEdgeSlot(8,8,"east")).toBe(drakEdgeSlot(9,8,"west"));
  const w=place({kind:"wall",supportId:a.id,edge:"east"},[a,b]);
  expect(drakBuildTransform(w)).toMatchObject({x:34,z:32,yaw:Math.PI/2});
  expect(planDrakBuild({kind:"doorway",supportId:b.id,edge:"west"},[a,b,w],ctx)).toMatchObject({ok:false,reason:"occupied"});
 });
 it("requires doorway for a door and opposite supported walls for roof",()=>{
  const a=place({kind:"foundation",ix:8,iz:8});
  expect(planDrakBuild({kind:"roof",supportId:a.id},[a],ctx)).toMatchObject({ok:false,reason:"support"});
  expect(planDrakBuild({kind:"door",supportId:a.id},[a],ctx)).toMatchObject({ok:false,reason:"support"});
  const d=place({kind:"doorway",supportId:a.id,edge:"north"},[a]);
  const door=place({kind:"door",supportId:d.id},[a,d]);
  const w=place({kind:"wall",supportId:a.id,edge:"south"},[a,d,door]);
  const roof=place({kind:"roof",supportId:a.id},[a,d,door,w]);
  expect(drakBuildTransform(door)).toMatchObject({x:32,z:30,y:0});
  expect(drakBuildTransform(roof)).toMatchObject({x:32,z:32,y:2.6});
 });
 it("rejects village, out-of-bounds, distant, sloped and blocked placements",()=>{
  expect(planDrakBuild({kind:"foundation",ix:0,iz:0},[],ctx)).toMatchObject({ok:false,reason:"bounds"});
  expect(planDrakBuild({kind:"foundation",ix:25,iz:25},[],ctx)).toMatchObject({ok:false,reason:"bounds"});
  expect(planDrakBuild({kind:"foundation",ix:12,iz:12},[],ctx)).toMatchObject({ok:false,reason:"range"});
  expect(planDrakBuild({kind:"foundation",ix:8,iz:8},[],{...ctx,ground:x=>x})).toMatchObject({ok:false,reason:"terrain"});
  expect(planDrakBuild({kind:"foundation",ix:8,iz:8},[],{...ctx,blocked:()=>true})).toMatchObject({ok:false,reason:"blocked"});
  expect(planDrakBuild({kind:"foundation",ix:8,iz:8},[],{...ctx,mapId:"dungeon"})).toMatchObject({ok:false,reason:"map"});
 });
 it("rejects other owners and malformed or duplicate requests",()=>{
  const a=place({kind:"foundation",ix:8,iz:8});
  expect(planDrakBuild({kind:"wall",supportId:a.id,edge:"north"},[a],{...ctx,ownerId:"b"})).toMatchObject({ok:false,reason:"permission"});
  expect(planDrakBuild({kind:"wall",supportId:a.id,edge:"__proto__"},[a],ctx)).toMatchObject({ok:false,reason:"invalid"});
  expect(planDrakBuild({kind:"foundation",ix:8,iz:8},[a],ctx)).toMatchObject({ok:false,reason:"occupied"});
 });
});
