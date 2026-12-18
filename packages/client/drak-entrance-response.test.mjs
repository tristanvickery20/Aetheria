import {test} from "node:test";
import assert from "node:assert/strict";
import {readEntranceResponse} from "./src/ui/entranceResponse.ts";
test("valid authoritative JSON preserved",async()=>assert.deepEqual(await readEntranceResponse(new Response('{"token":"test","username":"tester","characters":[]}')), {token:"test",username:"tester",characters:[]}));
test("invalid credentials retain server explanation",async()=>assert.rejects(readEntranceResponse(new Response('{"error":"invalid credentials"}',{status:401})),/invalid credentials/));
test("startup and upstream errors actionable",async()=>{for (const status of [502,503,504]) await assert.rejects(readEntranceResponse(new Response("<html>Startup</html>",{status})),/temporarily unavailable/);});
test("non-json, null and array never leak parser error or become sessions",async()=>{for (const body of ["<html>Starting</html>","null","[]"]) await assert.rejects(readEntranceResponse(new Response(body)),/unexpected response/);});
test("rate-limit json without explanation yields retry guidance",async()=>assert.rejects(readEntranceResponse(new Response('{}',{status:429})),/Too many attempts/));
