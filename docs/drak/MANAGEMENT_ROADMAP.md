# Tales of Drak — management roadmap and delivery priorities
**DRAK-MGR-002 | Owner-adopted management realignment | 2026-12-18**

This is the standing planning reference for MANAGER, CORE, INT, QA, INFRA and any art/content agent. Read it together with MASTER_GAME_DESIGN.md, DESTINY_DESIGN_PILLARS.md, SURVIVAL_CRAFTING_BUILDING.md, OPEN_SOURCE_REUSE.md and DEVELOPMENT_STATUS.md. The latest explicit owner decision and assignment constraints take precedence. This document sets sequencing and working policy, not new gameplay acceptance or a blanket authorization to merge, deploy, incur costs, or start all proposed work.

## North star
A persistent third-person, dark-fantasy cooperative RPG for a private group of 4–6, built on Aetheria. ARK's freedom (gather, learn recipes, craft, build, tame), Skyrim's authored world and exploration, SWTOR's real-time targeted classes and abilities, D&D's rules depth, and Destiny 1's atmosphere, meaningful loot and social adventures. Character depth, distinct builds and readable Gothic interface matter. Make a world to inhabit rather than a checklist. Preserve earned achievement, meaningful grinding and specialization without forcing daily chores, making rare gear mandatory, or invalidating ordinary gear. Quests provide direction, survival provides freedom, and progression connects both.

Core loop: explore → gather/fight → craft/build/prepare → quest/dungeon/obtain distinctive loot → improve character and companions → explore farther. The same shared inventory, equipment, recipes, creature ownership, combat and persistent world must support the loop. No terrain digging or runtime geography rerolls; resources regenerate at fixed authored sites. No broad NPC worker recruitment. No MMO architecture or new engine. Keep iPhone and PC playable. Preserve budget and data.

## Current handoff (snapshot, not a live state claim)
At management review, integration `drak/hosted-preview` was `710d94c8`; PR #23 head `6e77bfe17f9ba35dd3d1b3555e29605e1a965052` was approved for consolidated private staging, not final release. PRs #15–23 remain a stacked integration series pending physical acceptance; verify latest repository state on each resumption. Earlier CORE-02A–H and INT-02 are integrated per prior acceptance. Mobile performance, viewport correction and seven corrective interface/usability phases have engineering/QA staging acceptance; actual physical controls, sustained performance, and complete current-application 3D chicken and wolf taming remain required. Staging recovery was reported, actual owner login/playability still needs confirmation. Do not equate cumulative assertions, software renderer FPS or reports with physical acceptance.
- Existing functional foundations: multiplayer, persistence, Fighter/Wizard, resource harvesting, learning, crafting, construction, inventory/equipment, taming chicken and wolf. Retain these; inspect actual code and remaining limitations, do not restart.
- Tamed roster does not yet implement active companions, commands or riding.
- Keep QA-02JG-01/02 and all existing release gates: iPhone ≥30 FPS, PC ≥60 FPS, ≥15 active minutes each, zero active gaps >250ms, server tick p95 strictly <50ms, actual 3D taming, native controls and saved state. No new retries or app changes purely to inflate pass counts. Prior P2 native WebKit issue remains documented.
- Login presentation proposal CORE-02K (Ancient Kingdom) is on hold; recover it only if the owner resumes. Authentication error handling, if a proven blocker, is separate from aesthetics.
- Consolidate the accepted stack in dependency order once final gates and management authorization are satisfied; do not bypass or silently squash away reviewed evidence. No changes to production or existing player records.

## Ordered roadmap (phase labels are management sequencing, not claims of completion)
| Phase | Scope and exit criteria | Lead |
| --- | --- | --- |
| 02 — Finish foundation | Verify actual login and physical playability; isolate proven issues, meet existing acceptance gates, consolidate approved stack with a known-good rollback and verified private preview. | CORE / QA / INFRA |
| 03 — Companions | Connect current saved pet roster to actual world presence, follow/stay/guard/attack commands, species behavior, persistent ownership, and a rideable creature. Third tameable species by slice exit; preserve current taming transactions. | INT |
| 04 — Combat | Responsive abilities/weapon feedback, safe action economy, conditions, spellcasting, enemy aggro/roles/telegraphs; existing D20 math and character rules retained unless an approved change demands otherwise. | CORE / INT |
| 05 — Survival economy | Meaningful tools, renewable materials, recipe progression, physical discipline stations, consumables, equipment and shelter. Expand the existing catalog only where it benefits gameplay; require exact transactions, ownership and persistence. | INT |
| 06 — Progression | Complete approved class and race scope with distinct abilities/builds, advancement and equipment choices. Reuse shared rules, do not create seven separate engines. Level 1–5 slice. | CORE |
| 07 — World foundation | One authored, memorable field/town/cave region first, stable region data, navigation, loading and reusable map/content tools. World size can grow after connected play is good. | INT |
| 08 — RPG content | Real NPC services, branching dialogue/quests, checks, story discovery, factions where approved, secrets and meaningful rewards. Connect to crafting/combat/exploration. Original family lore only; placeholders labeled. | CORE / INT |
| 09 — Dungeons | One complete cooperative dungeon encounter loop with real enemies, roles, puzzles/telegraphs and boss-specific rewards; repeatable adventures without mandatory matchmaking or second simulation. | INT |
| 10 — Itemization | Named distinctive items, location-specific drops, unique authoritative effects, useful sidegrades, earned acquisition and prestige. Preserve bounded D20 math, ordinary gear, and one economy. | CORE |
| 11 — Visual identity | Cohesive models, equipment, creatures, structures, environments, animations, sound and Gothic UI. Licensed assets, low mobile cost, actual in-game screenshots. Pipeline work can proceed in parallel earlier. | ART / CORE |
| 12 — Campaign acceptance | Complete connected first slice, 4–6-player regression, device performance, balance, role interactions, save/restart safety and final staging acceptance before any authorized release. | QA / INFRA |

The sequence expresses dependencies and priorities, not a strict serial queue. Prepare independent donor research/content/assets in parallel, and run bounded nonconflicting implementation assignments after management authorizes them. A later phase may provide a small prerequisite to an earlier phase. Do not block all useful research just because physical release acceptance is pending. No expansion onto unapproved shared code or unsafe integration before the base is resolved.

## First playable Drak region: existing approved scope
- Levels 1–5, Elf / Variant Human / Dwarf / Orc; Fighter / Wizard / Cleric / Warlock / Rogue / Barbarian / Ranger.
- One town, one outdoor zone and one cave/cooperative dungeon, at least five meaningful quests and at least eight functioning hotbar abilities as minimum proof.
- 10–20 meaningful recipes as original slice target (do not delete established recipes to fit an arbitrary cap); specialized stations, engrams, gathering and building with persisted structures/storage.
- Three tameable creatures, a visible functional pet and one rideable mount with retained ownership.
- Actual role-aware combat, equipment, recognizable worthwhile rewards, original/licensed atmosphere and saved progress; 4–6 player campaign support on iPhone and PC.
- Grow region by region; longer-term specialization, breeding, further dungeons, secrets, regional events and prestige are later opportunities, not automatic scope mandates. No new canon or final numeric balance without the appropriate owner decisions.

## Acquisition-first development
The file-level research inventory and pinned refs in OPEN_SOURCE_REUSE.md are the detailed donor source of truth. Existing adaptations already include licensed JGengine core resource, technology and socket-based placement logic. Reuse rather than reimplement when adaptation is cheaper and compatible, including coherent small subsystems rather than gratuitously fragmenting them. Compare existing Drak/Aetheria first and do not import code merely to meet a reuse quota.

| Candidate | Priority extraction target |
| --- | --- |
| levy-street/world-of-claudecraft | Pet commands, threat/enemy behavior, spells/effects, dungeon validation/run progression, profession logic, world/content tooling and optional menu presentation. MIT code; exact assets separate. |
| Noisemaker111/jgengine | Apache-2.0 first-party core resource/tech/crafting/placement/threat/vitals modules. Fernwild/Wildwire game-specific code and media remain license-gated; seek permission or use only clearly licensed modules and independently implement general behavior. |
| Island Survival | Snap geometry, modular pieces, walkable surfaces, stairs, storage/shelter, relevant tests. Do not import local-only save physics/controller wholesale. |
| GUTS / Overworld / T5C | Loot selection, quests, NPC scheduling, behavior trees, navigation/avoidance, world streaming and enemy state machine examples. Only selected compatible modules. |
| BattleCast / 5e SRD | Isolated rule functions, conditions, concentration and licensed data. Reconcile editions with existing Drak rules, avoid a second combat engine. |
| Net Forge / Dungeon Forge / 3D Map Creator | Deterministic encounter/room helpers, offline authored map export, collision/region validation. No new renderer/networking or runtime world rerolls. |
| Brackenwake, Quaternius, KayKit, Kenney, Game-icons.net, existing Gothic art | Select compatible licensed models, animations, assets and UI primitives; optimize for phone, retain attribution and do not copy proprietary game artwork. |

For each adoption: inspect exact source and revision, rights/NOTICE and media licensing, dependencies, code quality, state ownership, compatibility, tests, cost and mobile impact. Record native-vs-donor choice, exact files used, pinned revision, license/attribution, adaptation and evidence in the relevant phase note and OPEN_SOURCE_REUSE.md as appropriate. No unlicensed or proprietary code/assets, no unapproved copyleft obligations or remote dependencies, no wholesale donor framework/engine. Preserve Aetheria networking, React/Three client, authoritative shared definitions, current PostgreSQL/Redis, inventory and save IDs. Use original Drak content and design.

## Delivery operating policy
- MANAGER: decides priorities, assigns uniquely identified scopes, tracks dependencies, hands off consolidated visual/playtest milestones and authorizes integration per existing gates.
- CORE: owns native application changes, UI/integration, performance and gameplay correctness. Complete one coherent milestone; don't turn trivial adjustments into separate approval cycles.
- INT: proactively identifies, inspects and adopts eligible donor functionality; work on separately assigned non-overlapping modules/branches. Coordinate shared contracts with CORE before changes.
- QA: independent, risk-based review; targeted regressions for touched behavior, validate retained evidence when exact application equivalence proven. Full-client matrices at integration milestones or when risks demand it; do not claim skipped tests passed, lower critical gates, or dismiss differential regressions. Track nonblocking findings separately.
- INFRA: existing private staging, verified commit/asset versions, database isolation, durable backups and performance evidence. Avoid fatal diagnostics and additional spend. No unauthorized deployments or production changes.
- ART: licensed original/eligible asset library, coherent style map, efficient formats, actual rendering evidence; keep separate from gameplay source until integration agreed.
- Assign clear file/domain ownership, baseline pins, dependencies and acceptance checks. Avoid overlapping edits and permanent stacked branches; coordinate consolidation after QA. Protect last verified staging/production versions.
- Autonomous completion: recover current repo, existing evidence and work in progress; troubleshoot genuine failures independently. No repetitive progress-only handoffs or scope creep. Consolidate tests, preserve valid checks, and use targeted rechecks for demonstrated defects. Document failed attempts and limits.
- P0/P1 safety, persistence, core playability, or proven regression blocks integration/release; P2 can be carried with written independent QA disposition unless explicitly designated a release gate. Physical device requirements remain mandatory.
- Every report starts and ends with assignment ID and revision, records actual changes/reuse, exact SHA/PR/test/deploy status, unresolved risks and next responsible agent. Only ask the owner for necessary creative decisions, approval/permissions, or actual playtesting. Default no extra spend.

## Immediate management priorities
1. CORE: finish only proven foundation corrections; preserve accepted candidate until approved changes.
2. INT: companion donor acquisition and, when assigned, an isolated coherent companion implementation.
3. QA: physical release acceptance remains pending; coordinate one consolidated playtest rather than repeating already accepted automation.
4. INFRA: keep verified private staging playable and preserve all data, supply/check exact deployed link.
5. ART: compatible licensed asset inventory in parallel, no uncontrolled imports.
6. Login overhaul deferred unless owner reauthorizes.

Reference: DRAK-MGR-002 roadmap realignment adopted when owner requested it be added to recurring sources. This is documentation, not evidence of newly implemented or deployed work.

**END ROADMAP: DRAK-MGR-002**
