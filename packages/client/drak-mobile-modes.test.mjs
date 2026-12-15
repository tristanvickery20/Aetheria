import test from "node:test";
import assert from "node:assert/strict";
import {initialMobileMode,mobileModeReducer as reduce,mobileBarMode,MOBILE_MODES} from "./src/ui/drakMobileModes.ts";
test("only explicit confirm changes mobile mode",()=>{
 let s=initialMobileMode;
 for(const mode of MOBILE_MODES){
  const before=s.confirmed;
  s=reduce(s,{type:"choose",mode});assert.equal(s.confirmed,before);assert.equal(s.draft,null);
  s=reduce(s,{type:"open"});s=reduce(s,{type:"choose",mode});assert.equal(s.confirmed,before);
  s=reduce(s,{type:"confirm"});assert.deepEqual(s,{confirmed:mode,draft:null});
 }
});
test("cancel and repeated open preserve confirmed state",()=>{
 let s=reduce(initialMobileMode,{type:"open"});s=reduce(s,{type:"choose",mode:"taming"});
 assert.equal(reduce(s,{type:"open"}),s);s=reduce(s,{type:"cancel"});assert.deepEqual(s,initialMobileMode);
 assert.equal(reduce(s,{type:"confirm"}),s);
});
test("new modes reuse existing hotbar projections",()=>{
 for(const mode of MOBILE_MODES)assert.equal(mobileBarMode(mode),mode==="combat"?"combat":"exploration");
});
