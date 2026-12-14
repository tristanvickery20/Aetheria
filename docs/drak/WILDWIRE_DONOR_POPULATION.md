# Wildwire donor tranche 3B: population and temperament

Upstream: https://github.com/Noisemaker111/jgengine/tree/9fac6f418af35cafea82685d5e8a794d53c2332f. Apache-2.0; existing LICENSE and NOTICE apply. Ported pure temperament decisions and population scheduling/respawn logic, deterministic picks and paced scheduling. Two upstream test files adapted to Vitest. Perception and navigation imports are type-only extracts, not replacement systems. Tests have not been run. No runtime integration.

Later integrate via server-authoritative fixed authored spawn regions, bounded caps and respawn budgets, terrain-valid authored spawn candidates, persistence, and existing movement/collision. No procedural replacement of the authored map. Perception/line-of-sight and faction eligibility remain Drak responsibilities. Existing harvesting and combat untouched.

- games/fernwild/src/engine-local/ai/populationDirector.ts -> populationDirector.ts
- packages/core/src/ai/temperament.ts -> temperament.ts
- packages/core/src/random/pick.ts -> pick.ts
- packages/core/src/time/pacedSchedule.ts -> pacedSchedule.ts
- packages/core/src/sensor/perception.ts -> perceptionTypes.ts
- packages/core/src/nav/navGrid.ts -> navTypes.ts
- games/fernwild/src/engine-local/ai/populationDirector.test.ts -> jgenginePopulationDirector.test.ts
- packages/core/src/ai/temperament.test.ts -> jgengineTemperament.test.ts
