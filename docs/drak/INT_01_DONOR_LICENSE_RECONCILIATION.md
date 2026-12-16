# INT-01: donor license and taming reconciliation

Base: hosted-preview `7e4d46e2c46cd51fbb3e05de2b59ce433af047dc`. Prior P9 candidate: `5342a076cf7234a9ff935306d616c9c7e17dd9e3` (Actions 49406134371 success; **not** a result for this revision). No deploy or merge authorized. P10 explicitly excluded.

## License evidence and disposition

Pinned JGengine `9fac6f418af35cafea82685d5e8a794d53c2332f` ([source](https://github.com/Noisemaker111/jgengine/tree/9fac6f418af35cafea82685d5e8a794d53c2332f)). The root LICENSE and NOTICE identify Apache-2.0 first-party code. LICENSING.md specifically names jgengine and @jgengine/* packages; packages/core/package.json explicitly declares Apache-2.0. The game-local @games/fernwild package does not declare a license; no games/fernwild/LICENSE was found at the pin. Its private publishing flag is not itself a copyright restriction. README broadly describes the repository as Apache-2.0, but the scope inconsistency and earlier game-code exclusion in OPEN_SOURCE_REUSE.md mean the game-specific grant cannot be established to the same standard as core. This is a conservative promotion gate, not a determination that the files are necessarily unlicensed. Do not treat local SPDX labels added by our prior port as upstream grants. No game-specific port or copied donor test is promoted in INT-01. Keep original branches untouched for provenance; do not distribute their unconfirmed code or merge their trees. Seek written maintainer clarification before any later use.

File-level source inventory (prior candidate vendor/jgengine/*.ts; upstream prefix at pinned revision):

| Local file | Original path | Coverage / disposition |
|---|---|---|
| breeding.ts | games/fernwild/src/engine-local/breeding/breeding.ts | Unconfirmed game-local; excluded |
| companion.ts | games/fernwild/src/engine-local/scene/companion.ts | Unconfirmed game-local; excluded |
| doseTable.ts | games/fernwild/src/engine-local/stats/doseTable.ts | Unconfirmed game-local; excluded |
| inheritance.ts | games/fernwild/src/engine-local/inheritance/inheritance.ts | Unconfirmed game-local; excluded |
| knockoutTaming.ts | games/fernwild/src/game/knockoutTaming.ts | Unconfirmed game-local; excluded |
| mobBrain.ts | games/fernwild/src/engine-local/ai/mobBrain.ts | Unconfirmed game-local; excluded |
| populationDirector.ts | games/fernwild/src/engine-local/ai/populationDirector.ts | Unconfirmed game-local; excluded |
| taming.ts | games/fernwild/src/game/data/taming.ts | Unconfirmed game-local; excluded |
| buildEnv.ts | packages/core/src/devtools/saveEndpoint.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| cooldown.ts | packages/core/src/time/cooldown.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| easing.ts | packages/core/src/anim/easing.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| entityStats.ts | packages/core/src/scene/entityStats.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| leveling.ts | packages/core/src/progression/leveling.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| navTypes.ts | packages/core/src/nav/navGrid.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| pacedSchedule.ts | packages/core/src/time/pacedSchedule.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| perceptionTypes.ts | packages/core/src/sensor/perception.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| pick.ts | packages/core/src/random/pick.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| predicate.ts | packages/core/src/rules/predicate.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| resolveRng.ts | packages/core/src/random/resolveRng.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| rng.ts | packages/core/src/random/rng.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| roster.ts | packages/core/src/scene/roster.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| scalar.ts | packages/core/src/math/scalar.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| statGraph.ts | packages/core/src/progression/statGraph.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| statModifiers.ts | packages/core/src/stats/statModifiers.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| statPool.ts | packages/core/src/stats/statPool.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| stateSchedule.ts | packages/core/src/time/stateSchedule.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| temperament.ts | packages/core/src/ai/temperament.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| threat.ts | packages/core/src/ai/threat.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |
| vitals.ts | packages/core/src/stats/vitals.ts | Apache-2.0 core scope; staged only, not needed in INT-01 |

Prior copied tests excluded: jgengineBreeding, jgengineSimpleBreeding, jgengineInheritance, jgengineCompanion, jgengineDoseTable, jgengineMobBrain, jgenginePopulationDirector, jgengineTaming (game-specific test provenance/coverage not promoted); jgengineTemperament, jgengineThreat, jgengineVitals (core scope, not needed here). Source registry and pinned attributions for already integrated core gathering, engrams and building remain unchanged; retain LICENSE/NOTICE and modification markings with distribution. ClaudeCraft MIT staged files attemptWipe, combatThreatPolicy, dungeonProgress, questMarkers, questOwnership, questProgress and tests are also excluded, as unrelated to P9; no new claim of clearance for their individual upstream contents. Existing Brackenwake/Aetheria assets and license files are untouched.

## Reconciliation

Start from exact hosted commit, not older donor tree. Scene.tsx, input lease/joystick/keyboard, action bar, building controls, placement projection and existing baseline smoke preserved. Candidate TouchControls adds only taming actions; WorldRoom changes only taming, combat engagement filtering and protection of committed roster. Keep native Drak service, D20 combat integration, authenticated CAS, schema, target meters, DB tests, and original two-client smoke. Replace shared/drakTaming.ts's dependency on the three game-local taming/dose ports with a small native rules module from Drak's own approved behavior and existing tests. No donor runtime or copied game-local code. Same three prompt rations, five-second digestion, 60-second passive claim, eight pets, 12 torpor, 0.3/s recovery, feed penalty and subdued damage penalty; affinity starvation modeled as 0.001 affinity/s after digestion. These are provisional balance values; native elapsed-time edge handling may differ from the old donor kernel, so test it explicitly rather than assuming equivalence. No schema migration or extra roster. Pending attempts remain room-local.

## Validation gates

Two independent workflows on isolated INT branch: complete existing baseline builds/tests and normal-world multiplayer smoke; full shared/server/client and PostgreSQL taming transaction checks plus chicken/wolf real two-client matrix. New pure tests cover delayed feeding, starvation and wake reset. Prior CI is historical, new revision needs exact green checks. Actual browser/mobile playtest, production map taming balance and full server restart remain outstanding. No merge/deploy; manager reviews.


## Corrective assignment: durable attempts (supersedes earlier room-local/no-migration decision)

Previous exact candidate 150cd663 failed all three builds at TS7053 in shared/drakTaming.ts: food key typed string rather than the finite inventory key union. Narrowed to the two supported foods; no type cast or expanded bag schema.

New additive PostgreSQL DrakTamingSpawn table records creature life ID, origin/current position, HP, claim and nonce. Each successful subdue strike commits the pending wolf attempt before sending success. Every successful feed commits the spawn CAS and existing Character bag+roster CAS in one transaction. Completion atomically tombstones the life and clears the pending state; duplicate/stale instances cannot debit food or grant ownership independently. No separate pet roster. Active IDs restore on room startup before simulation, skipping the matching authored spawn; expired attempts follow normal wall-clock recovery/reservation rules (offline time counts). Dynamic creatures restore at the last committed action position. Fresh spawn IDs use UUIDs. This does not make the entire creature world persistent. Damage/death changes lock the life until invalidation commits; the ordinary damage path itself is not a durable global transaction. Tombstone retention/cleanup and multi-room world coordination remain later operational considerations. New migration is authorized solely for restart safety and must not be applied to production before approval.

Independent two-client smoke jobs now kill and restart the disposable server process after a partial feed and after completion for both species. They check original life identity, absence of a duplicate authored animal, retained food/roster, exclusive ownership, continued affinity, and consumed-life replay rejection. PostgreSQL tests additionally check stale replica CAS rollback. Existing baseline regression is unchanged. Exact-head CI required. No donor code or assets added; the file-level license gate above still applies. No P10/merge/deployment.


## INT-02 follow-up
All changes native; no new donor source or dependencies. New migration adds field lease and cleanup index. Scope: one shared persistent field, with database-clock 8s lease, 2s heartbeat, and fenced spawn transactions. Restart may take up to one lease window before accepting joins. Conflicting historical authored-home records fail closed rather than silently dropping paid claims. Death invalidation and new HP are committed before damage publication, rewards, and combat success feedback; direct and status damage share the gate. Durable multiattack damage is accumulated per action to avoid dropping later hits under the spawn lock. Death retires the old life; field chicken/wolf respawn uses a new UUID. Old nonprojected records are cleaned after 24h, up to 500 per sweep; active IDs and recent tombstones remain. A database failure quarantines ambiguous lives until room reload. This closes the taming resurrection gap, not a general exactly-once loot/XP guarantee: a crash after durable death but before ordinary reward writes can still lose a reward. A single field room is the deliberate deployment constraint; this is not sharded-world support. No merge/deploy. QA must rerun combined CORE/INT and migration tests, including Neon-backed runtime.


### INT-02 reconnect correction
First exact-head chicken smoke proved exclusive second-room rejection, then failed on a matchmaker socket timeout after SIGKILL: the 8s lease recovery exceeded the client HTTP deadline. Keep the 8s fenced lease and 2s heartbeat, but wait at most one observed database lease window before server readiness, and cap room acquisition retries at 1.5s. This makes recovery available before join and rejects a healthy competing room promptly. No lease stealing, no relaxed checks, no retry masking a failed assertion. Exact-head workflows rerun.
