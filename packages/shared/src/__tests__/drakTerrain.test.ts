import {describe,it,expect} from "vitest";
import * as terrain from "../drakTerrain.js";
describe("rendered terrain surface",()=>{
 it("matches the actual indexed mesh triangles at interior points and vertices",()=>{
  const step=terrain.TERRAIN_MESH_STEP;
  let unequal=0;
  for(let x=-80;x<80;x+=step)for(let z=-80;z<80;z+=step){
   const a=terrain.getHeight(x,z),b=terrain.getHeight(x,z+step),c=terrain.getHeight(x+step,z+step),d=terrain.getHeight(x+step,z);
   const h1=terrain.getSmoothHeight(x+step*.2,z+step*.3);
   const h2=terrain.getSmoothHeight(x+step*.8,z+step*.7);
   expect(h1).toBeCloseTo(a*.5+d*.2+b*.3,9);
   expect(h2).toBeCloseTo(c*.5+b*.2+d*.3,9);
   expect(terrain.getSmoothHeight(x,z)).toBeCloseTo(a,9);
   if(Math.abs(h1-terrain.getHeight(x+step*.2,z+step*.3))>.1)unequal++;
  }
  // Reproduces the previous discrete-height mismatch, rather than testing a flat fixture.
  expect(unequal).toBeGreaterThan(0);
 });
 it("keeps height continuous at chunk seams and uses flat non-field ground",()=>{
  for(let z=-60;z<60;z+=3)expect(Math.abs(terrain.getSmoothHeight(32-.0001,z)-terrain.getSmoothHeight(32+.0001,z))).toBeLessThan(.005);
  expect(terrain.groundHeight("dungeon",30,30)).toBe(0);
 });
 it("retains deterministic obstacle positions across clients",()=>{
  expect(terrain.chunkObstacles(2,-1)).toEqual(terrain.chunkObstacles(2,-1));
  const decor=terrain.getChunkDecor(2,-1);
  expect(terrain.chunkObstacles(2,-1).length).toBe(decor.trees.length+decor.rocks.length);
 });
});
