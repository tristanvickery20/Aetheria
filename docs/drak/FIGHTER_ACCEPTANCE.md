# Fighter combat acceptance — phases 10–12
2026-12-14. Tested game revision: 7ebce4ac0285b6e43b7f93473a930de8c853320a. CI 49291332830 passed 34 server test files, 14 shared test files, all type checks, builds and production-mode network smoke. Asset run 49291332895 passed. Render deployment dep-dcfufr3ncjis73erf250 initiated for that exact commit. Live status must be checked separately.

## Evidence
- Owner has already confirmed movement/camera, wolf melee, health/rest and manual loot baseline. Do not treat those as verification of subsequent feature changes.
- CI exercises isolated accounts and real two-client replication, authentication, gear CAS, merchant purchase, trade with confirmation/replay protection, quest XP and level-up, Defense choice and ASI persistence, one-arrow ranged attack and peer projectile, off-hand eligibility and duplicate rejection.
- Service tests cover Surge/Extra Attack, subclass/style effects, range, ammo, cover, bonus cooldown, and rest. Browser rendering/touch and human balance are not established by this CI.

## Short owner acceptance (only when tested revision is live)
Use Maewing or another existing Fighter; do not delete or reset anything.
1. Open character inventory. Unequip shield; equip the two existing starter handaxes in main/off hand if available. Otherwise use two owned light melee weapons. Verify both visible. Attack a wolf, immediately tap slot 5; confirm one distinct Off-hand d20 receipt. Try tapping 5 again; no second bonus strike. Note if 1.25s window is too short on phone.
2. If a spare character slot is available, create an Archer Fighter with starter longbow and 20 arrows. Otherwise defer archer test rather than delete a save. Target a wolf at distance; attack; inspect arrow count and visible projectile. Attack through solid cover; confirm rejection/no ammo loss where registered obstacles block. Rejoin and verify ammo. Existing bow animation is still slash; report visual clipping/weapon grip separately.
3. Buy a cheap owned-use item (e.g. one arrow for 1g) at Mira if sufficient gold, confirm bag and gold after reconnect. Sell one already-owned wolf material if convenient. No need to buy a bow to test ranged combat.
4. Optional with a friend: trade one agreed material; confirm both players receive correct contents and no duplicate transfer. Optional only at naturally available level: Surge on level 2 during attack recovery, Champion on level 3, ASI on level 4, Extra Attack on level 5. No forced permanent style, subclass or ASI choice, no grinding for testing.
Report PASS/FAIL/NOT TESTED and any visual/mobile notes.

## Remaining engineering
Current outgoing Drak combat bridge is wolf-only. Other creature targets fall back to upstream combat, including different attack range, damage and ammo behavior; do not advertise all enemies as migrated. Before enabling further classes, recommend incremental migration of hostile creature definitions and authoritative attack routing, including respawn HP consistency and preserving gathering/noncombat paths. No final creature stats or new lore approved here. Full bow draw/release and off-hand-specific animations are not included; current projectile is cosmetic, and cover uses registered footprints and terrain, not all geometry. Only three styles currently supported. No thrown weapon implementation. Bonus-action recovery timing provisional. Long-frame performance issue remains open (owner reported improvement and authorized feature progress). Free hosting preview is not permanent campaign storage.
