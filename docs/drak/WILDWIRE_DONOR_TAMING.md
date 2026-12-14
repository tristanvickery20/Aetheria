# Wildwire donor tranche 2: taming

Pinned upstream: https://github.com/Noisemaker111/jgengine/tree/9fac6f418af35cafea82685d5e8a794d53c2332f. Apache-2.0; retain existing LICENSE and NOTICE. Source mechanics and original vitals/dose tests ported to local ESM/Vitest. New test fixtures use hypothetical wolf/deer diets rather than copying Wildwire's robot species catalog. Fixture numbers are not balance decisions. Upstream robot-specific constants remain unused until adapted; none are registered as game content. No runtime imports, dependencies, database, controls, or deployment changes.

Before integrating: run shared typecheck and tests, then define server-authoritative ownership, inventory transactions, hit validation, range checks, creature eligibility, bounds on timing/levels, persistence validation and one-time reward/ownership transitions. The donor's snapshot restore must not be exposed to untrusted clients. Inspect whether completing/waking in the same tick and repeated feeding correctly obey our intended rules. Do not merge before reconciling Phase 20.

- games/fernwild/src/game/knockoutTaming.ts -> knockoutTaming.ts
- games/fernwild/src/game/data/taming.ts -> taming.ts
- games/fernwild/src/engine-local/stats/doseTable.ts -> doseTable.ts
- packages/core/src/stats/vitals.ts -> vitals.ts
- packages/core/src/progression/leveling.ts -> leveling.ts
- packages/core/src/progression/statGraph.ts -> statGraph.ts
- packages/core/src/stats/statModifiers.ts -> statModifiers.ts
- packages/core/src/stats/vitals.test.ts -> jgengineVitals.test.ts
- games/fernwild/src/engine-local/stats/doseTable.test.ts -> jgengineDoseTable.test.ts
