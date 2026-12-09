// Drak baseline: real local server + two independent Colyseus clients.
// Run only against the disposable CI database and server on localhost.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { Client } from "colyseus.js";

const HTTP = "http://127.0.0.1:2567";
const WS = "ws://127.0.0.1:2567";
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const tag = randomBytes(4).toString("hex");
const password = "TestA9" + randomBytes(12).toString("hex");
const rooms = new Set();

async function waitFor(label, predicate, timeout = 12000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const value = predicate();
    if (value) return value;
    await sleep(100);
  }
  throw new Error("Timed out: " + label);
}

async function post(path, body, token) {
  const response = await fetch(HTTP + path, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error(path + " returned HTTP " + response.status);
  return response.json();
}

async function account(suffix) {
  const name = "ci_" + tag + suffix;
  const registered = await post("/api/auth/register", { username: name, password, inviteCode: process.env.DRAK_PREVIEW_INVITE });
  assert.ok(registered.token, "registration token missing");
  const isFighter=suffix==="a";
  if(isFighter){
    await assert.rejects(post("/api/auth/characters",{name,job:"fighter",appearance:{race:"invalid"}},registered.token),/HTTP 400/);
    await assert.rejects(post("/api/auth/characters",{name,job:"warlock",appearance:{race:"elf"}},registered.token),/HTTP 400/);
  }
  const created = await post("/api/auth/characters", isFighter?{name,job:"fighter",appearance:{race:"elf"},drakProfile:{scores:{str:999},level:5}}:{name}, registered.token);
  if(isFighter){
    assert.equal(created.character.job,"fighter");
    assert.equal(JSON.parse(created.character.appearance).race,"elf");
    assert.equal(created.character.drakProfile.version,1);
    assert.equal(created.character.drakProfile.scores.str,15);
    assert.equal(created.character.drakProfile.level,1);
  }
  assert.ok(created.character?.id, "character creation failed");
  const loggedIn = await post("/api/auth/login", { username: name, password });
  assert.ok(loggedIn.token, "login token missing");
  assert.ok(loggedIn.characters?.some(c => c.id === created.character.id), "saved character missing from login");
  assert.deepEqual(loggedIn.characters.find(c=>c.id===created.character.id).drakProfile,created.character.drakProfile);
  if(!isFighter) assert.equal(created.character.drakProfile,null);
  let token = loggedIn.token;
  if (process.env.DRAK_PREVIEW_INVITE) {
    assert.ok(loggedIn.refreshToken, "refresh token missing");
    const renewed = await post("/api/auth/refresh", { refreshToken: loggedIn.refreshToken });
    assert.ok(renewed.token && renewed.refreshToken, "refresh rotation failed");
    await assert.rejects(post("/api/auth/refresh", { refreshToken: loggedIn.refreshToken }), /HTTP 401/);
    token = renewed.token;
  }
  return { name, token, characterId: created.character.id };
}
async function connect(account, roomId) {
  const client = new Client(WS);
  const opts = { token: account.token, characterId: account.characterId, mapId: "field" };
  const room = roomId ? await client.joinById(roomId, opts) : await client.joinOrCreate("world", opts);
  rooms.add(room);
  await waitFor("own player state", () => room.state?.players?.get(room.sessionId));
  return room;
}
function position(room, sid = room.sessionId) {
  const p = room.state?.players?.get(sid)?.pos;
  return p && Number.isFinite(p.x) && Number.isFinite(p.z) ? { x: p.x, z: p.z } : null;
}
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

async function main() {
  assert.equal(process.env.DRAK_CI_SMOKE, "1", "Requires disposable CI environment");
  if (process.env.DRAK_PREVIEW_INVITE) {
    await assert.rejects(post("/api/auth/register", { username: "ci_" + tag + "denied", password, inviteCode: "invalid" }), /HTTP 403/);
    console.log("[PASS] private registration rejects invalid invite");
  }
  const a = await account("a");
  const b = await account("b");
  console.log("[PASS] two registrations, character creation and login");
  const first = await connect(a);
  const second = await connect(b, first.roomId);
  assert.equal(first.roomId, second.roomId);
  await waitFor("mutual player visibility", () =>
    first.state.players.get(second.sessionId)?.name === b.name &&
    second.state.players.get(first.sessionId)?.name === a.name);
  assert.equal(first.state.players.get(first.sessionId).job,"fighter");
  assert.equal(JSON.parse(second.state.players.get(first.sessionId).appearance).race,"elf");
  console.log("[PASS] valid Fighter/race creation, rejected locked class and invalid race, identity synchronized");
  await waitFor("shared monster state", () => {
    const ids = Array.from(first.state.monsters.keys());
    return ids.length > 0 && ids.some(id => second.state.monsters.has(id));
  });
  console.log("[PASS] two independent clients in same room with shared players and monsters");

  const start = await waitFor("initial position", () => position(first));
  let seq = 0;
  let moved = false;
  for (const [mx, mz] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    for (let i = 0; i < 10; i++) {
      first.send("input", { mx, mz, rotY: 0, seq: ++seq });
      await sleep(100);
    }
    first.send("input", { mx: 0, mz: 0, rotY: 0, seq: ++seq });
    await sleep(400);
    const p = position(first);
    if (p && distance(p, start) > 0.75) { moved = true; break; }
  }
  assert.ok(moved, "server-authoritative movement not observed");
  const stopped = position(first);
  await waitFor("remote movement replication", () => {
    const observed = position(second, first.sessionId);
    return observed && distance(observed, stopped) < 0.35 && distance(observed, start) > 0.75;
  });
  console.log("[PASS] movement replicated to second client");

  const oldSession = first.sessionId;
  const roomId = first.roomId;
  await first.leave();
  rooms.delete(first);
  await waitFor("server saved and removed disconnected player", () => !second.state.players.has(oldSession));
  const restored = await connect(a, roomId);
  const saved = await waitFor("restored position", () => position(restored));
  assert.ok(distance(saved, stopped) < 1, "position did not persist on reconnect");
  await waitFor("rejoined player visible to peer", () => second.state.players.get(restored.sessionId)?.name === a.name);
  assert.equal(restored.state.players.get(restored.sessionId).job,"fighter");
  assert.equal(JSON.parse(restored.state.players.get(restored.sessionId).appearance).race,"elf");
  console.log("[PASS] reconnect and persisted position and race/class");
  console.log("[DONE] baseline smoke passed; combat, abilities, browser rendering and touch are NOT tested by this script");
}

try {
  await main();
} catch (error) {
  console.error("[FAIL]", error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  for (const room of rooms) {
    try { await room.leave(); } catch { /* CI server is disposable */ }
  }
}
process.exit(process.exitCode ?? 0);
