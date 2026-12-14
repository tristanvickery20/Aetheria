// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 JGengine authors
// Source: https://github.com/Noisemaker111/jgengine/blob/9fac6f418af35cafea82685d5e8a794d53c2332f/packages/core/src/sensor/perception.ts
// Modified for Tales of Drak: extracted only the data types used by temperament; no perception runtime.
// See docs/third-party/jgengine/LICENSE and NOTICE.
/** A world position used by perception, in `[x, y, z]` order. */
export type PerceptionPosition = readonly [number, number, number];

/**
 * The kinds of stimulus the perception service can retain. A `scent` (blood, bait, fuel) carries
 * `scentRange × loudness` and, like a sound, needs no clear line: it seeps around corners.
 */
export type PerceptionStimulusKind = "sight" | "sound" | "damage" | "scent";

/** An event that can seed an observer's memory. */
export interface PerceptionStimulus {
  kind: PerceptionStimulusKind;
  sourceId: string;
  position: PerceptionPosition;
  /**
   * Multiplies the range of this signal: `hearingRange` for a sound (a footstep might be `0.3`, a
   * gunshot `4`), `scentRange` for a scent (a graze `0.5`, an open wound `2`). Default `1`.
   */
  loudness?: number;
  at: number;
}

/** The observer pose used for a sight check. */
export interface PerceptionObserver {
  id: string;
  position: PerceptionPosition;
  yaw: number;
}

/** A candidate target considered by a sight check. */
export interface PerceptionCandidate {
  id: string;
  position: PerceptionPosition;
  /**
   * How far this target can be seen, as a multiple of `sightRange`: a diver with a lamp on in a dark
   * hall might be `1.6`, one standing unlit `0.35`. Default `1`. Range only; the cone is unchanged.
   */
  visibility?: number;
}

/** A remembered target and its linearly decaying confidence. */
export interface PerceptionMemory {
  targetId: string;
  /** When the fact was observed, on the same clock `observe` is given; its age is `now − lastSeenAt`. */
  lastSeenAt: number;
  lastKnownPos: PerceptionPosition;
  /** 1 at the moment of the sighting, falling to 0 across `memorySeconds`. */
  confidence: number;
  /** Whose senses produced the fact: this observer's id for its own sighting, a squadmate's for a shared one. */
  sourceId: string;
  /** Observe pass that recorded the fact, so a shared sighting is attributable to the tick it arrived. */
  sourceTick: number;
  /**
   * Which sense produced the fact: a predator that only smelled blood investigates, one that saw
   * you charges. A squadmate's shared sighting reads `"sight"`. Absent on facts restored from an
   * older save.
   */
  cue?: PerceptionStimulusKind;
}

