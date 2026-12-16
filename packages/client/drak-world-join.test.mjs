import test from "node:test";
import assert from "node:assert/strict";
import {deferWorldJoin} from "./src/deferWorldJoin.ts";
test("discarded StrictMode effect never starts a second world join", async()=>{
 const calls=[];const cancel=deferWorldJoin(()=>calls.push("discarded"));
 cancel();deferWorldJoin(()=>calls.push("current"));
 await Promise.resolve();assert.deepEqual(calls,["current"]);
});
test("normal setup joins once and cleanup before dispatch cancels", async()=>{
 let count=0;const cancel=deferWorldJoin(()=>count++);
 assert.equal(count,0);await Promise.resolve();assert.equal(count,1);
 cancel();const cancelled=deferWorldJoin(()=>count++);cancelled();
 await Promise.resolve();assert.equal(count,1);
});
