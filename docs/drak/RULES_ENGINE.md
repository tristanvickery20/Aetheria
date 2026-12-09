# Tales of Drak — rules engine development

## Current milestone: isolated kernel, not live combat

This module is a testable foundation, not a replacement for the currently playable Aetheria-based combat. The master design remains authoritative. The original saved character stats are not interchangeable with the new six ability scores. No migration, live combat switch or destructive database change is included here.

### Reference and license

The initial mathematical baseline is inspired by the 2014 fifth-edition rules, using the openly licensed System Reference Document 5.1 as a reference. This is a provisional engineering choice, not a final edition decision. All implementation code and explanations are newly written.

This work includes material from the System Reference Document 5.1 ("SRD 5.1") by Wizards of the Coast LLC, available at https://www.dndbeyond.com/srd. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.

### Implemented in the kernel

- Six ability scores and modifiers, proficiency scaling, advantage/disadvantage and injectable dice.
- Ability checks, saving throws and passive checks.
- Armor-class attack resolution with natural 1 and 20 handling; critical dice, damage affinities and bounded hit points.
- Armor class, fixed hit-point advancement and spell save DC.
- Independent action, bonus action and reaction recovery state with exact boundary and replay tests.

### Proposed adaptation (not approved balance, not active in game)

Use a separate recovery timestamp for each actor and each action category. Initial experimental recovery is six seconds per category. Abilities may also have individual cooldowns. Reaction use must eventually be limited to valid server-side trigger windows. Movement stays continuous until its distance/speed budget is designed. No synchronized global rounds are proposed. These timings are adjustable test defaults, not canon.

### Integration gates

1. Verify pure rules tests and unchanged legacy multiplayer smoke tests.
2. Define versioned Drak character profiles, starter Fighter ability scores, equipment, hit dice and proficiencies. Decide ability-score assignment and migration explicitly; do not reinterpret existing legacy STR/AGI/VIT/INT/DEX/LUK values.
3. Introduce a server-owned combat transaction: validate identity, target, alive state, range, action availability, ability cooldown, resources; resolve the roll, apply effects and commit action/cooldown atomically. Inject server RNG and time; never trust client-provided outcomes. Misses consume the action; invalid requests do not.
4. Add server tests for rejection, damage, healing, recovery, death, reconnect, two actors targeting the same enemy and duplicate requests. Verify target lifecycles and monster stats before enabling. Separate Drak encounters from legacy rules instead of silently mixing numeric scales.
5. Connect HUD to authoritative action and cooldown state. Add touch/browser tests; expose reasons for disabled abilities.
6. Owner review of the real-time Fighter loop and balance before wider rollout. Add Wizard, Cleric, Warlock, Rogue, Barbarian and Ranger one at a time, then race mechanics, advancement, rests and spells.

### Open decisions

Final rules edition, score assignment, racial traits and variant-human feats, class features and subclasses, exact real-time timings, movement/reaction windows, death/recovery, monster defenses, spell slots/rests, threat, interrupts, PvP policy and save migrations remain undecided. Do not present draft mechanics as finished.

## Phase 2: versioned Fighter profile

New Fighter characters receive an independent version-1 profile generated on the server. Legacy characters keep a null profile; no automatic conversion. Draft standard array: STR 15, DEX 13, CON 14, INT 10, WIS 12, CHA 8. Draft Fighter saves STR/CON, d10 hit die, longsword, chain mail and shield. No racial score bonuses or feats. Level 1 profile: HP 12, AC 18, proficiency +2, attack +4, damage modifier +2. These values are preview-only and do not grant equipment or modify existing combat. Additive nullable database column; profile creation and authentication round-trip tested by CI. Rules profile levels 1–5 are separate from legacy progression until the encounter adapter and migration design are approved.

## Phase 3: isolated authoritative encounter resolver

Server-owned encounter instances accept authenticated actor identity separately from request data. Supported proof abilities: weapon attack (action) and Second Wind (bonus action, one charge per prototype encounter; final rest policy pending). The resolver validates actor ownership, strictly increasing request sequence, alive state, target existence, weapon range, cooldown, action recovery and healing charges before applying outcomes. Valid misses consume actions; rejected attempts do not spend resources. Damage uses AC, attack rolls, critical dice and affinity; HP is clamped. Actor and enemy snapshots are defensive copies. Two actors act on the same enemy state synchronously, so only one resolution can mark its death. Tests use deterministic server dice and clocks. No live network binding, monster AI, loot, rest reset, persistence, reaction triggers or combat migration is included. The eventual room adapter must bind identity and retain sequence/charges across reconnects, enforce server movement and line of sight, and broadcast accepted outcomes. Never recreate an encounter on reconnect to refresh resources. Do not expose these server methods as unauthenticated routes.

## Phase 4: isolated multiplayer transport trial

A separate Colyseus room, registered only when DRAK_CI_SMOKE=1, exercises the real authentication, PostgreSQL character lookup, WebSocket transport and shared encounter state. Character ownership and valid saved Fighter profile are required; actor identity is bound to the session. The room retains HP, sequence numbers, charges and cooldowns across leave/rejoin while the room exists. Controlled server-only dice, stationary participants and a training target make CI deterministic. Two authenticated clients test forged ownership, invalid legacy profiles, shared enemy health, replay, cooldown, Second Wind, reconnect and one-time enemy death. This is not a hosted gameplay room, grants no loot or progression, and does not modify legacy saves. Complete room disposal and server restarts do not preserve the trial state. A separate playable encounter with real RNG, movement, enemy AI, explicit access controls and HUD bindings is the next integration gate.

## Fighter integration: gear-authoritative combat (2026-12-09)

Reuse decision: inspected BattleCast's README and library API (MIT TypeScript code, CC BY 4.0 SRD 5.2 content). Its main Encounter uses grid-based rounds, 2024 rules and a second mutable BattleState. Our existing tested SRD 5.1 kernel already provides d20, criticals, damage, ability scores, AC and action recovery. Keep it for this increment; consider isolated donor condition/spell/AI functions later only after edition, state ownership and license review. No donor dependency or second runtime installed.

DrakEncounter requires validated persisted GearStateV1 when adding a Fighter. Current weapon attack bonus/dice/modifier and armor class use shared catalog functions, never FighterProfileV1.equipment (kept only for backward-compatible creation records). Snapshot exposes current weapon ID, attack bonus, AC and gear revision, not private bag. Confirmed gear changes refresh the existing actor via process-local publish notifications; monotonic revision prevents stale writes, and join reconciliation handles a racing update. CI-only network fixture still retains actor HP, cooldowns and sequence on reconnect. Unit tests exercise greatsword damage despite stale creation profile, shield AC changes, cooldown, flat unarmed damage (1 + STR, no fictitious die) and unsupported ranged weapon rejection. Network smoke swaps a longsword to a handaxe during an active trial, checks actual changed damage and peer/reconnect revision. No live-world combat changes or item rewards yet. Enemy attack method is server-only, validates range, configured dice and recovery, rolls against gear-derived AC; AI scheduling is not yet wired. The 2.5 game-unit melee range and six-second per-actor recovery are provisional. Ranged attacks deliberately reject until ammunition consumption is atomic and persistent; thrown/reach, offhand bonus attacks, combat equipment timing, armor penalties, death saves, rest and loot remain future integration. No owner playtest requested: internal CI fixture, not a hosted combat feature. Next: expose one playable Fighter encounter via existing world/transport and HUD with one combat authority for that encounter, server enemy AI and safe gear mutation rules, then persistent loot and co-op test. Preserve Maewing and existing saves; never imply legacy combat has migrated before it has.

## Fighter practice encounter (next owner playtest gate)

Gear-authoritative combat CI 48375927949 and asset check 48375927974 passed. Reused DrakTrialRoom and DrakEncounter rather than adding another combat system: CI-only deterministic mode remains isolated; a server-defined practice subclass uses real random dice. Registered private six-hero room created/joined by room code; token/ownership and valid saved gear required. Ready/start, bounded server movement at 3.4 units/sec, stale input expiry, wolf pursuit at 2.1 units/sec, enemy attack definition (+3, 1d4+1, 6s recovery), player attacks and Second Wind, shared HP/AC, action/bonus recovery, victory/defeat, replicated hero appearance and equipment-only snapshots. All encounter HP is temporary; no save migration, permanent loss, XP, or rewards. Gear notifications still update from confirmed server snapshots; final combat equipment timing remains unresolved. Ranged attacks deliberately unavailable. Wolf and flat test arena are reused/temporary presentation, not a new canon location. Separate practice mode is an explicit vertical-slice verification gate, not a second permanent world/combat engine. No new third-party engine, assets, or dependencies installed.

Browser entry: select existing Maewing on roster, choose Fighter practice, create room or enter friend's room code, begin. WASD/arrow keys or touch arrows, Attack/Second Wind buttons (1/2 on keyboard). Read actual d20 + modifiers, hits/misses, HP, AC and recovery; return to roster after win/defeat. Practice UI is intentionally minimal and not the final approved full game HUD. Smoke tests cover private access, authenticated co-op, malformed movement, server position/peer replication, enemy pursuit, attack result and enemy counterattack where applicable. Browser and phone verification remain pending. Do not ask owner to test before the verified deployment is live. After playtest, add persistent loot with idempotent grants, integrate into normal exploration and migrate old combat/loot paths; review donor rules only where they reduce actual implementation work.
