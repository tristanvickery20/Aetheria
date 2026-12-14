// CI-only starting fixture; never import from the production entrypoint.
import assert from "node:assert/strict";
import {MAPS} from "@game/shared";
assert.equal(process.env.DRAK_CI_SMOKE,"1");
assert.equal(process.env.NODE_ENV,"production");
assert.ok(process.env.DATABASE_URL?.includes("127.0.0.1:5432/drak_ci?"));
assert.equal(process.env.PORT,"2567");
assert.ok(process.env.DRAK_PREVIEW_INVITE);
// Real chicken spawned in village clearing rather than beside slimes.
// Ordinary dynamic population, combat, movement, inventory, persistence
// and room handlers remain active. No success outcome is mocked.
const animal=process.env.DRAK_TAME_FIXTURE??"chicken";
assert.ok(animal==="chicken"||animal==="wolf");
MAPS.field.spawns.splice(0,MAPS.field.spawns.length,{kind:animal,x:0,z:0});
await import("./dist/index.js");
