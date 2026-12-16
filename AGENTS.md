# AGENTS.md — Tales of Drak

## Mandatory reading and precedence
Read docs/drak/MASTER_GAME_DESIGN.md, docs/drak/DESTINY_DESIGN_PILLARS.md and docs/drak/DEVELOPMENT_STATUS.md before work. For HUD work consult the owner-approved reference (currently in the preparation package; section 3 describes the exact layout). Read upstream CLAUDE.md, BACKLOG.md and architecture/development docs for technical history and known pitfalls. Latest explicit owner instructions override the master design; the master design overrides conflicting upstream creative direction, feature priorities and old Godot instructions. Actual checked-out code and tested results establish technical facts. Do not silently resolve open design questions.

## Graphics and asset sourcing (owner direction, 2026-12-14)
Before stylization, rendering, model, texture, animation, environment, icon or visual-effects work, read `docs/drak/GRAPHICS_ASSET_SOURCES.md`. It is the designated source catalogue and future G1–G8 graphics track. Use the listed coordinated free asset families and donor candidates first, verify exact licenses and compatibility before importing, and retain the existing rig/gameplay and iPhone performance constraints. Do not interrupt the active gameplay milestone or purchase assets without owner approval.

## Mission
Convert Aetheria into a playable third-person dark medieval fantasy RPG for private 4–6 player cooperative sessions. No MMO scope, top-down gameplay, old Godot port, or anime-style target art. Use Aetheria's working systems, not a new engine. The owner is the creative director and occasional playtester, primarily on iPhone. Never require them to write code, use a terminal, edit config, or manually troubleshoot dependencies. Prefer browser-accessible previews and screenshots. Target zero additional spend; obtain approval for any unavoidable expense.

## Design constraints
- First Drak content slice: levels 1–5; Elf, Variant Human, Dwarf, Orc; Fighter, Wizard, Cleric, Warlock, Rogue, Barbarian, Ranger. Do not silently add or remove options.
- SWTOR-style real-time targeted hotbar combat with D&D-inspired attributes, checks, saves, armor class and action/bonus/reaction/movement economy. Exact timing and balance are open; retain upstream combat until an independently tested rule prototype is approved.
- Behind-character perspective. Approved gothic HUD: upper-left player frame, upper-center compass, upper-right target frame, right quest tracker, two 12-slot bars at bottom center, action economy beneath, left quick-access rail, lower-right companion frame. Clear center. Do not substitute a permanent minimap or fake live state. Fixture previews must be explicitly labeled.
- Integrated gathering, crafting, modest snapping construction, pets and mounts. Use original campaign lore only when supplied; distinguish placeholder names from canon.
- Use properly licensed free assets, preserve attribution, verify distribution rights, and record source/license information. No copied commercial game assets.

- Destiny-inspired creative direction: a world players inhabit; memorable named items with source-specific rewards, class identity, a social home, cooperative discovery, interconnected progression and optional rituals. Apply the detailed pillars to feature acceptance; no mandatory live-service grind, cloned IP or new canon. Resolve current performance gate before feature expansion.

## Engineering guardrails
- Keep TypeScript, pnpm workspaces, Three.js/React rendering, Colyseus authoritative server and shared definitions. Inspect actual code rather than trusting outdated README claims.
- Current Prisma provider is PostgreSQL. Preserve migrations and use isolated test databases; never switch to SQLite or reset real saves as a convenience. Never commit secrets, access tokens, database dumps or .env files.
- Preserve upstream performance fixes: no setState in useFrame; avoid broad store subscriptions; avoid per-frame allocation and unnecessary shadows. Reuse existing components and data-driven systems; no indiscriminate refactors.
- Server validates movement/combat/item operations, shared state and ownership; client presents state and sends input. Add regression tests for duplication, reconnects, persistence and authorization when touched.
- Prefer narrowly scoped branches for gameplay changes, incremental commits, validated builds and rollback. Don't force-push or delete existing repositories. Preserve upstream documentation/attribution.
- Do not auto-deploy unverified game changes or expose insecure dev services publicly. Review existing CI/workflows before changing them. No arbitrary paid hosting or resource provisioning.

## Verification and delivery
Before each implementation, inspect dependencies and relevant files; define concrete acceptance checks. Run relevant type/build/unit/integration tests and browser smoke tests, and two-client checks for multiplayer changes. Preserve the last known-good version. Report test commands, outcomes, baseline versus new failures, modified files and remaining risks. If a tool or environment blocks testing, disclose it. Never label mockups, compiled code or documentation as playable.
For phone review, prioritize Safari-compatible HTTPS previews, safe-area/landscape layouts, existing touch joystick/drag controls, readable interactions and mobile viewport screenshots. A static mock is not multiplayer. Maintain docs/drak/DEVELOPMENT_STATUS.md with the current milestone and evidence. First task: establish baseline as specified there before invasive feature work.

## Owner handoff rule (2026-12-14)
Continue the agreed roadmap without redundant approvals. Diagnose and fix failed checks yourself. Deploy the current tested commit after all required CI checks pass, verify live status, and only request owner action for meaningful design decisions or exact playable acceptance tests. Clearly state "Your action required: None" when there is no owner task. Do not claim pending tests or deployments succeeded. No background delivery promise. Preserve prior unresolved performance findings; the owner explicitly authorized continuing feature work after improved performance.

## Core survival pillar (owner realignment 2026-12-14)
Read docs/drak/SURVIVAL_CRAFTING_BUILDING.md before any gathering, crafting, building or taming work. Engram-like permanent recipe learning, resource harvesting, actual crafted building kits and snap-based persistent construction are core slice requirements, not optional decoration. Consolidate on existing authoritative Drak inventory, character progression, ownership and world services; do not trust client bench tiers or mutate shared recipe unlock flags. Preserve existing house/pet/gear saves. Do not push crafting/building behind all class/content expansion. Use dependency order and tests specified in the brief, keep tuning provisional and request only real design decisions. No extra budget or fabricated features.

## Fixed-world and station constraints (2026-12-14)
Do not regenerate authored geography or add digging/terraforming. Keep fixed map manifests and renewable resource state separate. Do not turn NPCs into a recruitment/worker management system; exceptions need owner approval. Specialized functional crafting benches are a core requirement, with server-validated station access and recipe rules. Preserve prior scope and staged delivery; see master design section 18 and SURVIVAL_CRAFTING_BUILDING.md.

## Milestone donor acquisition rule (2026-12-14)
Before implementing each feature, read the relevant row in docs/drak/OPEN_SOURCE_REUSE.md's owner-approved milestone acquisition roadmap. Inspect exact donor source and license/NOTICE/assets rights, compare native vs adapted cost, absorb only the smallest compatible module if it reduces work, record source revision/attribution/adaptation or rejection and tests. Keep one authoritative Drak inventory, rules, world, networking and persistence architecture. Do not install entire donor engines, duplicate services, expand approved scope or import unlicensed game code. Wildwire game-specific source is license-gated. Preserve roadmap order, actual CI/deploy gates, mobile budget and existing saves. This is mandatory evaluation, not mandatory adoption.

## Functional reuse priority (owner clarification)
Commercial release is unlikely but remains an option. Default to eligible working code rather than reinventing it when integration is cheaper and safer. Favor commercially compatible permissive licenses and meet attribution obligations. Do not assume private use permits unlicensed copying; escalate any material copyleft/source-release tradeoff before adoption. JGengine core is a priority eligible donor subject to exact-file provenance and tests; Wildwire game-specific rights remain unresolved. Evaluate at the existing milestone, not by installing an entire engine now.
