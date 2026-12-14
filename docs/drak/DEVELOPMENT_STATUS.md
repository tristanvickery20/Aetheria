# Tales of Drak — development status
Updated 2026-12-08. This document supersedes upstream BACKLOG.md for Drak priorities, not for technical history.

## Verified
- The owner has a dedicated public Aetheria fork with write access: https://github.com/tristanvickery20/Aetheria.
- Upstream: https://github.com/mositron/Aetheria. Original README and source remain intact.
- Root package.json pins pnpm 10.32.1 and exposes dev, build, db:push and test:harness scripts.
- Current packages/server/prisma/schema.prisma explicitly uses PostgreSQL. Docker Compose includes PostgreSQL 16 and Redis 7. The server package exposes build, test, db:migrate and db:deploy. Older SQLite references in README, .env.example and DEVELOPMENT.md are inconsistent with the checked-out schema. Do not switch providers to accommodate outdated docs.
- Existing CLAUDE.md and BACKLOG.md contain useful upstream technical knowledge. Their original aesthetic, feature priorities, and owner preferences do not govern Drak.
- The master design has been copied into docs/drak/MASTER_GAME_DESIGN.md. The approved original HUD bitmap and historical archive remain in the separate preparation package, not in the fork.
- Upstream README identifies MIT licensing; a standalone LICENSE file was not found at repository root. Keep attribution; verify licensing and required notices before distributing a derivative release.

## Next milestone: unmodified baseline
1. Record upstream commit and branch. Inspect actual scripts, lockfile, Dockerfile, migrations, configuration and existing workflows.
2. Choose a reproducible isolated PostgreSQL-backed dev/test setup with generated development secrets. Never use production data for tests. No paid services.
3. Install locked dependencies with pnpm. Build packages and run existing tests; record exact failures, including any pre-existing failures.
4. Start server and client, exercise register/login, character creation, movement, ability use, shared enemy combat with two independent clients, reconnect and persisted character state. Test with automation and capture screenshots; owner does not need to be on a PC.
5. Set up a safe, authenticated or appropriately restricted browser preview accessible from iPhone Safari, with HTTPS/WSS for remote connections. Separate static HUD preview from actual playable build. Never use demo credentials on public deployment.
6. Record baseline results and tag a known-good revision only after verification. Do not move to combat conversion or graphics overhaul until the baseline is understood.

## Status
- [x] Recover design specification.
- [x] Establish dedicated Aetheria fork.
- [x] Add design documentation and development rules (this preparation change).
- [ ] Import exact HUD reference and legacy design archive into appropriate project storage after checking rights and visibility.
- [ ] Confirm upstream commit and license details.
- [ ] Run baseline build, automated tests, two-client gameplay and persistence checks.
- [x] Configure PostgreSQL-backed CI (execution not yet verified).
- [ ] Verify CI execution and establish iPhone-accessible preview.
- [ ] Camera, HUD and visual replacement.
- [ ] Drak gameplay rules and vertical slice.

No builds, runtime tests, deployments or gameplay modifications were performed during this documentation-only preparation step.

## CI preparation — 2026-12-08
Replaced upstream SQLite test configuration in `.github/workflows/ci.yml` with a disposable PostgreSQL 16 service, Prisma migration deployment, per-run random JWT secret, locked pnpm install, shared build, three package typechecks, shared and server tests, and server/client builds. Read-only workflow permissions, 20-minute timeout, and concurrency cancellation are configured. Workflow commit: `9be74134525b52873ab04aa4a0384f6d83265546`. No execution result was available when queried. If workflows are disabled on the public fork, enable Actions on the repository before running CI. Do not mark baseline as passing until actual results are inspected. Two-client runtime smoke tests, browser UI checks, persistence and mobile previews remain separate unverified tasks. Existing gameplay code and schema were not modified.

## Runtime baseline preparation — 2026-12-08
Added `packages/client/drak-baseline-smoke.mjs` and wired it into CI after builds/tests. It uses two independent Colyseus clients, isolated synthetic accounts, actual registration/login/character creation, shared player and monster visibility, movement replication, disconnect/rejoin and persisted position checks. Server health is checked before smoke execution; failures print the server log. No combat damage, ability, browser rendering or touch tests are claimed. Smoke commit `16df8d67bd8c632c68f7b12f78ab92e5edbd0d99`; workflow commit `7a4262833555503fed5f36beaa6ac1e88be7bcc4`. GitHub had no prior workflow runs available. Local cloning failed because GitHub DNS/network access was unavailable, so build and runtime execution are still unverified. Enable Actions if needed, manually run CI on main, then inspect results and fix actual failures before deployment. No gameplay code changed or hosting provisioned.

## Verified baseline and hosted preview preparation
Baseline CI run https://github.com/tristanvickery20/Aetheria/actions/runs/48071538718 passed: 199 unit tests passed, 4 skipped, both builds succeeded, and the two-client runtime smoke verified registration, shared room/monsters, synchronized movement, reconnect and saved positions. No combat/browser/touch verification. Baseline revision `8d130958d17993789a7a0997a493a5b07b54451d` remains untouched on main.
Hosted-preview branch fixes same-origin WSS, real Redis production refresh storage, and server-side invite-restricted registration. Adds a production-mode CI gate and a Render Blueprint using only free services. Render free PostgreSQL expires after 30 days; Key Value is volatile; web service sleeps after idle. This is disposable preview data, not long-term campaign storage. Do not apply the blueprint until CI passes and the owner approves the plan. No gameplay changes. No secrets in git. Read actual CI and deploy outcomes before declaring playable.


## Creative direction update — 2026-12-14
Owner requested incorporation of Destiny 1 lessons. Added [DESTINY_DESIGN_PILLARS.md](DESTINY_DESIGN_PILLARS.md), linked from master design section 16 and mandatory developer reading. Treat the 14 pillars as creative targets, not implemented mechanics; adapt to the existing private co-op D&D/ARK/SWTOR/Skyrim foundation. Performance patch verification and owner profiling remain the immediate gate; merchant owner acceptance and atomic player trading remain pending. See MOVEMENT_RELIABILITY.md and RULES_ENGINE.md for implementation evidence and remaining checks. Documentation only; no gameplay modifications or deployment in this update.

### Current milestone: Phase 11B
9C2 owner reported improved performance, authorized feature work despite unresolved long frame intervals. 9D secure trade passed CI and deployed live; Phase 10 progression passed CI and deployed live as dep-dcfttuo473hc73dsdi30 (bee67f3be2810b59ac185bc09f745261582aeeea). Manual merchant, trade and progression checks remain outstanding. Phase 11A Action Surge/Extra Attack and Phase 11B three fighting styles/optional Champion implemented; combined head requires green CI before deployment. Next 11C ASI, then Phase 12 ranged/off-hand. Owner's handoff rule in AGENTS.md: deploy tested builds without separate approval and only request meaningful decisions or exact playtest tasks. See RULES_ENGINE.md for detailed scope and limitations.

### Phase 11C — implementation pending verification
Combined 11A/B head b3ab869 passed CI 49286060832 and assets 49286060929; Render deployment dep-dcfu5n29lscs73a6cs5g initiated. Level 4 ASI implemented in existing Fighter profile, server feature choice and character sheet; optional choice, two points, cap 20, permanent during preview; no feats/respec yet. Added unit and isolated two-client smoke coverage; results not yet available. Do not deploy 11C until both suites pass. Verify Render live status for 11A/B separately. Next Phase 12 ranged/off-hand. No owner action until useful consolidated playtest. Existing merchant/trade/progression manual checks and performance follow-up remain outstanding.

### Phase 12A — ranged bridge
11C tests passed (CI 49288313696, assets 49288313659); deployment dep-dcfu817f3r2c73a49ok0 initiated, verify live separately. Added wolf ranged attack resolver, range/roll modes, loading property, HUD feedback and automated combat regression tests. Ammunition, line-of-sight and specific animation/projectile presentation remain incomplete; do not call ranged combat finished. 12A CI not verified yet. Next finish ranged integration then dual-wield bonus action. No owner action required now.

### Phase 12B — ammunition implementation
12A CI 49288825432 and assets 49288825350 passed; Render deployment dep-dcfu9aavcj2c73efruk0 initiated. Added authoritative ammo debit for ranged wolf attacks, merchant weapons and ammunition, private inventory updates, one in-flight action, and regression coverage. 12B tests pending; do not deploy until green. Pending line-of-sight, projectile/animation presentation, real network ammunition test and dual wielding. No owner task now.

### Phase 12C — ranged cover and presentation
12B passed CI 49289522966 and assets 49289522950; deployment dep-dcfub7t6e07s73e3gagg initiated. Added conservative terrain/registered-obstacle line of sight, bounded cosmetic projectile pool and a dedicated ranged ammunition network fixture. 12C CI pending. Dedicated bow draw/release animation remains incomplete and must not be reported as working. Next verify/deploy and off-hand integration; existing manual acceptance/performance remain pending.

12C first CI run 49290146199 passed builds, type checks and unit tests but failed before ranged network exercise: the fixture attempted a fourth character on a capped account. Use a separate disposable registered archer account; no production limit change. Off-hand candidate 53576e8 is retained separately on drak/phase-12d-offhand until 12C passes and deploys. Rerun required.

### Phase 12D — integrated off-hand actions
12C passed corrected CI 49290756380 and assets 49290756367; deployment dep-dcfuejtg1s2s73btek80 initiated. Integrated off-hand candidate 53576e8 on top of corrected fixture. Slot 5, two-light-melee eligibility, single strike after ordinary action, shared Second Wind cooldown, server replay/gear checks and new network smoke. Await exact head CI before deploying. Dedicated bow and off-hand animations, manual mobile acceptance and wider combat migration still outstanding. No production character or account data manually modified.

### Phase 12D — verification and acceptance handoff
CI 49291332830 and asset compatibility 49291332895 passed on 7ebce4ac0285b6e43b7f93473a930de8c853320a; deployment dep-dcfufr3ncjis73erf250 initiated. See FIGHTER_ACCEPTANCE.md for consolidated owner checks and remaining scope. Recommended next technical milestone: incremental creature/attack routing migration beyond wolves, before new classes; provisional, no additional lore or class choices. This documentation does not change the game.

### Phase 13A — early enemy rules
12D verified live as dep-dcfufr3ncjis73erf250. Migrated slime, bat and spider through the existing Fighter rules and consistent spawn/respawn HP registry; wolf unchanged. Added tests and real slime network check. 13A CI pending. Provisional stats, legacy nonwolf loot/XP retained; gathering, bosses, remaining creatures unchanged. See FIGHTER_ACCEPTANCE.md for owner checks; no grinding or forced choices. Next verify and deploy, then migrate remaining early-world hostiles and tighten legacy routes.

13A first CI 49292395638 passed type checks and server tests but shared drakHealth regression rejected added hp on wolf incoming definition. Preserve original DRAK_WOLF return contract and expose only incoming attack fields for other migrated enemies. Rerun required; no 13A deployment until green. 13B candidate 001fcc6 retained on drak/phase-13b-field-creatures separately; incorporate this compatibility fix on integration.

### Phase 13B — integration
13A compatibility fix 467b3e8 passed CI 49292758531 and assets 49292758533; deployment dep-dcfv12tg1s2s73bv8ing initiated. Integrated candidate 001fcc6 while retaining incoming attack contract fix. Added real orc ranged ammunition check in isolated CI plus deterministic scaled respawn coverage; explicitly typed mock spawn registry and kept legacy Saturday boss scaling expectations. Provisional creature profiles unchanged from candidate. Do not deploy until exact head passes required CI. No production player data modified; remaining legacy biome/dungeon/boss combat and nonwolf shared loot still outstanding.

### Phase 13C — complete hostile registry candidate
13A verified live dep-dcfv12tg1s2s73bv8ing. 13B CI was still running when candidate prepared. Added remaining 13 hostile profiles including boss-tier enemies, registry completeness, spawn and boss respawn checks. 24 registered hostile types total; all inherit existing D&D weapon and ammo routing for Fighters. Stats provisional. No new boss mechanics, map layouts, lore, quests, drops or player save changes. Keep separate until 13B clears; exact 13C CI before deploy. Next close legacy-path gaps and plan incremental class expansion.

### December 14 realignment: crafting is core
13B exact 43ad4fe passed CI 49298839547/assets 49298839729 and is live dep-dcfv2kff3r2c73a6u7vg. 13C exact b23b3ba passed CI 49299288509/assets 49299288468; deployment dep-dcfv3kegekts73egogsg initiated, verify live separately. Owner explicitly reinforced ARK-style gathering, Engram learning, crafting building pieces and modular construction. Audited source and researched ARK mechanics, recorded detailed requirements in SURVIVAL_CRAFTING_BUILDING.md; master design and AGENTS updated. This is documentation only, no survival gameplay shipped. Immediate combat gate remains; next restore spellcasting/first caster and integrate gathering/recipe/crafting/building early rather than leave them to late expansion. Legacy global research mutation, untrusted bench tier, disconnected Gothic crafting tab and lack of proven durable modular structures are identified gaps. Preserve Maewing and all saved items, no destructive migration. No owner action now.

### Phase 14A — spellcasting kernel
13C verified live dep-dcfv3kegekts73egogsg. Added shared deterministic spell planning, full caster slots, learned/prepared validation, action/target/armor/cover gating, cantrip scaling, attack/save/heal/missile resolution and concentration check helper. Tests added; exact CI pending. Wizard/Cleric creation still disabled; no live spell or save changes. Next persistent Wizard profile and world integration with existing combat/recovery path, then resource-gathering and Engram track per SURVIVAL_CRAFTING_BUILDING.md. Provisional rules, no user task.

### Owner design clarification — fixed map and crafting disciplines
Recorded fixed authored terrain/layout, renewable resources, no digging/terraforming, NPC recruitment not a major mechanic, and approval of specialized crafting benches. No runtime gameplay changes; existing spellcasting -> resource -> recipe -> crafting -> construction dependency order remains. Proposed node persistence/building exclusion and station catalog await implementation and tuning. No player saves touched.

### Owner roadmap clarification — staged donor acquisition
Added milestone-by-milestone donor matrix, pinned research inventory and required license/compatibility/test/attribution record in OPEN_SOURCE_REUSE.md; linked master design, survival roadmap and AGENTS. Owner requires evaluation of eligible donor features at the related implementation stage, not a new engine or an extra milestone. No code or assets imported, no dependencies installed, no gameplay/save changes. Current resumption remains Phase 14A exact gameplay verification and first caster, followed by R2–R7 dependency order. Wildwire game-specific copying remains license-gated; unverified repos excluded until permission confirmed. No owner action.

### Phase 14A — shared build correction
Exact head 64dc73a CI 49325091565 failed at shared tsc with TS7053 in spell knowledge/preparation validation; assets 49325091575 passed. Explicitly validate untrusted spell IDs and preserve their narrowed type before catalog lookup. Added malformed-ID/prototype-key regression cases. No new class or runtime integration yet; no deployment until exact corrected CI passes. Existing 13C live unchanged. Reuse gate: existing native spell kernel already covers these rules, so no new donor runtime or dependency for this correction. Next verify full suite then persistent Wizard integration.

### Phase 14B1 — Wizard profile candidate
Introduced a distinct Wizard profile in the existing versioned profile JSON shape, with d6 HP, trained saves, spell attack/DC, first-slice spellbook, slot state, pure cast/restore/XP transitions and tests for JSON round-trip, replay and Fighter compatibility. No creation flag, database writes, hotbar, animation or world dispatch yet. Candidate isolated until 14A passes full CI; then integrate in narrow server/client increments. No new donor runtime: reuse native spell/rules/gear/XP modules, evaluate BattleCast effects when actual concentration effects are added. Starter spells and scores provisional; no owner save changes. No owner action.

### Phase 14B2 — authoritative cast transaction candidate
14A d3a8e70 CI 49328001766/assets 49328001755 passed; Render dep-dcg13rrl550s73an83d0 initiated (not yet live at start of this work). Added internal Wizard cast planner against actual registered enemy and existing collision/recovery/death/reward paths, plus same-row profile/gear CAS persistence service and tests for stale, invalid, obstructed/conflicting and repeated casts and vanished target. Cast command is not yet registered; caller must use existing per-character queue, live profile sync and recovery lock, including disconnect. Wizard creation remains disabled pending join/save/XP/rest/incoming damage, UI and real two-client network smoke. Neutral creature DEX save +0 and close-range spell attack disadvantage are provisional. No donor runtime introduced because existing native kernel and combat route are sufficient. No production player changes. Candidate CI pending.

### Phase 14B3a — class-aware recovery and incoming combat
14A verified live dep-dcg13rrl550s73an83d0. 14B eba7f5f passed all build/type/unit steps and asset check 49329017880; CI 49329017900 failed the existing network orc ranged smoke, not Wizard tests. Logs showed death/incoming messages immediately on archer join; likely fragile level-one fixture, exact cause not proven. Seed disposable level-five archer with one arrow and unchanged D20/ammo assertions; log failure details. Added shared incoming D20 resolver, optional Wizard combat/armor context, d6 rest and spell-slot recovery using existing DrakRest channels, with regression test. WorldRoom callbacks, join/save/XP and cast message not connected yet; creation stays disabled. No changes to legacy character saves. Full CI rerun required. Next integrate Wizard lifecycle and private profile, then test actual network Wizard. No donor dependency required for these existing native mechanics.

### Phase 14B3b — Wizard room lifecycle candidate
14B3a exact 3c20bb5 passed CI 49330315860/assets 49330316110, including corrected real orc smoke. Render dep-dcg18mq9lscs73ag0mug initiated; verify live before advancing preview. Candidate connects class-aware join/save/XP, live gear AC and incoming damage, existing rest channels, private profile and authenticated drakCastSpell to the existing per-character queue and durable profile/gear CAS. Preserve live XP advances across cast writes, block new casts during departure, keep spent slots on disconnect. Existing legacy Wizard rows without a rules profile remain unchanged; public Wizard creation still disabled. API returns separate drakWizardProfile to avoid changing Fighter client contract. Next real disposable Wizard seeded network smoke, economy compatibility, hotbar/UI/creation and visuals; exact candidate CI not yet run. Existing rules reused; no new donor dependencies or player data changes. No owner action.

Added disposable CI Wizard seed and real Colyseus spell/duplicate/slot/reconnect test without enabling public creation. Delayed cast after departure consumes committed slot but skips effects. Real rest channels have unit coverage; network rest and economy compatibility still outstanding. Candidate not yet tested or deployed.

### Phase 14B4a — Wizard controls and shared economy candidate
14B3a verified live dep-dcg18mq9lscs73ag0mug; 14B3b 177a561 promoted for exact CI. Candidate adds private Wizard profile client handling, 12-slot existing Gothic hotbar with cantrips, three missile slot tiers and both rests; keyboard/touch same authoritative command, HUD spell feedback. Existing loot/merchant/trade transactions accept versioned Wizard as well as Fighter; unchanged CAS/ownership/revision gates, expanded disposable PostgreSQL tests. No public creation yet; Gothic character inventory still Fighter-specific, model effects and basic weapon behavior outstanding. Do not promote until 14B3b passes and is live. No donor library needed for these existing pathways; provisional controls and slot choices. No owner saves affected.

### Phase 14B4b — Wizard inventory and cast presentation candidate
14B3b exact 177a561 CI/assets passed and verified live dep-dcg1aobl550s73ansf4g. 14B4a 1bbd223 promoted to hosted-preview for CI. Candidate extends existing Gothic inventory/character selection to Wizard, class-specific stats and spellbook/slots, reuses cast animation and bounded projectile pool with distinct spell colors, server-authoritative cosmetic cue after commit. No new renderer or assets. ClaudeCraft donor code inspected, delayed homing rejected for first-slice immediate damage; preserve later telegraph reuse opportunity. Public creation still disabled pending verification, creator wiring and acceptance. Candidate not verified or deployed; visual quality requires device playtest after creation. No owner data changes.

### Phase 14B4c — Wizard creation candidate
14B4a 1bbd223 passed CI 49332079743/assets 49332079687; exact deploy dep-dcg1ea6gekts7382s220 initiated. Candidate adds server-owned level-one Wizard creation for all four approved races using existing class starter packages and profile validation, and enables Wizard selection in the existing four-race creator. Modular Studio remains Fighter-only until staff/focus visual support is verified; do not misrepresent unsupported models. Network smoke now creates a genuine Wizard through API, rejects wrong race/package/forged profile, checks initial HP/MP/slots and peer cosmetic cast cue, then uses disposable high-level fixture for existing cast/reconnect assertions. Candidate includes previous 14B4b presentation and is isolated until gates pass. No new dependencies or external code copied; reused existing creator, gear, profile and Brackenwake integration; future harvesting donor review remains R2. Fixed preview spellbook, no Wizard ordinary weapon attacks or full D&D spell choice yet. No owner saves affected. Next verify and deploy, owner acceptance then R2 resource gathering.

### R2A — adopted harvesting rules candidate
14B4a verified live dep-dcg1ea6gekts7382s220; Wizard creation c46da02 promoted to hosted-preview for CI. Separate R2 candidate imports JGengine resourceNode/refillSlots under Apache-2.0 with LICENSE/NOTICE, adds Drak material/tool catalog IDs and pure plan using current gear, integer yields, stable IDs, revisions, absolute respawn deadlines and footprint suppression. Tests added; not yet run. No world handler, node persistence, placements, client UI, crafting or legacy migration yet. Provisional durations/yields, no existing save edits. Next complete R1 verification and owner acceptance, then R2 durable scoped node and inventory commit and actual gathering. No donor engine dependency.
