import { describe, it, expect } from "vitest";
import { Spawn } from "./Spawn";
import { Monster, Player, drakCreature, MONSTERS, DRAK_RESOURCE_MANIFEST, DRAK_RESOURCE_DEFS, isDrakResourceKind } from "@game/shared";

describe("Spawn service unit tests", () => {
  const mockState = {
    mapId: "field",
    players: new Map<string, Player>(),
    monsters: new Map<string, Monster>(),
    isNight: false
  };
  const mockMonsterSpawn = new Map();
  const mockSpawnedResourceChunks = new Set<string>();
  const mockSpawnedChestChunks = new Set<string>();
  const mockCallbacks = {
    spawnGroundItem: () => {}
  };

  const spawnSvc = new Spawn(
    mockState,
    mockMonsterSpawn,
    mockSpawnedResourceChunks,
    mockSpawnedChestChunks,
    new Set(),
    new Map(),
    new Map(),
    new Map(),
    mockCallbacks
  );

  it("calculates monster Hp multiplier correctly", () => {
    expect(spawnSvc.monsterHpMultiplier("slime")).toBe(1.0);
  });

  it("spawns a monster into state map", () => {
    spawnSvc.spawnMonster("slime", 10, 20);
    expect(mockState.monsters.size).toBe(1);
    const m = Array.from(mockState.monsters.values())[0];
    expect(m.kind).toBe("slime");
    expect(m.pos.x).toBe(10);
    expect(m.pos.z).toBe(20);
    expect(m.maxHp).toBe(drakCreature("slime")?.hp);
  });
  it("uses fixed resource IDs and rejects random field nodes",()=>{
    const n=DRAK_RESOURCE_MANIFEST[0];
    spawnSvc.spawnMonster(n.kind,n.x,n.z);spawnSvc.spawnMonster(n.kind,n.x,n.z);
    const m=mockState.monsters.get(n.id)!;
    expect(m.maxHp).toBe(DRAK_RESOURCE_DEFS[n.kind].budget);expect(m.dead).toBe(true);expect(m.resourceRevision).toBe(-1);
    const size=mockState.monsters.size;spawnSvc.spawnMonster("tree_node",0,0);expect(mockState.monsters.size).toBe(size);
  });
  it("spawns every registered hostile with its configured HP and preserves noncombat HP",()=>{
    for(const kind of Object.keys(MONSTERS)){
      if(isDrakResourceKind(kind))continue;
      spawnSvc.spawnMonster(kind,0,0);
      const m=Array.from(mockState.monsters.values()).at(-1)!;
      expect(m.maxHp).toBe(Math.floor((drakCreature(kind)?.hp??MONSTERS[kind].hp)*spawnSvc.monsterHpMultiplier(kind)));
    }
  });
});
