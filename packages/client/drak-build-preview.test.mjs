import test from "node:test";
import assert from "node:assert/strict";
import {createBuildPreviewPublisher,getBuildPreview,subscribeBuildPreview} from "./src/scene/drakBuildPreview.ts";

const first={ownerId:"builder",kind:"foundation",ix:8,iz:8,y:0,slot:"8:8"};
test("aim changes replace the ghost once; identical updates are silent; cancel clears",()=>{
 const publisher=createBuildPreviewPublisher(),events=[];
 const off=subscribeBuildPreview(()=>events.push(getBuildPreview()));
 try{
  publisher.publish(first);
  publisher.publish({...first});
  const next={...first,ix:9,slot:"9:8"};
  publisher.publish(next,false);
  assert.deepEqual(events,[{piece:first,valid:true},{piece:next,valid:false}]);
  publisher.publish(null);
  publisher.clear();
  assert.equal(events.length,3);
  assert.equal(events[2],null);
 }finally{publisher.clear();off();}
});
test("retired panel cannot erase a newer panel's ghost",()=>{
 const old=createBuildPreviewPublisher(),next=createBuildPreviewPublisher();
 try{
  old.publish(first);
  next.publish({...first});
  old.clear();
  old.publish(null);
  assert.deepEqual(getBuildPreview(),{piece:first,valid:true});
  next.clear();
  assert.equal(getBuildPreview(),null);
 }finally{old.clear();next.clear();}
});
