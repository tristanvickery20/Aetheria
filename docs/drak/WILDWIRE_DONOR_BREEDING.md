# Wildwire donor tranche 1: creature breeding and inheritance

Upstream: https://github.com/Noisemaker111/jgengine/tree/9fac6f418af35cafea82685d5e8a794d53c2332f

Apache-2.0; existing LICENSE and NOTICE are retained in docs/third-party/jgengine. Only first-party TypeScript mechanics and tests are included, no assets or Wildwire-specific content. Source files retain original logic and carry pinned attribution and modification notices.

This isolated tranche vendors the breeding lifecycle, stat inheritance, mutations, and deterministic RNG plus their transitive pure utility dependencies. The upstream tests are adapted from Bun to Vitest with local ESM import paths; their behavioral assertions remain unchanged. No runtime integration, schema changes, dependencies, hotbar changes, or deployment. Tests must run before integration. Server-side creature ownership, eligibility, persistence, world spawning and authoritative validation will be supplied by the later creature phase; the vendor kernels alone do not implement these features in Drak.

Do not replace existing Drak engram, crafting, harvesting or building systems. Compare donor implementations against their current contracts and import only missing capabilities. Do not merge this branch until Phase 20 is complete and the integration target is agreed.

## Files
- games/fernwild/src/engine-local/inheritance/inheritance.ts -> packages/shared/src/vendor/jgengine/inheritance.ts
- games/fernwild/src/engine-local/breeding/breeding.ts -> packages/shared/src/vendor/jgengine/breeding.ts
- packages/core/src/stats/statPool.ts -> packages/shared/src/vendor/jgengine/statPool.ts
- packages/core/src/rules/predicate.ts -> packages/shared/src/vendor/jgengine/predicate.ts
- packages/core/src/time/cooldown.ts -> packages/shared/src/vendor/jgengine/cooldown.ts
- packages/core/src/time/stateSchedule.ts -> packages/shared/src/vendor/jgengine/stateSchedule.ts
- packages/core/src/math/scalar.ts -> packages/shared/src/vendor/jgengine/scalar.ts
- packages/core/src/random/rng.ts -> packages/shared/src/vendor/jgengine/rng.ts
- games/fernwild/src/engine-local/inheritance/inheritance.test.ts -> packages/shared/src/__tests__/jgengineInheritance.test.ts
- games/fernwild/src/engine-local/breeding/breeding.test.ts -> packages/shared/src/__tests__/jgengineBreeding.test.ts
- games/fernwild/src/engine-local/breeding/simpleDogBreeding.test.ts -> packages/shared/src/__tests__/jgengineSimpleBreeding.test.ts
