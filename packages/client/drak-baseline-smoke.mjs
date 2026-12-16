// Drak baseline: real local server + two independent Colyseus clients.
// Run only against the disposable CI database and server on localhost.
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { createRequire } from "node:module";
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
  const modular={version:1,body:"female",face:"heart",hair:"long_braid",skin:"warm-tan",hairColor:"silver"};
  if(isFighter){
    await assert.rejects(post("/api/auth/characters",{name,job:"fighter",appearance:{race:"invalid"}},registered.token),/HTTP 400/);
    await assert.rejects(post("/api/auth/characters",{name,job:"warlock",appearance:{race:"elf"}},registered.token),/HTTP 400/);
    await assert.rejects(post("/api/auth/characters",{name,job:"fighter",appearance:{race:"variant_human",modular:{...modular,hair:"unknown"}}},registered.token),/HTTP 400/);
  }
  if(isFighter){
    await assert.rejects(post("/api/auth/characters",{name,job:"fighter",appearance:{race:"elf"},starterId:"wizard_staff"},registered.token),/HTTP 400/);
    const extra=await post("/api/auth/characters",{name:name+"_g",job:"fighter",appearance:{race:"elf"},starterId:"fighter_greatsword",drakGear:{bag:{plate:999}}},registered.token);
    assert.equal(extra.character.drakGear.slots.main_hand,"greatsword");
    assert.equal(extra.character.drakGear.grip,"two");
    assert.equal(extra.character.drakGear.slots.off_hand,undefined);
    assert.equal(extra.character.drakGear.bag.plate,undefined);
    assert.equal(extra.character.drakProfile.equipment.weapon,"greatsword");
    const gearPath="/api/auth/characters/"+extra.character.id+"/drak-gear";
    const command=(revision,command)=>post(gearPath,{revision,command},registered.token);
    await assert.rejects(command(0,{kind:"equip",slot:"off_hand",itemId:"handaxe"}),/HTTP 400/);
    await assert.rejects(command(0,{kind:"equip",slot:"main_hand",itemId:"plate"}),/HTTP 400/);
    const outcomes=await Promise.allSettled([command(0,{kind:"unequip",slot:"main_hand"}),command(0,{kind:"unequip",slot:"main_hand"})]);
    assert.equal(outcomes.filter(x=>x.status==="fulfilled").length,1);
    assert.equal(outcomes.filter(x=>x.status==="rejected").length,1);
    assert.match(String(outcomes.find(x=>x.status==="rejected").reason),/HTTP 409/);
    const read=await fetch(HTTP+gearPath,{headers:{Authorization:"Bearer "+registered.token}});
    assert.equal(read.status,200);
    const after=(await read.json()).gear;
    assert.equal(after.revision,1);assert.equal(after.bag.greatsword,1);assert.equal(after.slots.main_hand,undefined);
    const one=await command(1,{kind:"equip",slot:"main_hand",itemId:"handaxe"});
    const two=await command(one.gear.revision,{kind:"equip",slot:"off_hand",itemId:"handaxe"});
    assert.equal(two.gear.bag.handaxe,undefined);assert.equal(two.gear.slots.main_hand,"handaxe");assert.equal(two.gear.slots.off_hand,"handaxe");
    await assert.rejects(command(two.gear.revision,{kind:"equip",slot:"main_hand",itemId:"greatsword"}),/HTTP 400/);
    const other=await post("/api/auth/register",{username:name+"_other",password,inviteCode:process.env.DRAK_PREVIEW_INVITE});
    await assert.rejects(post(gearPath,{revision:two.gear.revision,command:{kind:"unequip",slot:"main_hand"}},other.token),/HTTP 404/);
    const loginGear=await fetch(HTTP+"/api/auth/characters",{headers:{Authorization:"Bearer "+registered.token}});
    const listed=(await loginGear.json()).characters.find(c=>c.id===extra.character.id);
    assert.deepEqual(listed.drakGear,two.gear);
    console.log("[PASS] gear persistence, atomic concurrent requests, ownership and dual wielding");

    await assert.rejects(post("/api/auth/characters",{name:name+"_g",job:"fighter",appearance:{race:"elf"},starterId:"fighter_greatsword"},registered.token),/HTTP 409/);
  }
  const created = await post("/api/auth/characters", isFighter?{name,job:"fighter",appearance:{race:"variant_human",modular:{...modular,weapon:"cheat"}},drakProfile:{scores:{str:999},level:5}}:{name}, registered.token);
  if(isFighter){
    assert.equal(created.character.job,"fighter");
    assert.equal(JSON.parse(created.character.appearance).race,"variant_human");
    assert.deepEqual(JSON.parse(created.character.appearance).modular,modular);
    assert.equal(created.character.drakProfile.version,1);
    assert.equal(created.character.drakProfile.scores.str,15);
    assert.equal(created.character.drakProfile.level,1);
    assert.equal(created.character.drakGear.slots.main_hand,"longsword");
    assert.equal(created.character.drakGear.slots.off_hand,"shield");
    assert.equal(created.character.drakGear.bag.handaxe,2);
  }
  assert.ok(created.character?.id, "character creation failed");
  const loggedIn = await post("/api/auth/login", { username: name, password });
  assert.ok(loggedIn.token, "login token missing");
  assert.ok(loggedIn.characters?.some(c => c.id === created.character.id), "saved character missing from login");
  assert.deepEqual(loggedIn.characters.find(c=>c.id===created.character.id).drakProfile,created.character.drakProfile);
  assert.equal(loggedIn.characters.find(c=>c.id===created.character.id).appearance,created.character.appearance);
  assert.deepEqual(loggedIn.characters.find(c=>c.id===created.character.id).drakGear,created.character.drakGear);
  if(!isFighter){assert.equal(created.character.drakProfile,null);assert.equal(created.character.drakGear,null);}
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

async function trialCombat(a,b) {
  const created=await post("/api/auth/characters",{name:b.name+"_f",job:"fighter",appearance:{race:"dwarf"}},b.token);
  const bId=created.character.id;
  const clientA=new Client(WS),clientB=new Client(WS);
  const first=await clientA.create("drak_trial",{token:a.token,characterId:a.characterId});
  rooms.add(first);
  await assert.rejects(clientB.joinById(first.roomId,{token:b.token,characterId:a.characterId}));
  await assert.rejects(clientB.joinById(first.roomId,{token:b.token,characterId:b.characterId}));
  const second=await clientB.joinById(first.roomId,{token:b.token,characterId:bId});
  rooms.add(second);
  const snap=room=>{try{return JSON.parse(room.state.snapshotJson);}catch{return {};}};
  const actor=(room,id)=>snap(room).actors?.find(x=>x.id===id);
  const enemy=room=>snap(room).enemies?.find(x=>x.id==="training_target");
  await waitFor("trial actors replicated",()=>actor(first,bId)&&actor(second,a.characterId));
  await waitFor("trial initial health",()=>actor(second,a.characterId)?.hp===8);
  const gearPath="/api/auth/characters/"+a.characterId+"/drak-gear";
  const gearRead=await fetch(HTTP+gearPath,{headers:{Authorization:"Bearer "+a.token}});
  const before=(await gearRead.json()).gear;
  const changed=await post(gearPath,{revision:before.revision,command:{kind:"equip",slot:"main_hand",itemId:"handaxe"}},a.token);
  await waitFor("active encounter consumes saved gear",()=>actor(first,a.characterId)?.weaponId==="handaxe"&&actor(second,a.characterId)?.gearRevision===changed.gear.revision);
  const inbox=new Map();
  function listen(room){
    const queue=[];
    inbox.set(room,queue);
    room.onMessage("combatResult",result=>queue.push(result));
    room.onMessage("combatEvent",()=>{});
  }
  listen(first);listen(second);
  async function command(room,request){
    const queue=inbox.get(room);
    const count=queue.length;
    await sleep(100);
    room.send("combat",request);
    return waitFor("combat result",()=>queue[count]);
  }
  const hit=await command(first,{seq:1,ability:"weapon_attack",targetId:"training_target",actorId:bId,damage:9999});
  assert.equal(hit.actorId,a.characterId);
  assert.equal(hit.damage,6);
  await waitFor("shared target HP",()=>enemy(first)?.hp===4&&enemy(second)?.hp===4);
  assert.equal((await command(first,{seq:1,ability:"weapon_attack",targetId:"training_target"})).reason,"replay");
  const blocked=await command(first,{seq:2,ability:"weapon_attack",targetId:"training_target"});
  assert.ok(["cooldown","action_recovering"].includes(blocked.reason));
  const heal=await command(first,{seq:3,ability:"second_wind"});
  assert.equal(heal.healing,4);
  await waitFor("healing replicated",()=>actor(second,a.characterId)?.hp===12&&actor(second,a.characterId)?.secondWind===0);
  const saved=actor(second,a.characterId);
  const trialId=first.roomId;
  await first.leave();rooms.delete(first);
  await waitFor("trial disconnect",()=>!snap(second).connectedActorIds?.includes(a.characterId));
  const rejoined=await clientA.joinById(trialId,{token:a.token,characterId:a.characterId});
  rooms.add(rejoined);listen(rejoined);
  await waitFor("restored trial actor",()=>actor(rejoined,a.characterId)?.lastSeq===3);
  const restored=actor(rejoined,a.characterId);
  assert.equal(restored.hp,saved.hp);
  assert.equal(restored.weaponId,"handaxe");
  assert.equal(restored.gearRevision,changed.gear.revision);
  assert.equal(restored.secondWind,0);
  assert.deepEqual(restored.economy,saved.economy);
  assert.deepEqual(restored.cooldowns,saved.cooldowns);
  assert.equal((await command(rejoined,{seq:3,ability:"second_wind"})).reason,"replay");
  const kill=await command(second,{seq:1,ability:"weapon_attack",targetId:"training_target"});
  assert.equal(kill.killed,true);assert.equal(kill.damage,4);
  await waitFor("shared enemy death",()=>enemy(rejoined)?.hp===0&&enemy(second)?.hp===0);
  assert.equal((await command(rejoined,{seq:4,ability:"weapon_attack",targetId:"training_target"})).reason,"invalid_target");
  console.log("[PASS] trial room: authenticated ownership, shared damage, recovery, healing, replay and reconnect retention");
  return bId;
}

async function practiceCombat(a,b,bId) {
  const clientA=new Client(WS),clientB=new Client(WS);
  const first=await clientA.create("drak_practice",{token:a.token,characterId:a.characterId});
  rooms.add(first);
  const snap=room=>{try{return JSON.parse(room.state.snapshotJson);}catch{return {};}};
  const actor=room=>snap(room).actors?.find(x=>x.id===a.characterId);
  const enemy=room=>snap(room).enemies?.[0];
  await waitFor("practice ready",()=>snap(first).phase==="ready"&&actor(first));
  await assert.rejects(clientB.joinById(first.roomId,{token:b.token,characterId:a.characterId}));
  const peer=await clientB.joinById(first.roomId,{token:b.token,characterId:bId});
  rooms.add(peer);
  peer.onMessage("combatEvent",()=>{});peer.onMessage("enemyEvent",()=>{});
  await waitFor("practice peer",()=>snap(peer).actors?.length===2&&snap(first).connectedActorIds?.length===2);
  assert.equal(actor(first).hp,actor(first).maxHp);
  assert.equal(snap(first).heroes[0].gear.bag.handaxe,undefined);
  const results=[],events=[];
  first.onMessage("combatResult",v=>results.push(v));
  first.onMessage("combatEvent",()=>{});
  first.onMessage("enemyEvent",v=>events.push(v));
  first.send("combat",{seq:1,ability:"weapon_attack",targetId:"training_target"});
  await waitFor("practice inactive rejects combat",()=>results[0]?.reason==="encounter_inactive");
  const initial=actor(first).pos;
  first.send("begin");
  await waitFor("practice active",()=>snap(first).phase==="active");
  first.send("move",{x:100,z:100});
  await sleep(250);
  assert.deepEqual(actor(first).pos,initial);
  for(let i=0;i<12;i++){first.send("move",{x:0,z:1});await sleep(100);}
  first.send("move",{x:0,z:0});
  await waitFor("bounded authoritative movement",()=>actor(first).pos.z>initial.z+1);
  assert.ok(actor(first).pos.z<initial.z+5);
  await waitFor("peer sees authoritative movement",()=>actor(peer)?.pos.z>initial.z+1);
  await waitFor("wolf chases fighter",()=>enemy(first).pos.z<4);
  await waitFor("wolf melee reach",()=>Math.hypot(enemy(first).pos.x-actor(first).pos.x,enemy(first).pos.z-actor(first).pos.z)<=2.5);
  first.send("combat",{seq:2,ability:"weapon_attack",targetId:"training_target",damage:9999});
  await waitFor("practice real attack",()=>results[1]);
  assert.equal(results[1].ok,true);
  assert.ok(results[1].natural>=1&&results[1].natural<=20);
  assert.ok(results[1].damage<=11);
  await waitFor("peer sees same wolf HP",()=>enemy(peer)?.hp===enemy(first)?.hp);
  if(!results[1].killed)await waitFor("wolf authoritative counterattack",()=>events.length>0);
  await peer.leave();rooms.delete(peer);
  await first.leave();rooms.delete(first);
  console.log("[PASS] hosted practice room: private authentication, input validation, movement, enemy pursuit and real dice");
}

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
  assert.equal(first.state.players.get(first.sessionId).maxHp,12);
  assert.equal(first.state.players.get(first.sessionId).drakRulesLevel,1);
  assert.equal(first.state.players.get(first.sessionId).drakArmorClass,18);
  assert.equal(JSON.parse(second.state.players.get(first.sessionId).appearance).race,"variant_human");
  assert.equal(JSON.parse(second.state.players.get(first.sessionId).appearance).modular.hair,"long_braid");
  console.log("[PASS] valid Fighter/race creation, modular appearance saved and replicated, invalid requests rejected");
  const visual=(room,sid)=>{try{return JSON.parse(room.state.players.get(sid)?.drakVisualGearJson??"");}catch{return null;}};
  await waitFor("saved Drak starter gear visible to both clients",()=>visual(first,first.sessionId)?.slots.main_hand==="longsword"&&visual(second,first.sessionId)?.slots.off_hand==="shield");
  assert.deepEqual(visual(second,first.sessionId).bag,{});
  const gearPath="/api/auth/characters/"+a.characterId+"/drak-gear";
  const change=await post(gearPath,{revision:0,command:{kind:"unequip",slot:"off_hand"}},a.token);
  assert.equal(change.gear.bag.shield,1);
  await waitFor("unequip replicated to owner and peer",()=>visual(first,first.sessionId)?.revision===1&&visual(second,first.sessionId)?.revision===1);
  assert.equal(visual(second,first.sessionId).slots.off_hand,undefined);
  await waitFor("shield unequip updates real AC",()=>first.state.players.get(first.sessionId).drakArmorClass===16);
  const restoredGear=await post(gearPath,{revision:1,command:{kind:"equip",slot:"off_hand",itemId:"shield"}},a.token);
  assert.equal(restoredGear.gear.revision,2);
  await waitFor("re-equipped shield visible to peer",()=>visual(second,first.sessionId)?.revision===2&&visual(second,first.sessionId)?.slots.off_hand==="shield");
  await waitFor("shield re-equip updates real AC",()=>first.state.players.get(first.sessionId).drakArmorClass===18);
  console.log("[PASS] saved starter gear, owner/peer visual synchronization, live AC and private bag omission");

  await waitFor("shared monster state", () => {
    const ids = Array.from(first.state.monsters.keys());
    return ids.length > 0 && ids.some(id => second.state.monsters.has(id));
  });
  console.log("[PASS] two independent clients in same room with shared players and monsters");

  const fishingMessages=[];
  first.onMessage("fishing",m=>fishingMessages.push(m));
  let perfReply;
  first.onMessage("drakPerfReply",m=>{perfReply=m;});
  first.send("drakPerfProbe",1);
  await waitFor("performance probe",()=>perfReply);
  assert.equal(perfReply.seq,1);
  assert.ok(Number.isFinite(perfReply.tick.p95)&&Number.isFinite(perfReply.gap.max));
  assert.ok(perfReply.players>=2);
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
  assert.equal(fishingMessages.length,0,"walking must not emit fishing cancellations without active fishing");
  let stopped = position(first);
  await waitFor("remote movement replication", () => {
    const observed = position(second, first.sessionId);
    return observed && distance(observed, stopped) < 0.35 && distance(observed, start) > 0.75;
  });
  console.log("[PASS] movement replicated to second client");
  // Simulate dropped release / suspended browser: no stop message at all.
  first.send("input",{mx:0,mz:1,rotY:0,seq:++seq});
  await sleep(1100);
  const expiredPosition=position(first);
  await sleep(500);
  assert.ok(distance(position(first),expiredPosition)<.15,"stale movement intent must expire");
  await waitFor("peer sees expired movement stop",()=>distance(position(second,first.sessionId),expiredPosition)<.35);
  console.log("[PASS] lost input heartbeat stops authoritative movement for both clients");
  stopped=position(first);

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
  assert.equal(restored.state.players.get(restored.sessionId).maxHp,12);
  assert.equal(restored.state.players.get(restored.sessionId).drakArmorClass,18);
  assert.equal(JSON.parse(restored.state.players.get(restored.sessionId).appearance).race,"variant_human");
  assert.equal(JSON.parse(restored.state.players.get(restored.sessionId).appearance).modular.face,"heart");
  await waitFor("saved equipment after reconnect",()=>visual(restored,restored.sessionId)?.revision===2&&visual(second,restored.sessionId)?.slots.off_hand==="shield");
  console.log("[PASS] reconnect and persisted position and appearance/race/class");
  // Real merchant command via the ordinary world connection, not a fixture
  // grant. Move into Mira's interaction range and buy a catalog item.
  const mira={x:-5,z:-2};
  let merchantSeq=0;
  for(let i=0;i<80&&distance(position(restored),mira)>3.5;i++){
    const pos=position(restored),d=distance(pos,mira);
    restored.send("input",{mx:(mira.x-pos.x)/d,mz:(mira.z-pos.z)/d,rotY:0,seq:++merchantSeq});
    await sleep(100);
  }
  restored.send("input",{mx:0,mz:0,rotY:0,seq:++merchantSeq});
  await sleep(300);
  assert.ok(distance(position(restored),mira)<=4,"Mira unreachable");
  const merchantMessages=[];
  restored.onMessage("drakMerchantResult",m=>merchantMessages.push(m));
  const goldBefore=restored.state.players.get(restored.sessionId).zeny;
  assert.ok(goldBefore>=20);
  const request={npcId:"merchant_field",kind:"buy",itemId:"dagger",qty:1,revision:2};
  restored.send("drakMerchant",request);
  const receipt=await waitFor("merchant purchase response",()=>merchantMessages[0]);
  assert.equal(receipt.ok,true);assert.equal(receipt.gold,goldBefore-20);
  assert.equal(receipt.gear.revision,3);assert.ok(receipt.gear.bag.dagger>=1);
  await waitFor("purchase wallet replicated",()=>restored.state.players.get(restored.sessionId).zeny===receipt.gold);
  await waitFor("merchant revision replicated without bag",()=>visual(second,restored.sessionId)?.revision===3);
  assert.deepEqual(visual(second,restored.sessionId).bag,{});
  restored.send("drakMerchant",request);
  const replay=await waitFor("duplicate purchase rejected",()=>merchantMessages[1]);
  assert.equal(replay.ok,false);
  const savedPurchase=await fetch(HTTP+gearPath,{headers:{Authorization:"Bearer "+a.token}});
  assert.deepEqual((await savedPurchase.json()).gear,receipt.gear);
  const merchantSid=restored.sessionId;
  await restored.leave();rooms.delete(restored);
  await waitFor("merchant session saved",()=>!second.state.players.has(merchantSid));
  const boughtBack=await connect(a,roomId);
  assert.equal(boughtBack.state.players.get(boughtBack.sessionId).zeny,receipt.gold);
  await waitFor("merchant gear persisted",()=>visual(boughtBack,boughtBack.sessionId)?.revision===3);
  console.log("[PASS] real merchant purchase, rejected replay, owner/peer synchronization and saved gold");
  // A second real Fighter trades in the ordinary field room.
  const tradingCharacter=await post("/api/auth/characters",{name:b.name+"_t",job:"fighter",appearance:{race:"dwarf"}},b.token);
  const partnerAccount={...b,characterId:tradingCharacter.character.id};
  const partner=await connect(partnerAccount,roomId);
  let tradeSeq=0;
  for(let i=0;i<80&&distance(position(partner),position(boughtBack))>3.3;i++){
    const p=position(partner),q=position(boughtBack),d=distance(p,q);
    partner.send("input",{mx:(q.x-p.x)/d,mz:(q.z-p.z)/d,rotY:0,seq:++tradeSeq});
    await sleep(100);
  }
  partner.send("input",{mx:0,mz:0,rotY:0,seq:++tradeSeq});await sleep(300);
  assert.ok(distance(position(partner),position(boughtBack))<=4,"trade partner unreachable");
  let invite, av,bv,doneA=0,doneB=0;
  partner.onMessage("drakTrade:invite",m=>{invite=m;});
  boughtBack.onMessage("drakTrade:state",m=>{av=m;});
  partner.onMessage("drakTrade:state",m=>{bv=m;});
  boughtBack.onMessage("drakTrade:done",()=>doneA++);
  partner.onMessage("drakTrade:done",()=>doneB++);
  boughtBack.send("drakTrade:request",{toSid:partner.sessionId});
  await waitFor("trade invitation",()=>invite);
  partner.send("drakTrade:accept",{id:invite.id});
  await waitFor("trade open",()=>av?.id===invite.id&&bv?.id===invite.id);
  const aGold=boughtBack.state.players.get(boughtBack.sessionId).zeny,bGold=partner.state.players.get(partner.sessionId).zeny;
  boughtBack.send("drakTrade:offer",{id:av.id,version:av.version,offer:{gearRevision:3,items:[{itemId:"dagger",qty:1}],gold:0}});
  await waitFor("trade offer visible to peer",()=>bv?.version===1&&bv.them.items[0]?.itemId==="dagger");
  boughtBack.send("drakTrade:confirm",{id:av.id,version:1});
  await waitFor("first confirm",()=>bv?.themConfirmed);
  partner.send("drakTrade:offer",{id:bv.id,version:1,offer:{gearRevision:bv.me.gearRevision,items:[],gold:5}});
  await waitFor("both confirmations reset",()=>av?.version===2&&!av.meConfirmed&&!av.themConfirmed&&bv?.version===2);
  partner.send("drakTrade:confirm",{id:bv.id,version:1}); // stale, cannot commit
  await sleep(250);assert.equal(doneA,0);
  partner.send("drakTrade:confirm",{id:bv.id,version:2});
  await waitFor("partner confirmed current revision",()=>av?.themConfirmed);
  boughtBack.send("drakTrade:confirm",{id:av.id,version:2});
  await waitFor("both trade receipts",()=>doneA===1&&doneB===1);
  await waitFor("trade gold replicated",()=>boughtBack.state.players.get(boughtBack.sessionId).zeny===aGold+5&&partner.state.players.get(partner.sessionId).zeny===bGold-5);
  const partnerPath="/api/auth/characters/"+partnerAccount.characterId+"/drak-gear";
  const loadGear=async(path,token)=>(await (await fetch(HTTP+path,{headers:{Authorization:"Bearer "+token}})).json()).gear;
  const ag=await loadGear(gearPath,a.token),bg=await loadGear(partnerPath,b.token);
  assert.equal(ag.bag.dagger??0,(receipt.gear.bag.dagger??0)-1);
  assert.equal(bg.bag.dagger??0,(tradingCharacter.character.drakGear.bag.dagger??0)+1);
  assert.deepEqual(ag.slots,receipt.gear.slots);
  boughtBack.send("drakTrade:confirm",{id:av.id,version:2});await sleep(250);assert.equal(doneA,1);
  const partnerSid=partner.sessionId;await partner.leave();rooms.delete(partner);
  await waitFor("trade partner saved",()=>!boughtBack.state.players.has(partnerSid));
  const partnerBack=await connect(partnerAccount,roomId);
  assert.equal(partnerBack.state.players.get(partnerBack.sessionId).zeny,bGold-5);
  assert.deepEqual(await loadGear(partnerPath,b.token),bg);
  console.log("[PASS] real two-Fighter trade, changed-offer reconfirmation, persisted gold and bag, replay rejection");
  const bId=await trialCombat(a,b);
  await practiceCombat(a,b,bId);
  // Seed only a disposable CI character close to a threshold, then use the
  // ordinary authenticated quest turn-in, never a production XP grant endpoint.
  assert.ok(process.env.DATABASE_URL?.includes("127.0.0.1:5432/drak_ci?"),"progression fixture requires isolated CI DB");
  const fixture=await post("/api/auth/characters",{name:a.name+"_xp",job:"fighter",appearance:{race:"variant_human"}},a.token);
  const xpAccount={...a,characterId:fixture.character.id};
  const requireServer=createRequire(new URL("../server/package.json",import.meta.url));
  const {PrismaClient}=requireServer("@prisma/client");
  const db=new PrismaClient();
  try{
    await db.character.update({where:{id:xpAccount.characterId},data:{exp:295,hp:7,maxHp:12,posX:-5,posZ:-2,drakSecondWindSpent:true,drakHitDiceSpent:1,questsJson:JSON.stringify({active:{q_slime_starter:5},completed:[]})}});
    const xpRoom=await connect(xpAccount,roomId);
    const self=()=>xpRoom.state.players.get(xpRoom.sessionId);
    await waitFor("pre-level XP",()=>self()?.exp===295&&self()?.drakRulesLevel===1);
    let rewardCount=0;
    xpRoom.onMessage("questReward",()=>rewardCount++);
    xpRoom.send("questTurnIn",{questId:"q_slime_starter"});
    xpRoom.send("questTurnIn",{questId:"q_slime_starter"});
    await waitFor("real quest advances Fighter",()=>self()?.exp===345&&self()?.drakRulesLevel===2&&self()?.level===2&&self()?.maxHp===20);
    assert.equal(self().drakSecondWindSpent,true);assert.equal(self().drakHitDiceSpent,1);
    await waitFor("one quest receipt",()=>rewardCount===1);
    const xpSid=xpRoom.sessionId;await xpRoom.leave();rooms.delete(xpRoom);
    await waitFor("progression session saved",()=>!second.state.players.has(xpSid));
    const stored=await db.character.findUniqueOrThrow({where:{id:xpAccount.characterId}});
    assert.equal(stored.exp,345);assert.equal(stored.level,2);assert.equal(JSON.parse(stored.drakProfileJson).level,2);assert.equal(stored.maxHp,20);
    assert.ok(JSON.parse(stored.questsJson).completed.includes("q_slime_starter"));
    const xpBack=await connect(xpAccount,roomId);
    await waitFor("level and XP persisted",()=>xpBack.state.players.get(xpBack.sessionId)?.exp===345&&xpBack.state.players.get(xpBack.sessionId)?.drakRulesLevel===2);
    console.log("[PASS] real quest XP, duplicate reward rejection, level-up, HP/rest resources and reconnect");
    const selfBack=()=>xpBack.state.players.get(xpBack.sessionId);
    await waitFor("pre-style armor",()=>selfBack()?.drakArmorClass===18);
    let featureReplies=[],privateProfile;
    xpBack.onMessage("drakFeatureResult",m=>featureReplies.push(m));
    xpBack.onMessage("drakPrivateProfile",m=>{privateProfile=m.profile;});
    xpBack.send("drakFeatureChoice",{kind:"subclass",choice:"champion"});
    await waitFor("premature subclass rejected",()=>featureReplies.length===1);
    assert.equal(featureReplies[0].ok,false);
    xpBack.send("drakFeatureChoice",{kind:"style",choice:"defense"});
    await waitFor("style choice saved",()=>featureReplies.length===2&&privateProfile?.fightingStyle==="defense"&&selfBack()?.drakArmorClass===19);
    assert.equal(featureReplies[1].ok,true);
    xpBack.send("drakFeatureChoice",{kind:"style",choice:"dueling"});
    await waitFor("style replay rejected",()=>featureReplies.length===3);
    assert.equal(featureReplies[2].ok,false);
    const styleSid=xpBack.sessionId;await xpBack.leave();rooms.delete(xpBack);
    await waitFor("style session saved",()=>!second.state.players.has(styleSid));
    const savedStyle=await db.character.findUniqueOrThrow({where:{id:xpAccount.characterId}});
    assert.equal(JSON.parse(savedStyle.drakProfileJson).fightingStyle,"defense");
    const styleBack=await connect(xpAccount,roomId);
    await waitFor("style AC persists",()=>styleBack.state.players.get(styleBack.sessionId)?.drakArmorClass===19);
    console.log("[PASS] real Fighter style choice, level gating, no replacement and persistent defense AC");
    const styleBackSid=styleBack.sessionId;await styleBack.leave();rooms.delete(styleBack);
    await waitFor("style reconnect saved",()=>!second.state.players.has(styleBackSid));
    // Disposable fixture only: use the real join reconciliation to reach level 4.
    await db.character.update({where:{id:xpAccount.characterId},data:{exp:2700}});
    const asiRoom=await connect(xpAccount,roomId);
    const asiSelf=()=>asiRoom.state.players.get(asiRoom.sessionId);
    await waitFor("ASI level unlock",()=>asiSelf()?.drakRulesLevel===4&&asiSelf()?.maxHp===36);
    let asiReplies=[],asiProfile;
    asiRoom.onMessage("drakFeatureResult",m=>asiReplies.push(m));
    asiRoom.onMessage("drakPrivateProfile",m=>{asiProfile=m.profile;});
    const beforeHp=asiSelf().hp;
    asiRoom.send("drakFeatureChoice",{kind:"asi",choice:["con","con"]});
    await waitFor("ASI applied",()=>asiReplies.length===1&&asiProfile?.asiTaken&&asiSelf()?.maxHp===40);
    assert.equal(asiReplies[0].ok,true);assert.equal(asiProfile.scores.con,16);
    assert.equal(asiSelf().hp,Math.min(40,beforeHp+4));
    asiRoom.send("drakFeatureChoice",{kind:"asi",choice:["str","str"]});
    await waitFor("ASI replay rejected",()=>asiReplies.length===2);
    assert.equal(asiReplies[1].ok,false);
    const asiSid=asiRoom.sessionId;await asiRoom.leave();rooms.delete(asiRoom);
    await waitFor("ASI saved",()=>!second.state.players.has(asiSid));
    const savedAsi=await db.character.findUniqueOrThrow({where:{id:xpAccount.characterId}});
    assert.equal(JSON.parse(savedAsi.drakProfileJson).asiTaken,true);assert.equal(savedAsi.maxHp,40);
    const asiBack=await connect(xpAccount,roomId);
    await waitFor("ASI HP persists",()=>asiBack.state.players.get(asiBack.sessionId)?.maxHp===40);
    console.log("[PASS] real level 4 ASI, Constitution HP adjustment, replay rejection and reconnect");
    // Use a disposable archer at an actual wolf location, not a production teleport or spawn API.
    const liveWolf=await waitFor("world wolf for ranged fixture",()=>Array.from(second.state.monsters.values()).find(m=>m.kind==="wolf"&&!m.dead&&m.hp>0));
    // The main CI account already owns three characters (the server cap).
    const archerName="ci_"+tag+"_ar";
    const archerUser=await post("/api/auth/register",{username:archerName,password,inviteCode:process.env.DRAK_PREVIEW_INVITE});
    const archer=await post("/api/auth/characters",{name:archerName,job:"fighter",appearance:{race:"variant_human"},starterId:"fighter_archer"},archerUser.token);
    const archerAccount={name:archerName,token:archerUser.token,characterId:archer.character.id};
    const archerGear={...archer.character.drakGear,bag:{...archer.character.drakGear.bag,arrows:1}};
    await db.character.update({where:{id:archerAccount.characterId},data:{exp:6500,posX:liveWolf.pos.x,posZ:liveWolf.pos.z,drakGearJson:JSON.stringify(archerGear)}});
    const archerRoom=await connect(archerAccount,roomId);
    const archerPath="/api/auth/characters/"+archerAccount.characterId+"/drak-gear";
    let attackReceipt,privateGear,projectile=false;
    archerRoom.onMessage("drakCombatFeedback",m=>{if(m.kind==="attack")attackReceipt=m;});
    archerRoom.onMessage("drakPrivateGear",m=>{privateGear=m.gear;});
    second.onMessage("drakProjectile",()=>{projectile=true;});
    await waitFor("archer level five",()=>archerRoom.state.players.get(archerRoom.sessionId)?.drakRulesLevel===5);
    const target=await waitFor("nearby live wolf",()=>{const p=position(archerRoom);return Array.from(archerRoom.state.monsters.values()).find(m=>m.kind==="wolf"&&!m.dead&&m.hp>0&&distance(p,m.pos)<4);});
    archerRoom.send("attack",{targetId:target.id});archerRoom.send("attack",{targetId:target.id});
    await waitFor("one ammo shot and private inventory notification",()=>attackReceipt?.ammoSpent===1&&privateGear?.revision===archerGear.revision+1&&projectile);
    assert.equal(attackReceipt.rolls.length,1);
    assert.equal(privateGear.bag.arrows,undefined);
    const spent=await loadGear(archerPath,archerAccount.token);
    assert.equal(spent.bag.arrows,undefined);assert.equal(spent.revision,archerGear.revision+1);
    const archerSid=archerRoom.sessionId;await archerRoom.leave();rooms.delete(archerRoom);
    await waitFor("archer saved",()=>!second.state.players.has(archerSid));
    const archerBack=await connect(archerAccount,roomId);
    assert.deepEqual(await loadGear(archerPath,archerAccount.token),spent);
    // Empty ammo rejection is independently covered by deterministic server tests.
    console.log("[PASS] network ranged shot, private inventory debit, peer projectile and persisted ammo after reconnect");
    // The same disposable account has room for a second character. Seed only
    // CI gear/position, exercise all attacks via authenticated room messages.
    const healthyWolf=await waitFor("healthy wolf for off-hand test",()=>Array.from(second.state.monsters.values()).find(m=>m.kind==="wolf"&&!m.dead&&m.hp>=11));
    const dualName="ci_"+tag+"_dw";
    const dual=await post("/api/auth/characters",{name:dualName,job:"fighter",appearance:{race:"variant_human"}},archerAccount.token);
    const dualAccount={...archerAccount,name:dualName,characterId:dual.character.id};
    const dualGear={...dual.character.drakGear,grip:"one",slots:{...dual.character.drakGear.slots,main_hand:"dagger",off_hand:"dagger"}};
    await db.character.update({where:{id:dualAccount.characterId},data:{posX:healthyWolf.pos.x,posZ:healthyWolf.pos.z,drakGearJson:JSON.stringify(dualGear)}});
    const dualRoom=await connect(dualAccount,roomId);
    let mainRoll,offHandRolls=0,invalidOffHand=0;
    dualRoom.onMessage("drakCombatFeedback",m=>{if(m.kind==="attack"&&m.offHand)offHandRolls++;else if(m.kind==="attack")mainRoll=m;else if(m.reason==="offhand_requires_attack")invalidOffHand++;});
    const dualTarget=await waitFor("healthy wolf in melee reach",()=>{const p=position(dualRoom);return Array.from(dualRoom.state.monsters.values()).find(m=>m.kind==="wolf"&&!m.dead&&m.hp>=11&&distance(p,m.pos)<=2.5);});
    dualRoom.send("drakOffHand",dualTarget.id);
    await waitFor("off-hand rejected without main action",()=>invalidOffHand===1);
    dualRoom.send("attack",{targetId:dualTarget.id});
    await waitFor("ordinary attack opens off-hand",()=>mainRoll&&dualRoom.state.players.get(dualRoom.sessionId)?.drakOffHandUntil>Date.now());
    dualRoom.send("drakOffHand",dualTarget.id);dualRoom.send("drakOffHand",dualTarget.id);
    await waitFor("one off-hand strike",()=>offHandRolls===1);
    await sleep(250);
    assert.equal(offHandRolls,1);
    assert.equal(dualRoom.state.players.get(dualRoom.sessionId).drakOffHandUntil,0);
    assert.ok(dualRoom.state.players.get(dualRoom.sessionId).drakBonusReadyAt>0);
    console.log("[PASS] real dual-wield main-hand prerequisite, off-hand bonus action and duplicate rejection");
    const slime=await waitFor("migrated world slime",()=>Array.from(second.state.monsters.values()).find(m=>m.kind==="slime"&&!m.dead&&m.hp>0&&m.maxHp===9));
    const slimeName="ci_"+tag+"_sl";
    const slimeHero=await post("/api/auth/characters",{name:slimeName,job:"fighter",appearance:{race:"variant_human"}},archerAccount.token);
    const slimeAccount={...archerAccount,name:slimeName,characterId:slimeHero.character.id};
    await db.character.update({where:{id:slimeAccount.characterId},data:{posX:slime.pos.x,posZ:slime.pos.z}});
    const slimeRoom=await connect(slimeAccount,roomId);
    let slimeRoll;
    slimeRoom.onMessage("drakCombatFeedback",m=>{if(m.kind==="attack")slimeRoll=m;});
    const slimeTarget=await waitFor("live slime in melee reach",()=>{const p=position(slimeRoom);return Array.from(slimeRoom.state.monsters.values()).find(m=>m.kind==="slime"&&!m.dead&&m.hp>0&&distance(p,m.pos)<=2.5);});
    slimeRoom.send("attack",{targetId:slimeTarget.id});
    await waitFor("non-wolf d20 attack",()=>slimeRoll?.ac===10&&slimeRoll?.natural>=1&&slimeRoll?.natural<=20);
    assert.ok(slimeRoll.damage<=9);
    console.log("[PASS] migrated slime HP and real world non-wolf d20 attack");
    // Separate disposable account: earlier test accounts already have three characters.
    const orcName="ci_"+tag+"_oc";
    const orcUser=await post("/api/auth/register",{username:orcName,password,inviteCode:process.env.DRAK_PREVIEW_INVITE});
    const orcHero=await post("/api/auth/characters",{name:orcName,job:"fighter",appearance:{race:"variant_human"},starterId:"fighter_archer"},orcUser.token);
    const orcAccount={name:orcName,token:orcUser.token,characterId:orcHero.character.id};
    const orc=await waitFor("migrated field orc",()=>Array.from(second.state.monsters.values()).find(m=>m.kind==="orc"&&!m.dead&&m.hp>0&&m.maxHp===30));
    const orcGear={...orcHero.character.drakGear,bag:{...orcHero.character.drakGear.bag,arrows:1}};
    await db.character.update({where:{id:orcAccount.characterId},data:{posX:orc.pos.x,posZ:orc.pos.z,drakGearJson:JSON.stringify(orcGear),level:5,exp:6500,hp:44,maxHp:44,drakProfileJson:JSON.stringify({...orcHero.character.drakProfile,level:5})}});
    const orcRoom=await connect(orcAccount,roomId);
    // A disposable level-five archer survives an immediate hostile hit on join.
    // Exactly one arrow still bounds the attack to one shot even with Extra Attack.
    let orcRoll,orcFeedback;
    orcRoom.onMessage("drakCombatFeedback",m=>{orcFeedback=m;if(m.kind==="attack")orcRoll=m;});
    const orcTarget=await waitFor("living orc in range",()=>{const p=position(orcRoom);return p&&Array.from(orcRoom.state.monsters.values()).find(m=>m.kind==="orc"&&!m.dead&&m.hp>0&&distance(p,m.pos)<=2.5);});
    orcRoom.send("attack",{targetId:orcTarget.id});
    try{await waitFor("orc ranged d20 attack with ammo debit",()=>orcRoll?.ac===14&&orcRoll?.ammoSpent===1&&orcRoll?.ranged);}catch(e){const p=orcRoom.state.players.get(orcRoom.sessionId);console.error("[orc fixture]",JSON.stringify({hp:p?.hp,dead:p?.dead,feedback:orcFeedback,position:position(orcRoom),targetHp:orcTarget.hp,targetDead:orcTarget.dead}));throw e;}
    const orcSaved=await loadGear("/api/auth/characters/"+orcAccount.characterId+"/drak-gear",orcAccount.token);
    assert.equal(orcSaved.bag.arrows,undefined);
    assert.equal(orcSaved.revision,orcGear.revision+1);
    assert.ok(orcRoll.natural>=1&&orcRoll.natural<=20);
    console.log("[PASS] migrated orc HP, ranged d20 attack and persisted ammunition");
    // Create a legitimate level-one Wizard through the public API; advance
    // only the disposable fixture for a safe real combat test.
    for(const r of [orcRoom,dualRoom,slimeRoom]){await r.leave();rooms.delete(r);}
    const wizardName="ci_"+tag+"_wz";
    const wizardUser=await post("/api/auth/register",{username:wizardName,password,inviteCode:process.env.DRAK_PREVIEW_INVITE});
    await assert.rejects(post("/api/auth/characters",{name:wizardName,job:"wizard",appearance:{race:"invalid"}},wizardUser.token),/HTTP 400/);
    await assert.rejects(post("/api/auth/characters",{name:wizardName,job:"wizard",appearance:{race:"elf"},starterId:"fighter_archer"},wizardUser.token),/HTTP 400/);
    const wizardHero=await post("/api/auth/characters",{name:wizardName,job:"wizard",appearance:{race:"elf"},starterId:"wizard_staff",drakWizardProfile:{level:5,scores:{int:999}}},wizardUser.token);
    assert.equal(wizardHero.character.job,"wizard");
    assert.equal(wizardHero.character.drakWizardProfile.level,1);
    assert.equal(wizardHero.character.drakWizardProfile.scores.int,15);
    assert.equal(wizardHero.character.drakGear.slots.main_hand,"quarterstaff");
    assert.deepEqual(wizardHero.character.drakWizardProfile.spells.spent,[0,0,0]);
    const freshWizard=await db.character.findUniqueOrThrow({where:{id:wizardHero.character.id}});
    assert.equal(freshWizard.hp,8);assert.equal(freshWizard.maxHp,8);assert.equal(freshWizard.mp,0);assert.equal(freshWizard.drakHealthVersion,1);
    const wizardAccount={name:wizardName,token:wizardUser.token,characterId:wizardHero.character.id};
    const wizardProfile={...wizardHero.character.drakWizardProfile,level:5};
    const wizardGear=wizardHero.character.drakGear;
    const victim=await waitFor("healthy Wizard target",()=>Array.from(second.state.monsters.values()).find(m=>m.kind==="orc"&&!m.dead&&m.hp>=15));
    await db.character.update({where:{id:wizardAccount.characterId},data:{level:5,exp:6500,hp:32,maxHp:32,drakProfileJson:JSON.stringify(wizardProfile),posX:victim.pos.x,posZ:victim.pos.z}});
    const wizardRoom=await connect(wizardAccount,roomId);
    let wizardPrivate,spellFeedback,spellCount=0,peerSpellVisual=0;
    const offVisual=second.onMessage("drakProjectile",m=>{if(m.casterId===wizardRoom.sessionId&&m.spellId==="magic_missile")peerSpellVisual++;});
    wizardRoom.onMessage("drakPrivateProfile",m=>{wizardPrivate=m.profile;});
    wizardRoom.onMessage("drakCombatFeedback",m=>{if(m.kind==="spell"){spellFeedback=m;spellCount++;}});
    wizardRoom.send("drakProfileRequest");
    await waitFor("Wizard private profile and AC",()=>wizardPrivate?.classId==="wizard"&&wizardRoom.state.players.get(wizardRoom.sessionId)?.drakArmorClass===11);
    const wizardTarget=await waitFor("living Wizard spell target",()=>{const p=position(wizardRoom);return p&&Array.from(wizardRoom.state.monsters.values()).find(m=>m.kind==="orc"&&!m.dead&&m.hp>0&&distance(p,m.pos)<=2.5);});
    const cmd={targetId:wizardTarget.id,spellId:"magic_missile",slot:1,expectedRevision:0};
    wizardRoom.send("drakCastSpell",cmd);wizardRoom.send("drakCastSpell",cmd);
    await waitFor("Wizard spell and slot commit",()=>spellFeedback?.spellId==="magic_missile"&&wizardPrivate?.spells?.spent?.[0]===1);
    assert.ok(spellFeedback.damage>0);
    await waitFor("peer sees committed spell cue",()=>peerSpellVisual===1);
    assert.equal(spellCount,1);offVisual?.();
    const wizardSid=wizardRoom.sessionId;await wizardRoom.leave();rooms.delete(wizardRoom);
    await waitFor("Wizard logout",()=>!second.state.players.get(wizardSid));
    const wizardSaved=await db.character.findUniqueOrThrow({where:{id:wizardAccount.characterId}});
    assert.equal(JSON.parse(wizardSaved.drakProfileJson).spells.spent[0],1);
    assert.equal(JSON.parse(wizardSaved.drakProfileJson).spells.revision,1);
    await db.character.update({where:{id:wizardAccount.characterId},data:{posX:0,posZ:0}});
    const wizardBack=await connect(wizardAccount,roomId);
    let restoredWizard;wizardBack.onMessage("drakPrivateProfile",m=>{restoredWizard=m.profile;});
    wizardBack.send("drakProfileRequest");
    await waitFor("persisted Wizard slots on reconnect",()=>restoredWizard?.spells?.spent?.[0]===1);
    assert.equal(restoredWizard.spells.revision,1);
    assert.equal(wizardBack.state.players.get(wizardBack.sessionId).maxHp,32);
    console.log("[PASS] real Wizard join, authoritative spell, duplicate rejection and persisted slots after reconnect");
    const node=await waitFor("fixed near-village tree",()=>Array.from(second.state.monsters.values()).find(m=>m.id==="rn1:field:tree_node:160:-20"&&!m.dead&&m.resourceRevision>=0));
    await db.drakResourceNode.upsert({where:{id:node.id},create:{id:node.id,revision:99,remaining:1},update:{revision:99,remaining:1,respawnAt:null}});
    await waitFor("one remaining wood projected to peer",()=>node.hp===1&&node.resourceRevision===99);
    const gatherers=[];
    // Reuse previously authenticated disposable characters rather than
    // exceeding production registration rate limits. Both have empty wood bags.
    await wizardBack.leave();rooms.delete(wizardBack);
    await waitFor("Wizard fixture left",()=>!second.state.players.has(wizardBack.sessionId));
    for(const account of [orcAccount,wizardAccount]){
      const row=await db.character.findUniqueOrThrow({where:{id:account.characterId}});
      assert.equal(JSON.parse(row.drakGearJson).bag.wood_log,undefined);
      await db.character.update({where:{id:account.characterId},data:{posX:node.pos.x,posZ:node.pos.z,hp:row.maxHp}});
      const r=await connect(account,roomId),receipts=[];
      gatherers.push({account,r,receipts});
      r.onMessage("drakHarvestFeedback",m=>{if(m.ok)receipts.push(m);});
    }
    for(const g of gatherers)await waitFor("resource and gatherer replicated",()=>g.r.state.monsters.get(node.id)?.resourceRevision===99&&g.r.state.players.get(g.r.sessionId)?.hp>0);
    for(const g of gatherers){g.r.send("attack",{targetId:node.id});g.r.send("attack",{targetId:node.id});}
    await waitFor("one resource grant and depleted peer projection",()=>gatherers.flatMap(g=>g.receipts).length===1&&node.dead&&node.hp===0);
    const saved=await Promise.all(gatherers.map(g=>loadGear("/api/auth/characters/"+g.account.characterId+"/drak-gear",g.account.token)));
    assert.equal(saved.reduce((sum,g)=>sum+(g.bag.wood_log??0),0),1);
    const winner=gatherers.find(g=>g.receipts.length===1);
    const sid=winner.r.sessionId;await winner.r.leave();rooms.delete(winner.r);
    await waitFor("harvester disconnected",()=>!second.state.players.get(sid));
    const back=await connect(winner.account,roomId);
    assert.equal((await loadGear("/api/auth/characters/"+winner.account.characterId+"/drak-gear",winner.account.token)).bag.wood_log,1);
    await waitFor("depletion survives reconnect",()=>back.state.monsters.get(node.id)?.dead);
    console.log("[PASS] existing Attack harvest, two-client last-resource race, duplicate protection and reconnect");
    const knowledgePath="/api/auth/characters/"+wizardAccount.characterId+"/drak-knowledge";
    const readKnowledge=async(account,path=knowledgePath)=>{
      const r=await fetch(HTTP+path,{headers:{Authorization:"Bearer "+account.token}});assert.equal(r.status,200);return r.json();
    };
    const before=await readKnowledge(wizardAccount);
    assert.equal(before.state.revision,0);assert.equal(before.points,30);
    await assert.rejects(post(knowledgePath,{recipeId:"recipe_iron_pickaxe",revision:0},orcAccount.token),/HTTP 404/);
    const deniedRead=await fetch(HTTP+knowledgePath,{headers:{Authorization:"Bearer "+orcAccount.token}});
    assert.equal(deniedRead.status,404);
    await assert.rejects(post(knowledgePath,{recipeId:"recipe_timber_wall",revision:0},wizardAccount.token),/HTTP 400/);
    const choices=await Promise.allSettled(["recipe_iron_pickaxe","recipe_timber_foundation"].map(recipeId=>post(knowledgePath,{recipeId,revision:0},wizardAccount.token)));
    assert.equal(choices.filter(x=>x.status==="fulfilled").length,1);
    assert.match(String(choices.find(x=>x.status==="rejected").reason),/HTTP 409/);
    const after=await readKnowledge(wizardAccount);
    assert.equal(after.state.revision,1);assert.equal(after.state.learned.length,1);assert.equal(after.points,29);
    await assert.rejects(post(knowledgePath,{recipeId:after.state.learned[0],revision:1},wizardAccount.token),/HTTP 400/);
    const other=await readKnowledge(orcAccount,"/api/auth/characters/"+orcAccount.characterId+"/drak-knowledge");
    assert.equal(other.state.revision,0);assert.equal(other.points,30);
    const learnedRow=await db.character.findUniqueOrThrow({where:{id:wizardAccount.characterId}});
    assert.deepEqual(JSON.parse(learnedRow.drakKnowledgeJson),after.state);
    console.log("[PASS] authenticated Engram learning, concurrent spend, character isolation and durable knowledge");
    // Reuse the winner of the real harvesting race. Top up via real harvest
    // actions against a disposable regenerated node, not a fabricated bag.
    await db.drakResourceNode.update({where:{id:node.id},data:{revision:101,remaining:6,respawnAt:null}});
    await waitFor("renewed tree for crafting materials",()=>back.state.monsters.get(node.id)?.resourceRevision===101&&!back.state.monsters.get(node.id)?.dead);
    const craftPath="/api/auth/characters/"+winner.account.characterId+"/drak-gear";
    let wood=1;
    for(let i=0;i<2;i++){
      await sleep(1350);
      back.send("attack",{targetId:node.id});
      const expected=wood+1;
      const until=Date.now()+12000;
      while(Date.now()<until){wood=(await loadGear(craftPath,winner.account.token)).bag.wood_log??0;if(wood>=expected)break;await sleep(100);}
      assert.ok(wood>=expected,"wood did not reach saved bag");
      if(wood>=3)break;
    }
    const materials=await loadGear(craftPath,winner.account.token),learned=await readKnowledge(winner.account,"/api/auth/characters/"+winner.account.characterId+"/drak-knowledge");
    assert.ok(materials.bag.wood_log>=3);
    const craftCommand={recipeId:"recipe_wood_axe",gearRevision:materials.revision,knowledgeRevision:learned.state.revision,requestId:"ci-axe"};
    const crafted=[];back.onMessage("drakCraftResult",m=>{if(m.ok)crafted.push(m);});
    back.send("craft",craftCommand);back.send("craft",craftCommand);
    await waitFor("crafted axe",()=>crafted.length===1);
    const axeSaved=await loadGear(craftPath,winner.account.token);
    assert.equal(axeSaved.bag.wood_axe,1);
    assert.equal(axeSaved.bag.wood_log??0,materials.bag.wood_log-3);
    assert.equal(axeSaved.revision,materials.revision+1);
    await post(craftPath,{revision:axeSaved.revision,command:{kind:"equip",slot:"main_hand",itemId:"wood_axe"}},winner.account.token);
    await waitFor("crafted tool replicated",()=>JSON.parse(back.state.players.get(back.sessionId).drakVisualGearJson).slots.main_hand==="wood_axe");
    await sleep(1350);
    back.send("attack",{targetId:node.id});
    const expectedWood=(axeSaved.bag.wood_log??0)+3;
    const deadline=Date.now()+12000;let harvested=0;
    while(Date.now()<deadline){harvested=(await loadGear(craftPath,winner.account.token)).bag.wood_log??0;if(harvested>=expectedWood)break;await sleep(100);}
    assert.equal(harvested,expectedWood);
    console.log("[PASS] real gather-to-craft-to-equip-to-improved-harvest loop");
    // Choose a valid site using the same shared geography as the room.
    const {planDrakBuild,drakBuildWorldContext,MONSTERS}=await import("@game/shared");
    let site,bestMargin=-Infinity;
    // Exclude actual hostile aggro, not passive animals or a fictional 25m
    // universal radius. Prefer the valid location with the largest margin.
    const threats=Array.from(second.state.monsters.values()).filter(m=>!m.dead&&(MONSTERS[m.kind]?.aggroRange??0)>0);
    for(let ix=-18;ix<=18;ix++)for(let iz=-18;iz<=18;iz++){
      const ctx=drakBuildWorldContext(winner.account.characterId,"field",{x:ix*4,z:iz*4});
      if(!planDrakBuild({kind:"foundation",ix,iz},[],ctx).ok)continue;
      const margin=Math.min(100,...threats.map(m=>Math.hypot(m.pos.x-ix*4,m.pos.z-iz*4)-MONSTERS[m.kind].aggroRange));
      if(margin>bestMargin&&margin>0){bestMargin=margin;site={ix,iz};}
    }
    assert.ok(site,"no buildable authored site");
    const savedBuilder=await loadGear(craftPath,winner.account.token);
    // Isolated fixture materials; actual recipes and placement run over network.
    await back.leave();rooms.delete(back);
    await waitFor("builder disconnected",()=>!second.state.players.get(back.sessionId));
    await db.character.update({where:{id:winner.account.characterId},data:{posX:site.ix*4,posZ:site.iz*4,drakGearJson:JSON.stringify({...savedBuilder,bag:{...savedBuilder.bag,wood_log:20,stone_chunk:4}})}});
    const builder=await connect(winner.account,roomId);
    const kp="/api/auth/characters/"+winner.account.characterId+"/drak-knowledge";
    let k=await readKnowledge(winner.account,kp);
    for(const recipeId of ["recipe_timber_foundation","recipe_timber_wall","recipe_timber_doorway","recipe_timber_door"]){
      if(!k.state.learned.includes(recipeId)){await post(kp,{recipeId,revision:k.state.revision},winner.account.token);k=await readKnowledge(winner.account,kp);}
    }
    let craftReceipt,placedReceipt,doorReceipt;
    builder.onMessage("drakCraftResult",m=>{if(m.ok)craftReceipt=m;});
    builder.onMessage("drakBuildResult",m=>{if(m.ok)placedReceipt=m;});
    builder.onMessage("drakDoorResult",m=>{if(m.ok)doorReceipt=m;});
    async function craftAndPlace(recipeId,placement){
      const g=await loadGear(craftPath,winner.account.token);craftReceipt=undefined;
      builder.send("craft",{recipeId,gearRevision:g.revision,knowledgeRevision:k.state.revision,requestId:recipeId});
      await waitFor("crafted "+recipeId,()=>craftReceipt?.recipeId===recipeId);
      const kit=await loadGear(craftPath,winner.account.token);placedReceipt=undefined;
      const command={placement,gearRevision:kit.revision,requestId:recipeId+"-place"};
      builder.send("drakPlace",command);
      await waitFor("placed "+recipeId,()=>placedReceipt?.ok);
      const receipt=placedReceipt;
      const saved=await loadGear(craftPath,winner.account.token);
      assert.equal(saved.revision,kit.revision+1);
      assert.equal(saved.bag[craftReceipt.output.itemId],undefined);
      await waitFor("peer sees "+recipeId,()=>Array.from(second.state.structures).find(p=>p.id===receipt.structureId));
      return receipt.structureId;
    }
    // World loading is asynchronous, existing room is already initialized.
    const foundation=await craftAndPlace("recipe_timber_foundation",{kind:"foundation",...site});
    const frame=await craftAndPlace("recipe_timber_doorway",{kind:"doorway",supportId:foundation,edge:"north"});
    const door=await craftAndPlace("recipe_timber_door",{kind:"door",supportId:frame});
    builder.send("drakDoor",{id:door,open:false,revision:0});
    await waitFor("door closed",()=>doorReceipt?.open===false);
    await waitFor("peer sees closed door",()=>Array.from(second.state.structures).find(p=>p.id===door&&p.doorOpen===false));
    assert.equal((await db.drakStructure.findUniqueOrThrow({where:{id:door}})).doorOpen,false);
    await builder.leave();rooms.delete(builder);
    await waitFor("builder left",()=>!second.state.players.get(builder.sessionId));
    const returned=await connect(winner.account,roomId);
    await waitFor("closed door persists on reconnect",()=>Array.from(returned.state.structures).find(p=>p.id===door&&p.doorOpen===false));
    returned.send("drakDoor",{id:door,open:true,revision:1});
    await waitFor("door reopened",()=>Array.from(second.state.structures).find(p=>p.id===door&&p.doorOpen===true&&p.revision===2));
    console.log("[PASS] crafted construction kits, peer visibility, persisted door state and reconnect");
    // Network control regression using a fresh disposable Fighter under the existing account.
    // No production spawn endpoint, direct client mode command or fake UI state.
    const priorOrc=winner.account.characterId===orcAccount.characterId?returned:gatherers.find(g=>g.account.characterId===orcAccount.characterId)?.r;
    assert.ok(priorOrc,"known Fighter fixture connection");
    if(priorOrc){const oldSid=priorOrc.sessionId;await priorOrc.leave();rooms.delete(priorOrc);await waitFor("fighter left before control fixture",()=>!second.state.players.has(oldSid));}
    const controlWolf=await waitFor("isolated living hostile for controls",()=>Array.from(second.state.monsters.values()).filter(m=>m.kind==="wolf"&&!m.dead&&m.hp>0).sort((a,b)=>Math.min(...Array.from(second.state.players.values()).map(p=>distance(p.pos,b.pos)))-Math.min(...Array.from(second.state.players.values()).map(p=>distance(p.pos,a.pos))))[0]);
    const controlHero=await post("/api/auth/characters",{name:"ci_"+tag+"_ctl",job:"fighter",appearance:{race:"variant_human"}},orcAccount.token);
    const controlAccount={...orcAccount,characterId:controlHero.character.id};
    const controlRow=await db.character.findUniqueOrThrow({where:{id:controlAccount.characterId}});
    const priorGear=JSON.parse(controlRow.drakGearJson);
    // Isolated CI fixture gear. Preserve other bag entries; actual draw is a
    // server transaction and must replicate to the observing peer.
    const combatGear={...priorGear,grip:"one",slots:{...priorGear.slots,main_hand:"wood_axe"},preferredWeapon:"longsword",bag:{...priorGear.bag,longsword:1}};
    delete combatGear.bag.wood_axe;
    await db.character.update({where:{id:controlAccount.characterId},data:{posX:controlWolf.pos.x,posZ:controlWolf.pos.z,level:5,exp:6500,hp:44,maxHp:44,drakProfileJson:JSON.stringify({...controlHero.character.drakProfile,level:5}),drakGearJson:JSON.stringify(combatGear)}});
    const controls=await connect(controlAccount,roomId);
    const controlSelf=()=>controls.state.players.get(controls.sessionId);
    const controlPath="/api/auth/characters/"+controlAccount.characterId+"/drak-gear";
    let controlTarget,controlSeq=0;
    // Explicit engagement if AI has not yet chosen this player. Repeat only
    // until drawn; do not automatically attack after the successful draw.
    let drawFeedback;
    controls.onMessage("drakCombatFeedback",m=>{drawFeedback=m;});
    controls.onMessage("drakRestFeedback",m=>{drawFeedback=m;});
    try{
      const until=Date.now()+12000;
      while(Date.now()<until){
        const p=controlSelf();if(p?.drakInCombat&&JSON.parse(p.drakVisualGearJson).slots.main_hand==="longsword")break;
        if(p&&!p.drakInCombat&&!p.dead){controlTarget=Array.from(controls.state.monsters.values()).filter(m=>m.kind==="wolf"&&!m.dead&&m.hp>0).sort((a,b)=>distance(p.pos,a.pos)-distance(p.pos,b.pos))[0];if(controlTarget){const d=distance(p.pos,controlTarget.pos);if(d>2){controls.send("input",{mx:(controlTarget.pos.x-p.pos.x)/d,mz:(controlTarget.pos.z-p.pos.z)/d,rotY:0,seq:++controlSeq});}else{controls.send("input",{mx:0,mz:0,rotY:0,seq:++controlSeq});controls.send("attack",{targetId:controlTarget.id});}}}
        await sleep(200);
      }
      controls.send("input",{mx:0,mz:0,rotY:0,seq:++controlSeq});
      assert.ok(controlSelf()?.drakInCombat&&JSON.parse(controlSelf().drakVisualGearJson).slots.main_hand==="longsword","authoritative combat entry and preferred weapon draw");
    }catch(e){
      const p=controlSelf(),m=controlTarget&&controls.state.monsters.get(controlTarget.id),saved=await db.character.findUniqueOrThrow({where:{id:controlAccount.characterId},select:{drakGearJson:true,hp:true,posX:true,posZ:true}});
      console.error("[control fixture]",JSON.stringify({combat:p?.drakInCombat,hp:p?.hp,dead:p?.dead,position:p?.pos,gear:p?.drakVisualGearJson,target:m&&{id:m.id,targetId:m.targetId,hp:m.hp,pos:m.pos},saved,feedback:drawFeedback}));
      throw e;
    }
    await waitFor("peer sees combat and drawn weapon",()=>{const p=second.state.players.get(controls.sessionId);return p?.drakInCombat&&JSON.parse(p.drakVisualGearJson).slots.main_hand==="longsword";});
    const drawn=await loadGear(controlPath,controlAccount.token);
    assert.equal(drawn.revision,combatGear.revision+1);
    assert.equal(drawn.bag.wood_axe,1);assert.equal(drawn.bag.longsword,undefined);
    console.log("[PASS] real hostile engagement automatically draws saved preferred weapon and replicates combat mode");


  }finally{await db.$disconnect();}

  console.log("[DONE] legacy baseline + isolated combat network trial passed; browser rendering and touch not tested");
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
