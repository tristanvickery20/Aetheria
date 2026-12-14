# P7 donor audit and integration gates

Audit snapshot: Phase 20H verification e98ef855b81e68176ca859da972bee28573d0196; donor base 2b67c205d3c4df2f6663a6f716a91f24b22f8e3a. The donor branch is additive only and must not overwrite ongoing Phase 20 changes. P1–P6 are staged source ports, not playable features. No claims of test success until actual results.

| Domain | Existing Drak implementation | Decision |
|---|---|---|
| Fixed map and renewable harvesting | shared/drakGathering.ts: authored IDs, budgets, respawn timestamps, suppression, tools, range and revisions | Keep. No donor node runtime replacement. |
| Engrams | shared/drakEngrams.ts: character-specific learned recipes, prerequisites, levels, points and revision validation | Keep. Skip unlockPoints import. |
| Crafting | shared/drakCrafting.ts: single batch, transactional plan, recipe ownership, materials, station access | Keep. Timed queue and cancellation/reservation are future gap; evaluate JGengine packages/core/src/work/jobQueue.ts. |
| Discipline benches | shared/drakCrafting.ts and drakBuilding.ts: hand, woodworking, cooking, smithing, leatherworking and proximity | Keep. Add fuel/production only for content that actually requires it. |
| Building | shared/drakBuilding.ts: 4m grid, foundations/walls/doors/roofs/fixtures, support, kits, occupancy, collision and caps | Keep. Later evaluate JGengine buildSockets.ts and baseBuilding.ts for multi-storey, stairs, broader snap shapes and support/removal. No replacement of fixed map, no structural simulation by default. |
| Storage | shared/drakStorage.ts: bounded owner storage and transactional revisions | Keep; party permissions are a later explicit integration decision. |
| Nutrition | shared/drakFood.ts, server DrakFood.ts and Phase 20 UI | Phase 20 owns this; compare spoilage, durability and temperature only after acceptance, do not change during donor work. |
| Companions | shared/companions.ts existing legacy catalog and roles; P1-P3 isolated donor kernels | Integrate existing companion identity with ownership, tame/breed, commands, persistence and replication; no second pet runtime. |
| Combat | shared/drakCombat.ts, server CombatService.ts and Phase 20 contextual controls | Keep D&D damage/action rules. P4 threat policy atop one threat table, integrate only after current controls pass. |
| Quests | server services/Quest.ts; shared/quests.ts; client QuestLog/QuestTracker | Extend existing service with P5 objective model and migrations, no second journal. |
| Dungeons | WorldRoom.ts endless dungeon handlers and DungeonUI | P6 kernels need real party-isolated room/claim lifecycle; do not duplicate reward state. |
| Farming | server FarmingService.ts legacy implementation | Inspect live Drak inventory and authoritative crop operations before adapting donor crop production. |

## Integration sequence
1. Run branch-only shared compilation and tests; fix failures before merging any runtime.
2. Recheck current Phase 20 head and compare additive paths against integration target. Keep all existing save data; avoid wholesale merges from older branch.
3. Integrate taming as first vertical slice: one existing eligible species, trusted hit/torpor, diet consumption, ownership, persistence, reconnect and two-client contention. Then companion commands and AI. Breeding follows stable ownership and creature state.
4. Add missing threat policy where current combat mode needs it; no change to D&D formulas or approved immediate combat exit.
5. Extend quest service and then party-isolated dungeons, each behind its own acceptance gate.
6. Later survival refinements: crafting queue with transactional reservation/refund, tool durability, spoilage with per-stack timestamps, and expanded building shapes when requested by roadmap. Avoid feature bloat.

## Test gates
Shared TypeScript build and Vitest suite first. Then target-branch full server/client CI and real two-client runtime tests for every integrated feature. No deployment or user playtest for pure source ports. The verification workflow runs only for this donor branch; no credentials, publishing, database, or deployment. Its success would verify shared compilation and tests, not full runtime integration.
