# Wildwire donor tranche 3A: creature behavior

Upstream: https://github.com/Noisemaker111/jgengine/tree/9fac6f418af35cafea82685d5e8a794d53c2332f. Apache-2.0; existing LICENSE and NOTICE apply. Ported companion roster and intent resolution (follow/stay, passive/neutral/aggressive), mob wander/chase/engage/leash/evade and threat table. Three upstream test files are adapted to Vitest. Imports local; production environment helpers extracted without engine runtime. No runtime integration or changes to existing Drak AI or controls.

Do not import the full Wildwire creatureDriver or creatures.ts: these rely on GameContext, scene, collision and movement systems. Later adapters must supply authoritative owned-creature checks, hostile target eligibility, position and movement execution, line-of-sight/perception, combat rules and persistence validation. Supply seeded RNG on the server. Use existing Drak AI where adequate; compare JGengine threat with ClaudeCraft before choosing a single authority. Tests not run as part of import.

- games/fernwild/src/engine-local/ai/mobBrain.ts -> mobBrain.ts
- games/fernwild/src/engine-local/scene/companion.ts -> companion.ts
- packages/core/src/ai/threat.ts -> threat.ts
- packages/core/src/random/resolveRng.ts -> resolveRng.ts
- packages/core/src/scene/entityStats.ts -> entityStats.ts
- packages/core/src/scene/roster.ts -> roster.ts
- packages/core/src/devtools/saveEndpoint.ts -> buildEnv.ts
- games/fernwild/src/engine-local/ai/mobBrain.test.ts -> jgengineMobBrain.test.ts
- games/fernwild/src/engine-local/scene/companion.test.ts -> jgengineCompanion.test.ts
- packages/core/src/ai/threat.test.ts -> jgengineThreat.test.ts
