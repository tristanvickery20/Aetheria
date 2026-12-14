import {describe,it,expect} from "vitest";
import {selectSceneEntities,drakTerrain} from "@game/shared";
describe("presentation residency",()=>{
 const entity=(id:string,x:number,z=0)=>({id,pos:{x,z}});
 it("mounts nearest first in batches, excludes distant objects, retains selection",()=>{
  const entities=[entity("far",95),entity("c",40),entity("a",2),entity("b",12),entity("target",180)];
  const first=selectSceneEntities(entities,[],0,0,"target",2);
  expect(first.map(e=>e.id)).toEqual(["a","b","target"]);
  const second=selectSceneEntities(entities,first,0,0,"target",2);
  expect(second.map(e=>e.id)).toEqual(["a","b","c","target"]);
  expect(selectSceneEntities(entities,second,0,0,"target",2)).toBe(second);
 });
 it("retains near boundary, removes beyond hysteresis and respects removal",()=>{
  const a=entity("a",61),b=entity("b",60);
  const first=selectSceneEntities([a,b],[],0,0,null);
  a.pos.x=68;b.pos.x=71;
  expect(selectSceneEntities([a,b],first,0,0,null)).toEqual([a]);
  expect(selectSceneEntities([],first,0,0,null)).toEqual([]);
 });
 it("cached lattice height matches the exact terrain triangles even after eviction",()=>{
  const {getHeight,getSmoothHeight,TERRAIN_MESH_STEP:step}=drakTerrain;
  function exact(x:number,z:number){
   const gx=Math.floor(x/step)*step,gz=Math.floor(z/step)*step,tx=(x-gx)/step,tz=(z-gz)/step;
   const a=getHeight(gx,gz),b=getHeight(gx,gz+step),c=getHeight(gx+step,gz+step),d=getHeight(gx+step,gz);
   return tx+tz<=1?a+(d-a)*tx+(b-a)*tz:c+(b-c)*(1-tx)+(d-c)*(1-tz);
  }
  for(let i=0;i<1400;i++){const x=i*8.21-300,z=i*4.19-250;expect(getSmoothHeight(x,z)).toBe(exact(x,z));}
  expect(getSmoothHeight(-20.5,30.5)).toBe(exact(-20.5,30.5));
 });
});
