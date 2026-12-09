# Drak equipment engine — phase 1

Authority: MASTER_GAME_DESIGN.md section 14. This is an isolated shared rules module, not a live inventory migration.

## Implemented
- 35 catalog entries: 16 weapons, 6 armor sets, shield, handheld items, wearable pieces and supplies. Stable Drak IDs, physical damage types, dice, simple/martial training, weapon properties, tabletop range metadata and candidate model keys.
- 13 equipment slots, independent main/off hand, explicit one/two-hand grip, reversible equip/unequip, conserved item counts. Bag counts exclude equipped items. A two-handed weapon or two-handed versatile grip requires an empty off hand; shield, torch or second weapon cannot occupy it simultaneously.
- Versioned gear state and revision-checked transaction reducer. Invalid requests return no modified state. Client commands cannot grant items. The actual server adapter must bind ownership, fetch trusted state, enforce a compare-and-swap revision, persist atomically and replicate results. A reducer alone is not a database or concurrency guarantee.
- Derived armor class, armor training, Strength threshold and stealth disadvantage; decorative wearables add no AC by default. Nonproficient weapons can be equipped but omit proficiency bonus. Armor nonproficiency penalties and Strength speed penalty are reported, not enforced in combat yet.
- Finesse ability choice, versatile damage, baseline light-melee two-weapon eligibility and offhand bonus-attack damage modifier (negative modifiers retained). Actual bonus attack requires a valid previous attack, action resources and server timing.
- Tests cover item conservation, missing items, invalid slots, stale revision, invalid commands, conflicting hands, grip switching, dual wielding, weapon proficiency, armor calculations and corrupt data.

## Rules and boundaries
2014 5e/SRD 5.1 provisional reference, see RULES_ENGINE.md for CC BY attribution. https://www.dndbeyond.com/sources/dnd/basic-rules-2014/equipment and https://www.dndbeyond.com/sources/dnd/basic-rules-2014/combat. This is a deliberately limited starter catalog; class training only covers listed items and does not include racial/subclass/feat additions. Some items lack model keys; all keys require actual upstream model and socket verification. Range metadata is in feet, not a decision about world-unit conversion. No ammunition consumption, thrown attacks, loading, weapon reach, shield action costs, heavy weapon penalties, unarmored defense, magic item effects or armor don/doff timings implemented yet.

## Next gates
1. Define server-validated class-specific starting packages for all seven approved classes, using the existing provisional edition; do not unlock unfinished classes. Actual creation must grant once atomically.
2. Add versioned persisted gear for new Drak characters, with inventory/gear revision checks and a single authoritative source for item ownership. No silent conversion of existing Aetheria items or draft Fighter profiles. Move draft Fighter combat calculations onto the shared catalog only after regression tests.
3. Implement real pickup/equip/unequip/swap network flow and UI. Ensure inventory, gear, stats and peer models update together and survive reconnect; test replay, concurrent equip, and reward duplication. Keep legacy world untouched until integration is proven.
4. Verify specific asset IDs, grips and animation for each item and both body fits; no floating or duplicate props. Then build playable Fighter encounter and bind real action economy to HUD. Expand customization/races/class features according to master spec.

No live save, inventory, combat, or rendering changes in phase 1.
