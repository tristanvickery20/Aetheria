// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Levy Street
// Adapted for Tales of Drak from pinned upstream:
// https://github.com/levy-street/world-of-claudecraft/blob/d2b91e0884cb269422c28d0b42d2a30a01de130a/src/sim/threat.ts
// https://github.com/levy-street/world-of-claudecraft/blob/d2b91e0884cb269422c28d0b42d2a30a01de130a/src/sim/mob/targeting.ts
// https://github.com/levy-street/world-of-claudecraft/blob/d2b91e0884cb269422c28d0b42d2a30a01de130a/src/sim/combat/engaged_combat.ts
// See docs/third-party/claudecraft/LICENSE.
import type { ThreatTable } from "../jgengine/threat.js";

// Reuse the JGengine threat store; this layer only provides ClaudeCraft's combat policy.
export const MELEE_SWITCH_MULT = 1.1;
export const RANGED_SWITCH_MULT = 1.3;
export const HEAL_THREAT_FACTOR = 0.5;
export const TAUNT_FORCE_SECONDS = 3;

export interface ThreatCandidate {
  id: string;
  inMelee: boolean;
}

/** ClaudeCraft's challenger-specific pull-over thresholds. Eligibility and range are supplied by the server. */
export function selectThreatTarget(table: ThreatTable, current: string | null, candidates: readonly ThreatCandidate[]): string | null {
  const eligible = new Map(candidates.map(c => [c.id, c]));
  const forced = table.forcedTarget();
  if (forced !== null && eligible.has(forced)) return forced;
  const currentValid = current !== null && eligible.has(current) && table.threatOf(current) > 0;
  const currentThreat = currentValid ? table.threatOf(current!) : 0;
  let best: string | null = currentValid ? current : null;
  let bestThreat = currentThreat;
  for (const entry of table.ranked()) {
    const candidate = eligible.get(entry.sourceId);
    if (!candidate || entry.threat <= 0 || entry.threat <= bestThreat) continue;
    const needed = currentThreat * (candidate.inMelee ? MELEE_SWITCH_MULT : RANGED_SWITCH_MULT);
    if (!currentValid || entry.threat > needed) {
      best = entry.sourceId;
      bestThreat = entry.threat;
    }
  }
  return best;
}

/** Threat from effective healing, split across unique engaged foes. No threat for overhealing. */
export function spreadHealingThreat(healerId: string, effectiveHealing: number, tables: Iterable<ThreatTable>): number {
  if (!Number.isFinite(effectiveHealing) || effectiveHealing <= 0) return 0;
  const foes = [...new Set(tables)];
  if (foes.length === 0) return 0;
  const share = effectiveHealing * HEAL_THREAT_FACTOR / foes.length;
  for (const table of foes) table.add(healerId, share);
  return share;
}

export interface EngagedEnemy {
  hostile: boolean;
  alive: boolean;
  evading: boolean;
  engaged: boolean;
  threat: ThreatTable;
  currentTarget: string | null;
}
export interface EngagementContext {
  /** Return a living participant's player id (including a pet's living owner), or null. */
  playerBehind(id: string): string | null;
  /** Server decides whether an entity is still eligible and in this fight (range, instance, death). */
  remainsInFight(enemy: EngagedEnemy, id: string): boolean;
  /** Optional eligible party participants for an engaged encounter boss. */
  encounterParty?(enemy: EngagedEnemy, playerId: string): Iterable<string>;
}

/** Single pass over active enemies. Every eligible hate-table participant counts, not just the current target.
 * Read-only: actual AI owns table pruning and target changes. No post-combat linger is introduced.
 */
export function collectEngagedPlayers(enemies: Iterable<EngagedEnemy>, ctx: EngagementContext): Set<string> {
  const out = new Set<string>();
  for (const enemy of enemies) {
    if (!enemy.hostile || !enemy.alive || enemy.evading || !enemy.engaged) continue;
    const ids = new Set(enemy.threat.snapshot().entries.filter(([,t]) => t > 0).map(([id]) => id));
    if (enemy.currentTarget !== null) ids.add(enemy.currentTarget);
    for (const id of ids) {
      if (!ctx.remainsInFight(enemy, id)) continue;
      const pid = ctx.playerBehind(id);
      if (pid === null) continue;
      out.add(pid);
      for (const member of ctx.encounterParty?.(enemy, pid) ?? []) out.add(member);
    }
  }
  return out;
}
