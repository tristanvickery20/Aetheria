# TALES OF DRAK
## Master game design specification
**Revision 1.0 • December 8, 2026 • Aetheria reboot**

This document consolidates recovered original design decisions and the current reboot direction. It is the source of truth for subsequent AI-assisted implementation, not evidence that any new feature has been built. Later explicit owner decisions override earlier prototype assumptions. The old Godot/Skelerealms implementation is abandoned; only its design intent and historical content data are retained.

### Status conventions
- **LOCKED:** explicit owner requirement or approved visual direction.
- **TARGET:** recovered design goal; details may still need approval.
- **PROPOSED:** implementation recommendation, not an owner-approved gameplay rule.
- **OPEN:** missing decision or unavailable original detail. Do not invent a final answer.

## 1. Product vision and pillars
**LOCKED:** A playable, third-person 3D dark-fantasy survival RPG for a private group of 4–6 players, with cooperative gameplay supported from the first working foundation. Start with an existing playable open-source game, Aetheria, rather than a new engine. The owner's role is creative director and playtester; they must not write code, edit configuration files or operate a terminal. Additional development budget target is $0 beyond the existing subscription. Reuse free assets and existing hardware. No MMO or live-service architecture.

Creative influences are design references, not assets or code to copy:
- Skyrim/Bethesda: exploration, town and dungeon discovery, NPCs, quests, factions, environmental storytelling, character creation.
- SWTOR: real-time third-person targeting, ability hotbars, cooldowns, roles and cooperative encounters.
- D&D 5e: character statistics, races, classes, progression, checks, saves, spellcasting, action economy.
- ARK: gathering, crafting, taming, riding and modular building.
- Family-created campaign: original setting, characters, geography, history and narrative. Do not invent major lore in its place.
- Destiny 1: a world players inhabit, memorable named loot, activity-specific rewards, social home, interconnected progression, cooperative discovery and rituals. See section 16 and [Destiny-inspired design pillars](DESTINY_DESIGN_PILLARS.md).

Retain the original five pillars: restrained dark-fantasy tone; small-group co-op; character expression (race, class, subclass, gear, pets, mounts, housing); useful integrated world interaction; modular growth. Mechanics and usability matter more than visual fidelity, but the perspective and HUD identity are important. Never ship a broken playable build in exchange for more theoretical systems.

## 2. Presentation and camera
**LOCKED:** Proper behind-character third-person 3D. Not top-down, isometric, Terraria-like or a 2D game. A dark medieval-fantasy mood rather than bright anime, cartoon blocks or exaggerated visual clutter. World materials include aged wood, stone, iron, bone, hide and subdued cloth; silhouettes must remain legible.

**TARGET:** A Skyrim/SWTOR-like camera and controls, with character visible in the world. Desktop movement via WASD, mouse-controlled camera and scroll-wheel zoom, enemy targeting and interaction. Adjustable sensitivity and camera distance; prevent camera clipping where possible. Exact default offsets, targeting rules, bindings, jumping and camera behavior are not recovered final decisions. Do not create a full art pipeline before proving the base game works.

**PROPOSED:** Reuse Three.js rendering; replace procedural models gradually with free, properly licensed humanoid models, medieval architecture, vegetation and animation sets. Preserve collision, animation-state mapping, navigation and network synchronization when changing visuals. Track asset sources and licenses; no paid assets without approval.

## 3. HUD: approved visual reference
**LOCKED:** The owner explicitly selected the supplied gothic HUD image as the target layout. Use `design-reference/approved-hud.webp` as the reference. The underlying 3D world occupies the clear central area. The image is a design reference, not a functioning overlay or a source of approved numerical balance values.

*The approved HUD image is included in the complete preparation package.*

| Region | Required design |
|---|---|
| Top left | Player portrait, name, level, class/subclass, health/resource bars, active status icons and timers. |
| Top center | Slim compass with direction markers and objective indicators. |
| Top right | Selected enemy/target portrait, name, level/type, health, effects. Hide when no target, subject to design review. |
| Right side | Compact active quest/objective tracker. |
| Bottom center | Two horizontal rows of 12 ability/item slots (24 total); illustrated icons, key labels, cooldowns, active/selected state, stack counts, unavailable states. |
| Directly below hotbars | Action, Bonus, Reaction and Move trackers; diamond-style indicators and ornamental central divider. |
| Left edge/lower left | Vertical quick-access rail for character/inventory, journal and communication; menu and hotkey help. |
| Bottom right | Companion portrait, identity and level; companion commands, including follow/stay/passive and other context-dependent actions. |

Style: dark worn-metal frames, black/charcoal surfaces, restrained antique gold, crimson HP, blue or class-specific resource colors, illustrated ability art, readable serif-like display labels. Keep readable contrast and sufficient hit targets. The main view must remain unobstructed. Do not permanently add a minimap in place of the approved compass. The reference shows sample names, levels, health values, duplicate labels and apparent keybinds; these are illustrative, not canon or a final binding map. The earlier eight-ability milestone means eight functional abilities, not a reduction of the visible HUD capacity.

**PROPOSED behavior:** Each hotbar slot is a reusable component bound to an actual ability or item ID. Drag/drop or assignment, keyboard and touch activation, server-confirmed cooldown and resource availability, tooltips, cast/disabled/selected state. Never fake readiness indicators in the production HUD. A separate preview route may use explicitly labeled fixture data for phone-based design reviews.

## 4. Character creation and progression
**LOCKED first Drak vertical slice:** Level range 1–5. Exactly these playable races and classes; no additions until the owner changes scope.

| Races/species | Classes |
|---|---|
| Elf | Fighter |
| Variant Human | Wizard |
| Dwarf | Cleric |
| Orc | Warlock |
| | Rogue |
| | Barbarian |
| | Ranger |

**TARGET:** Skyrim-inspired preset character creation: choose race, class, name, appearance and curated presets rather than a full face sculptor. Class/subclass identity, starter equipment and advancement should matter. Equipment and crafted items complement leveling. Subclasses extend base classes rather than duplicate entire implementations. The original final subclass list, exact race traits, background/feat rules, appearance presets, ability-score assignment method and advancement schedule were not recovered; leave them open. The example Rogue (Assassin) in the HUD is visual reference data, not approval of a complete subclass catalog.

Original early prototype classes Warden, Veilstrider and Gravebound; subclasses Ashen Guard, Night Prowler and Bone Scholar; species Human, Draeven and Stonekin were scaffolding. Preserve these historical records, but do not activate them as additional playable options or use their invented stat system over the later approved D&D-style direction.

## 5. Combat and rules
**LOCKED:** Real-time SWTOR-style ability-button/hotbar combat. Not turn-based. Cooldowns are expected. D&D action economy forms the rules backbone and must be represented in the HUD. Co-op encounters must involve shared enemies and shared world state, not isolated fights that only appear multiplayer.

**TARGET rules coverage:**
- Six familiar ability scores (Strength, Dexterity, Constitution, Intelligence, Wisdom, Charisma), their modifiers, proficiency, armor class, HP, hit dice, saving throws, checks and passives.
- Attacks, damage, relevant conditions, spellcasting, rests, class features and advancement. A D&D-compatible approach should use licensed/open rules text where required; write original wording and content where needed.
- Action, bonus action, reaction and movement costs, alongside real-time cooldowns. Clearly communicate whether an ability is usable and why it is not.
- Equipment, melee/ranged and spell attacks, tactical enemy roles (melee, ranged, elite, boss), coordinated party roles and encounter mechanics.

**OPEN:** Which D&D edition/revision and specific rule exceptions to use, exact real-time replenishment/round duration, whether cooldowns are per-ability or global, how many actions are available per interval, timing of reactions, movement budget/continuous motion relationship, how initiative translates, hit/crit formulas, spell slot/rest economy, threat, interrupts, death/respawn, friendly fire and respec rules. Do not interpret the number or color of diamonds in the reference as confirmed balance. Design a small real-time action-economy proof with owner review before replacing base combat. Combat state, ability resolution and rewards must be authoritative on the server; visuals and responsiveness belong on the client.

**PROPOSED implementation:** Keep Aetheria's working combat and progression during the baseline. Introduce a separate, tested Drak rules layer gradually; avoid mixing incompatible old and new rules silently. Start with one functioning class loop and validate movement, attack, support ability, cooldown, death/recovery, effects and two-player combat before widening to all approved classes.

## 6. World, NPCs, quests and lore
**LOCKED:** Use the family's original campaign lore when provided. Do not invent major factions, gods, historical events, cities or story canon. Keep unapproved content in a clearly labeled test/placeholder namespace.

**TARGET:** The world feels old, fractured, dangerous and somewhat mournful; ruins, keeps, caves and blighted wilds fit the mood. Small explorable zones, towns, dungeons, a handful of NPCs, meaningful interaction, faction/relationship potential, quests, rewards and persistence. NPCs should be able to grow into schedules, services, dialogue and faction roles. D&D-style checks may be used in interaction, exploration and quest resolution. Earlier Skelerealms responsibilities (entities/NPCs/factions, inventory, equipment, loot, persistence, transitions and schedules) are feature goals, not a mandate to port Skelerealms.

Historical test content includes Weeping Crypt, Barrow Rat, Ashen Revenant and Crypt Watcher, preserved in the archived design JSON. These were prototype names and are not established family-campaign canon. The actual campaign map, names, locations, faction histories and quest scripts have not been recovered. They require owner-supplied notes; use neutral placeholders until then.

## 7. Gathering, crafting, inventory and equipment
**TARGET:** Gathering and crafting should connect directly with exploration, equipment and survival rather than act as unrelated minigames. Use resource nodes, item IDs, recipes, tools and lightweight station requirements. Starter crafting tools explicitly named in the prior plan: Woodcarver's tools, Leatherworker's tools and Alchemist's Kit. First Drak slice: 10–20 recipes. The exact recipe list and balancing are open; historical recipes remain reference data only.

Keep inventory, equipment, stack counts, consumables and loot persistence. Reuse inherited systems where they pass baseline testing. Crafting consumes defined item quantities and creates outputs consistently on the server. Prevent duplication from simultaneous requests, disconnects and retries. Use stable IDs, explicit schemas and migration-aware data. Preserve item identity when replacing icons or model art.

## 8. Housing, survival, pets and mounts
**TARGET:** ARK-inspired gathering, taming, riding, ownership and modular shelter-building, at a modest scale rather than an entire survival sandbox. Data-defined snapping pieces, clear snap categories, small homes, camps and utility structures. Later goals can expand housing and building once the core loop works. No early structural-integrity simulation, massive settlement management or territory-control system. Persistent ownership and shared building state are necessary for playable co-op when building ships.

Taming should include creature behavior, faction/ownership and appropriate D&D checks; exact taming methods, difficulty, resource cost, pet limits and survival meters remain open. Target three tameable creatures in the vertical slice, with a pet and a rideable mount as early validation of the concept. Companion commands and visible pet state connect to the approved HUD. Confirm inherited taming, mounts, crafting and housing actually work before extending them.

## 9. Multiplayer, persistence and accessibility
**LOCKED:** Multiplayer from the beginning, with a target group of 4–6. Earlier Godot prototype instructions to defer multiplayer are superseded. A private host/join session, not an MMO. Preserve offline/local hosting as a preference where practical, but multiplayer must work before Drak-specific expansion.

**TARGET:** Shared characters and enemies, combat outcomes, effects, NPC/quest state where appropriate, loot ownership, gathering, crafting, pets, housing, dungeon entry and saved state. Validate with two clients first, then increase toward 4–6. Decide shared-versus-personal quest progression, loot policy, permissions and persistence model before implementing affected systems. Reconnecting should not lose valid progress or duplicate rewards.

**LOCKED workflow:** Owner is primarily on iPhone and cannot routinely perform desktop tests. The frontend must have an accessible browser preview. Owner should be able to review UI and provide feedback through Safari without code, shell commands or dependency installation. Full mobile optimization is not required for the first milestone.

**PROPOSED:** A mobile landscape review mode with touch movement, camera drag, tap targeting and hotbar interaction; use safe-area insets and avoid overlapping controls. Provide desktop-layout fixture preview and genuine multiplayer build separately, clearly identified. Automated desktop browser tests and screenshots should catch regressions independently of owner availability. A hosted frontend alone does not prove multiplayer; it needs a reachable compatible server.

## 10. Technical reboot plan
**LOCKED:** Fresh Aetheria-based project, no old Godot code migration. Existing public Aetheria source: https://github.com/mositron/Aetheria. The previous research identified TypeScript, Three.js, React, Node.js, Colyseus, SQLite/Prisma, Vite and pnpm; verify the actual checked-out revision, dependency requirements, license, folder layout and startup commands before relying on this. Treat documented features as claims until exercised. Keep upstream attribution and third-party notices; confirm distribution rights for both code and assets.

**PROPOSED architecture:** Retain proven client/server/shared boundaries; server owns game state, client owns rendering/input/HUD, shared code defines schemas and common rule definitions. Prefer typed, data-driven content with stable IDs, one responsibility per module, small adapters rather than engine rewrites. Add tests before invasive changes. Use locked dependencies, reproducible builds, versioned saves, backups and migration tests. Separate secrets from committed code; never expose server credentials in a browser bundle.

Hosting target: no new subscription. Browser preview for phone review; a separate persistent Node/WebSocket-capable server for actual play; local Windows hosting as fallback. Vercel for frontend previews, not an assumption that its request-based runtime can host the persistent game server. Provider limits, cost, cold starts, connectivity and PC performance need verification. GitHub Actions or equivalent checks within free quotas. Do not claim a free production server before proving the selected configuration.

## 11. Scope and acceptance milestones
The original vertical slice, recovered from the April 29 design notes, is the first **Drak-specific** content milestone, not the first launch of unmodified Aetheria.

| Milestone | Exit criteria |
|---|---|
| 0. Baseline | Pin upstream revision, confirm license, install/build cleanly, open browser, create/load a character, two clients enter the same zone, see each other and fight the same enemy, verify persistence. Record inherited features and failures. |
| 1. Delivery | Reproducible launch and deployment, automated checks, stable version and rollback, iPhone-accessible review page. |
| 2. Controls | Proper behind-character camera, movement, targeting and working desktop controls; usable mobile review controls. |
| 3. HUD | Approved gothic layout, 24 visible slots, real player and target information, effects, quest tracker, companion controls and action-economy display when actual Drak rules are implemented. No fake live indicators. |
| 4. Visual identity | Replace core character/world assets incrementally, prove animation and collision; medieval starting area. |
| 5. Rules proof | One playable class, representative attacks and abilities, basic D&D stats/checks and real-time action-economy tests in shared combat. Owner approves rule timing before wider conversion. |
| 6. Drak vertical slice | Exactly four approved races and seven classes as scope; levels 1–5; one outdoor zone, one cave, one town, a few NPCs, five quests, eight functioning hotbar abilities as minimum proof, 10–20 recipes, three tameable creatures, D&D checks and save/load. Shared combat, usable gathering/crafting, modest shelter-building, pet/mount proof and cooperative dungeon experience. Stage content incrementally; avoid pretending seven classes are balanced from eight demonstration abilities. |
| 7. Expansion | More approved family lore, quests, classes/subclasses only by owner decision, housing/taming depth, better art and performance. Target stable 4–6-player campaign. |

**Release gates:** A build must compile, start, pass relevant unit/integration tests, exercise affected multiplayer flows, preserve saves, and produce a usable preview. Distinguish automated browser coverage from human gameplay verification. Never overwrite the last known-good release with a failing build. No deadline guarantee; the earlier one-day first playable target refers to proving the existing foundation, not completing Drak.

## 12. Rules for all AI developers
1. Read this file and approved HUD reference before implementing changes. Follow explicit owner decisions; mark proposed behavior and missing decisions rather than treating suggestions as approved.
2. Inspect the actual repo and test the inherited behavior. Keep changes small, reviewable and isolated. Do not rewrite a working subsystem to improve aesthetics.
3. Build one functional vertical increment at a time. Preserve multiplayer, persistence, input, and the last playable build. Add regression tests for each new rule and affected network flow.
4. Maintain a changelog and issue list. Record file changes, commands run, test evidence, known failures and any assumptions. Use stable versioned content IDs, validate schemas and document migrations.
5. Deliver a browser preview or one-click launcher; do not assign coding, terminal work or debugging to the owner. Ask for design decisions only when needed; offer concrete options and show the result on a phone-friendly preview.
6. Keep all costs at $0 target; disclose any unavoidable cost or hosting limit before committing. Respect licenses and asset rights. No new canon, extra playable races/classes or paid assets without approval.
7. Never report a feature as implemented just because it is documented, mocked, or compiled. State exactly what was tested and what remains unverified.

## 13. Decision register and provenance
| Decision | Resolution |
|---|---|
| Old Godot and Skelerealms code | Discard as implementation foundation; retain design notes. |
| Original no-multiplayer first slice | Superseded by November/December multiplayer-from-start requirement. |
| Prototype placeholder species/classes/stats | Superseded by approved four races, seven classes and D&D rules direction. |
| Top-down camera | Rejected; third-person behind character. |
| Earlier concept minimap | Approved reference uses compass; do not add permanent minimap without approval. |
| Old eight-slot/ability test vs new 24-slot HUD | 24-slot UI; minimum eight real abilities for first slice, not 24 required immediately. |
| Owner workflow | No code; iPhone-first review, automated tests, desktop testing when feasible. |
| Lore | Family campaign is canon; actual detailed notes unavailable in recovered material. |
| Combat action timing and class balance | Open; establish explicit decisions before changing base rules. |

Recovered sources: April 23, 2026 `Tales-Of-Drak-framework-prototype-v0.1-CONTENTS.md` (historical design docs/data reproduced in `legacy-design/`); April 29–May 3 prior Drak design conversations (approved races/classes, level 1–5, vertical slice, D&D real-time mechanics, Skyrim preset creation, ARK-inspired loops); November 29 and December 8 reboot decisions (multiplayer from outset, Aetheria, zero code, browser review, visual target). The supplied HUD image is included unchanged. The exact complete original family-campaign lore, final subclasses, detailed rule formulas, and full prior chat transcripts were not recovered. This specification intentionally does not fabricate them.

---
**Repository integration note (2026-12-08):** This is the recovered master specification. The original HUD image and historical design archive remain in the owner’s preparation package; they are not yet copied into this public fork. Use the detailed layout in section 3 until the original reference is available locally; do not claim image-fidelity approval without it. See `DEVELOPMENT_STATUS.md` for verified upstream facts and next tasks. The actual checked-out database schema is PostgreSQL, not SQLite; retain the current provider and migrations for baseline testing. Older SQLite setup references are historical, not instructions to change the schema.

## 14. Owner-approved character creation and visible equipment (2026-12-09)

**LOCKED:** Skyrim-like breadth of appearance customization, rendered in the approved low-poly medieval/fantasy style. The creator, character selection, and in-world character must use the same saved appearance and equipment assembly pipeline. The modular Studio is a foundation, not the finished creator. Do not limit final creation to a few hairstyle presets or one sex/body fit; all four approved races and all seven approved classes must ultimately support the creator.

**LOCKED:** Starting equipment choices are class-specific, grounded in D&D 5e class starting loadouts. Do not expose a generic unrestricted equipment catalog during character creation. Show legal alternative starter packages within the chosen class; the server validates the package and grants only its contents, once, atomically. Barbarian starter options emphasize axes, other melee weapons and thrown weapons, not a bow-centered starter package. Distinguish starter options from later weapon eligibility: 5e barbarians are proficient with simple and martial weapons, including bows; melee Rage damage and relevant class features retain their actual conditions. Do not silently invent class-wide weapon prohibitions. Reference: https://www.dndbeyond.com/sources/dnd/basic-rules-2014/classes and https://www.dndbeyond.com/sources/dnd/basic-rules-2014/equipment. The 2014 baseline remains provisional pending final rules-edition decision.

**LOCKED:** Pick up, acquire, equip, replace and unequip gear during play. Equipped gear changes the actual visible player model for the owner and all peers; merely picking up an item adds it to inventory and does not automatically equip it unless an explicit auto-equip option is later approved. No disconnected cosmetic preview equipment passed off as an equipped item. The authoritative inventory, equipment slots, stats, proficiencies, action costs and rendering share stable item IDs. Save equipment across reconnect/login. No item duplication, free starter-package rerolls, or client-authoritative loadout changes.

**LOCKED:** Support independently assigned main-hand and off-hand equipment, weapon/shield combinations, dual-wielding where the rules permit, and proper two-handed grips. A two-handed weapon occupies both hands when used; no impossible simultaneous shield/second weapon. A weapon, shield, bow, staff or tool must be oriented, scaled and attached to appropriate hand/bone sockets, including animations, handedness and believable grip position. Avoid duplicate floating legacy props. Validate both body fits and all races in idle, run, attack, block, cast, and applicable ranged/two-hand motions.

**TARGET:** Character appearance depth includes more hairstyles, substantial beard/moustache/facial-hair styles, hair/facial hair colors, body build and height, skin and eye colors, facial shape and adjustable nose, jaw, chin, cheek, brow, eye, lip and ear features, and race-appropriate ears/tusks and proportions. Offer presets plus bounded sliders where geometry supports them; separate appearance from mechanics. Exact slider ranges, number of styles and asset choices are engineering proposals, not yet approved quantities. Use licensed models or original procedural additions. Avoid clipping, keep hair/headwear compatibility, maintain skeleton binding under shape changes, and cap mobile rendering cost.

**Implementation order:** (1) Class-based starter packages and item/slot schema, including server-validated main/off-hand and two-hand constraints. (2) Pickup/equip/unequip/persistence and peer replication, with exact model-to-item mapping and grip tests. (3) Expanded hair/facial-hair and race-specific meshes, skin/eye palettes and face/body morph controls; integrate into existing mobile-friendly Studio. (4) Shared preview/world animation and equipment visual verification on real browsers, including iPhone review and 4–6 player performance. Continue independent combat-engine work: playable Fighter encounter and real HUD economy are still required. Do not mark unimplemented customization or equipment capabilities as complete.

## 15. Owner-approved character sheet, inventory and crafting screen (2026-12-09)

**LOCKED visual reference:** Owner supplied a 1536×864 dark gothic character/inventory concept image on December 9, 2026 (original attachment filename 0A37E3D1-4E8D-410A-B6A0-B08895981A11.jpeg, retained in the conversation). Treat this as the target for the upcoming inventory UI; the image is not actual game state, licensed production artwork, or approved balance data.

Desktop/landscape layout: full-screen darkened world backdrop, restrained aged metallic frames, antique gold details, crimson selected tabs, elegant serif headings. Top navigation: Character, Journal, Map, Quests, Codex; compact currency/status and utility controls plus close. Three primary columns:
- LEFT: character name, race/class/subclass and applicable identity details; level and XP bar; six ability scores and modifiers; AC, HP and movement; conditions, resistances, class features and passive stats. Show real values and only implemented mechanics. Do not invent sample currencies, level 17, Half-Elf, alignment, resistances or class features from the artwork.
- CENTER: actual rotatable 3D player model with currently equipped gear, not a painted character. Left and right labeled equipment slots flanking the model; independent main-hand/off-hand, helmet, chest, gloves, amulet, two rings, belt and boots. Include remaining approved slots (legs, back, wrists) in a sensible extended layout or equipment view. Bottom summary: AC, attack bonus, damage and Details. Equipment interactions must use authoritative server state.
- RIGHT: Inventory and Crafting tabs; search, grid/list views and category filters. Dense square item grid with recognizable item art, quality borders where supported, quantities and empty slots. Actual item inspection, equip/unequip and replacement with clear errors. Lower crafting queue area and inventory/currency summary. Crafting queue is a visual target, not approval of sample timers, queue capacity, materials, weight limit or premium currencies. Show implemented values; no fake progress or currencies.

**Responsive:** preserve the three-panel desktop arrangement where space permits; on narrow iPhone screens use reachable tabs/scroll panels rather than shrinking labels or equipment slots into illegibility. Keep the player's chosen low-poly character style rather than copying the photorealistic illustration. Use shared item IDs, actual equipment snapshots and the existing rules engine; never use an unrelated mock inventory as the playable screen. The original HUD reference remains authoritative for the in-world HUD; this image governs the full character/inventory menu.

## 16. Owner-approved Destiny-inspired creative direction (2026-12-14)
**LOCKED creative goal:** Build a world players inhabit rather than a game they complete. Favor memorable experiences and coherent, interconnected systems over sheer quantity of content. Atmosphere, satisfying combat, meaningful loot, spontaneous cooperation, multiple compatible progression paths, distinctive dungeons, genuine mysteries, class identity, visible prestige, optional rituals, social downtime, memorable music and small interactive details are the creative priorities. The detailed [Destiny-inspired design pillars](DESTINY_DESIGN_PILLARS.md) translate the owner's supplied retrospective into Drak targets and acceptance criteria. This does not supersede D&D rules, private 4–6-player scope, approved HUD, original family canon or the first-slice limits. Exact mechanics, prices, reward effects, schedules and content names remain proposals unless separately approved. No copied commercial assets or mandatory live-service grind.

**Development gate:** Performance investigation and verified merchant playtest precede more gameplay features. Preserve current saves and working systems. Implement these pillars across the existing roadmap rather than creating isolated duplicate systems.

## 17. Owner realignment — ARK-style crafting and construction (2026-12-14)
**LOCKED:** Resource gathering, permanent Engram-like recipe learning, crafting including individually crafted modular building pieces, snap-based construction, storage and utility stations are core gameplay pillars. Do not treat them as optional post-release housing decoration. Connect progression, harvesting, crafting, shelter, taming and exploration to the same authoritative inventory and multiplayer world. Preserve the 10–20 recipe and three-tameable first-slice target; avoid scope creep into an MMO or full ARK-scale sandbox. See [SURVIVAL_CRAFTING_BUILDING.md](SURVIVAL_CRAFTING_BUILDING.md) for research, audited inherited gaps, proposed dependency roadmap and acceptance gates. Restore spellcasting and class expansion after hostile combat migration, but deliver gathering/learning/crafting/building increments before all class/content expansion is complete. Exact point costs, materials, recipe names, creature species and detailed permissions remain provisional. No new canon, technology theme, mandatory grind or paid services.

## 18. Owner decision — fixed world, NPC roles and crafting disciplines (2026-12-14)
**LOCKED:** The authored map must remain as designed, including region geography, terrain, settlement, road and landmark layout. No runtime random regeneration of geography, digging, terraforming or destructible terrain. Procedural authoring tools may assist production only; bake and review their outputs into versioned region content. Resource nodes regenerate rather than permanently altering the map. Region transitions remain compatible with this requirement. Ordinary NPCs are inhabitants, merchants, quest characters and service providers, not primarily recruitable settlement labor; do not introduce a worker recruitment or management progression system. Exceptional recruitable story characters are not ruled out but require separate approval. **LOCKED:** Specialized functional crafting-discipline benches/stations are desired, in conjunction with learned recipes and modular building. Station list, progression, resource costs and regeneration timing are provisional. Preserve the existing roadmap and first-slice scope; no gameplay changes authorized by this decision alone.

## 19. Owner decision — staged open-source feature acquisition (2026-12-14)
**LOCKED workflow:** At each relevant feature milestone, evaluate eligible open-source implementations listed in [OPEN_SOURCE_REUSE.md](OPEN_SOURCE_REUSE.md#owner-approved-milestone-acquisition-roadmap-2026-12-14) and selectively absorb the smallest useful components where they genuinely reduce effort. Primary candidates are ClaudeCraft (combat/professions/dungeons/pets), Island Survival (building), GUTS (streaming/loot/quests), Overworld/T5C (AI), 3D Map Creator (authoring), BattleCast/SRD (rules), Dialogos/InkJS (dialogue), and license-gated Wildwire (taming/learning). Additional donors documented there. Existing Drak state, fixed world, specialized benches, no worker recruitment, private co-op, no added budget and original canon remain authoritative. Exact source/license/attribution review, compatibility, regression and mobile/persistence tests required. No wholesale engine imports, duplicate mechanics or added features merely because donors have them. Roadmap ordering unchanged; adoption decisions at each milestone.

## 20. Owner clarification — functional reuse first
A public/commercial release is unlikely, not excluded. Prioritize working gameplay and minimizing development effort over originality of implementation. At each milestone adopt compatible, properly licensed existing features where beneficial, preserving potential commercial distribution and avoiding unnecessary obligations, duplicate services and engine changes. See OPEN_SOURCE_REUSE.md for the detailed licensing and adoption policy. No change to private co-op scope, zero-budget target, approved features or milestone order.

## 17. Context-sensitive action bars (owner correction, December 14, 2026)
**LOCKED:** ARK-style exploration/survival item hotbar for usable tools, food, interactive items and building kits; automatically switch to SWTOR-style class-ability hotbar when entering combat. This overrides any prior requirement to keep a legacy item bar and an ability bar permanently visible. Preserve Gothic frame and existing character/movement/targeting model. No separate inventory or gameplay simulation. Inventory is for assigning and managing items, not mandatory for repeated actions.
**PROPOSED implementation details:** Separate per-character assignments, same slot positions/key mapping per mode, no action on page switch, display stack counts/selected tool/readiness and real class cooldowns. Desktop keyboard and touch use one dispatcher; mobile assignment via item selection and slot chooser, desktop drag/drop optional. Reuse server-authoritative equip, eat, attack, cast, recovery and placement handlers. Passive raw materials are not executable; crafted building kits enter a placement state in the world without reopening inventory, aim/rotate/snap/confirm/cancel. Selecting a resource or gathering never enters combat. Hostile pursuit/validated outgoing attack or incoming hostile attack drives server combat state, not local target selection. Proposed 6-second calm window after last combat evidence, prevent flicker. Cancel placement on combat entry without spending a kit, keep assignments and do not auto-equip weapons or cast skills. Weapon/tool transitions and combat potion access require explicit design approval; manual switch/override behavior and exact visible slot density open. No automatic target changes, no client-granted items. Rest remains accessible outside combat. Legacy-only players retain legacy controls during migration. Implement and verify this interaction slice before adding hydration/taming or further mechanics.

**LOCKED owner selections:** Automatically draw preferred combat weapon on engagement; immediately return to exploration when enemies are defeated; automatic switching with manual override. Proposed: explicit preferred weapon or last equipped weapon, safely stow off-hand if needed, no auto-attack or tool restoration, manual override resets on next actual combat transition.
