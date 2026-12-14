// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Levy Street
// Adapted for Tales of Drak from https://github.com/levy-street/world-of-claudecraft/blob/d2b91e0884cb269422c28d0b42d2a30a01de130a/src/sim/encounters/attempt_wipe.ts
// See docs/third-party/claudecraft/LICENSE.
// The raid-boss wipe rule shared by the scripted encounters (Ignivar, Varkhul):
// an attempt is lost once no PARTICIPANT of that attempt is still alive in the
// room, whoever else happens to be standing there. The encounter roster
// (attemptParticipantIds, recorded every engaged tick) is the authority, not
// "any living player in the room": a raider who zoned in through the inner
// portal in the very tick the last participant died is not part of the fight
// they walked in on, and must not keep the boss engaged at his current health
// (the reported "entered as the last person died, he came at us with no reset").
// The boss resets like any wipe; the entrant then gets a fresh full-health pull.
//
// A roster the snapshot never carried (undefined, older saves) never rules a
// fight lost: the callers' own "nobody alive in the room" arm still applies.
//
// Pure leaf: no SimContext, draws no rng, reads only Entity ids.

export interface AttemptPlayer { id: string; dead: boolean; }

export function attemptLost(
  participantIds: readonly string[] | undefined,
  living: readonly AttemptPlayer[],
): boolean {
  if (participantIds === undefined) return false;
  for (const player of living) {
    if (!player.dead && participantIds.includes(player.id)) return false;
  }
  return true;
}
