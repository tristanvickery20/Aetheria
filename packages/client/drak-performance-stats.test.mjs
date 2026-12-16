import test from "node:test";
import assert from "node:assert/strict";
import {freshFrameSession,recordFrame,recordWindow,formatDuration} from "./src/ui/drakPerformanceStats.ts";
test("partial windows preserve stalls and exact strict threshold",()=>{
 const s=freshFrameSession();for(const dt of [16,250,250.1,800,0,-1,NaN])recordFrame(s,dt);
 assert.equal(s.frames,4);assert.equal(s.stalls250,2);assert.equal(s.maxGapMs,800);assert.equal(s.windows,0);
 assert.equal(s.durationMs,1316.1);assert.equal(formatDuration(901500),"15:01");
});
test("completed window minimum persists across later faster windows",()=>{
 const s=freshFrameSession();recordWindow(s,240,4000);recordWindow(s,119,4000);recordWindow(s,200,4000);assert.equal(s.minFps,29.75);assert.equal(s.windows,3);
});
