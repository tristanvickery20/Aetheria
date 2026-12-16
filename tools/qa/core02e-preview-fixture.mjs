// Only the two preview-only rechecks run with random chunk population isolated.
// All authored monsters, normal AI, real placement validation, room and database
// stay active. Do not use this bootstrap for production or full gameplay tests.
import assert from "node:assert/strict";
import {Spawn} from "../../packages/server/dist/services/Spawn.js";
assert.equal(process.env.QA_DISPOSABLE,"1");
assert.equal(process.env.DATABASE_URL,"postgresql://drak_ci:drak_ci_ephemeral@127.0.0.1:5432/drak_ci?schema=public");
assert.equal(process.env.REDIS_URL,"redis://127.0.0.1:6379");
assert.equal(process.env.PORT,"2567");
assert.match(process.env.QA_CONSTRUCTION_CASES,/^[12]:preview$/);
assert.equal(typeof Spawn.prototype.tickChunkSpawns,"function");
Spawn.prototype.tickChunkSpawns=function(){};
console.log("[QA fixture] Random chunk population paused only for focused preview tests; authored NPCs/monsters and AI unchanged.");
