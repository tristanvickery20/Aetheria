// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 JGengine authors
// Source: https://github.com/Noisemaker111/jgengine/blob/9fac6f418af35cafea82685d5e8a794d53c2332f/packages/core/src/time/cooldown.ts
// Vendored implementation; attribution header added.
// See docs/third-party/jgengine/LICENSE and NOTICE.
/**
 * One step of a plain-number countdown: `remaining` seconds less `dt`, never below 0. Keep the number in
 * serializable state and read `> 0` as "still waiting"; for a clocked or paced wait use the schedule.
 *
 * @capability cooldown tick a per-agent seconds countdown that gates an action
 */
export function tickCooldown(remaining: number, dt: number): number {
  return remaining > dt ? remaining - dt : 0;
}
