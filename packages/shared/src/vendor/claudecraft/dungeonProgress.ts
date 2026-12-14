// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Levy Street
// Adapted for Tales of Drak from https://github.com/levy-street/world-of-claudecraft/blob/d2b91e0884cb269422c28d0b42d2a30a01de130a/src/sim/instances/dungeon_run.ts
// See docs/third-party/claudecraft/LICENSE.
// Also adapted from src/sim/instances/dungeon_gates.ts and dungeon_checkpoints.ts.
// All IDs are claim-local authored spawn keys or authoritative summoned encounter keys.
// Missing bodies fail closed; no global state or process-wide caches.
export interface DungeonBossRow { id: string; bodyIds: readonly string[]; finaleId?: string; }
export interface DungeonClaimView {
  claimId: string;
  bodies: ReadonlyMap<string, { dead: boolean }>;
  engaged: boolean;
}
export interface DungeonRunRow { id: string; defeated: boolean; }
export function bodiesDefeated(claim: DungeonClaimView, ids: readonly string[]): boolean {
  return ids.length > 0 && ids.every(id => claim.bodies.get(id)?.dead === true);
}
export function dungeonRunProgress(claim: DungeonClaimView, rows: readonly DungeonBossRow[]): readonly DungeonRunRow[] {
  return rows.map(row => ({ id: row.id, defeated: bodiesDefeated(claim,row.bodyIds) &&
    (row.finaleId === undefined || claim.bodies.get(row.finaleId)?.dead === true) }));
}
export function dungeonRunComplete(claim: DungeonClaimView, rows: readonly DungeonBossRow[]): boolean {
  return rows.length > 0 && dungeonRunProgress(claim,rows).every(row=>row.defeated);
}
export interface DungeonGateDef { requiresBodies: readonly string[]; sealsForBoss?: string; }
export type DungeonGateState = "closed" | "open" | "sealed";
export interface BossSealState { startedAt: number | null; landed: boolean; }
export const freshBossSeal = (): BossSealState => ({ startedAt:null,landed:false });
/** Pending seal cancels on disengage. A landed seal holds during evade until idle.
 * The boss must be inside its own room before the seal can land.
 */
export function advanceBossSeal(previous: BossSealState, nowSeconds: number, boss: {
  fighting: boolean; evading: boolean; inside: boolean; atDoorway: boolean;
}, delaySeconds = 10): BossSealState {
  if (!Number.isFinite(nowSeconds) || !Number.isFinite(delaySeconds) || delaySeconds < 0) throw new Error("Invalid seal clock");
  if (previous.landed && (boss.fighting || boss.evading)) return previous;
  if (!boss.fighting) return freshBossSeal();
  const startedAt = previous.startedAt ?? nowSeconds;
  return { startedAt, landed: boss.inside && (boss.atDoorway || nowSeconds-startedAt >= delaySeconds) };
}
export function dungeonGateState(claim: DungeonClaimView, gate: DungeonGateDef, seal?: BossSealState): DungeonGateState {
  if (gate.requiresBodies.length > 0 && !bodiesDefeated(claim,gate.requiresBodies)) return "closed";
  if (gate.sealsForBoss !== undefined && seal?.landed === true &&
      claim.bodies.get(gate.sealsForBoss)?.dead === false) return "sealed";
  return "open";
}
export interface DungeonCheckpoint<P> { position: P; bosses: readonly string[]; gates: readonly string[]; }
export interface DungeonReentry { dead: boolean; ghost: boolean; corpseClaimId: string | null; }
/** Last eligible safe authored checkpoint, otherwise the entrance. Caller supplies real collision,
 * hostile patrol and area-hazard checks from this specific claim. */
export function dungeonReentryPoint<P>(
  claim: DungeonClaimView, player: DungeonReentry, entry: P,
  checkpoints: readonly DungeonCheckpoint<P>[], rows: readonly DungeonBossRow[],
  gateState: (id: string) => DungeonGateState | undefined, safe: (position:P)=>boolean
): P {
  if (!player.dead || !player.ghost || player.corpseClaimId !== claim.claimId || claim.engaged) return entry;
  const cleared=new Set(dungeonRunProgress(claim,rows).filter(row=>row.defeated).map(row=>row.id));
  for(let i=checkpoints.length-1;i>=0;i--){
    const cp=checkpoints[i]!;
    if(cp.bosses.every(id=>cleared.has(id)) && cp.gates.every(id=>gateState(id)==="open") && safe(cp.position)) return cp.position;
  }
  return entry;
}
