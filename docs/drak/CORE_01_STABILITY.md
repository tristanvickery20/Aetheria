# CORE-01 stability audit

Base: 7e4d46e2c46cd51fbb3e05de2b59ce433af047dc (Render live at audit). Scope: no merge, deployment, hotbar persistence, construction expansion, or INT overlap.

## Evidence
- Base CI run 49405694782 completed type checks, shared/server tests, builds and production two-client smoke. The smoke deliberately withholds a stop packet, waits 1100 ms then verifies local and peer position stops; construction smoke crafts and places real kits, verifies peer projection, door state and reconnect. Shared drakBuilding tests cover camera socket selection, rotation, occupied/unsupported/remote placement and ownership.
- Owner's prior iPhone performance samples fell from 665–881 draw calls to 250–397 following residency work. Historical max gaps around 3.4–3.8 seconds are not a CPU/GPU trace. No reproducible evidence identifies their cause. Do not claim the freezes are fixed.
- Confirmed code-level rendering inefficiencies during placement: DrakBuildControls cleared the global preview in effect cleanup on each changed preview, then published the replacement; DrakStructures subscribed at the parent, so each preview update rerendered the placed structure list. Separate publisher lifetime from updates, guard stale cancellation, move the subscription into a dedicated ghost child. No geometry, build rule, placement transaction, or server change.
- INT branch drak/p9c-live-taming at 5342a076 was 9 ahead and 3 behind the base, with overlapping movement/world/combat files. None of the CORE changed paths appeared in that comparison. No overlap files edited.
- Added isolated Node tests for preview replacement, deduplication, cancellation and stale publisher cleanup. Existing CI only targeted PRs into main; add hosted-preview as a PR target and run the focused test in the existing gate. No deploy step.

## Acceptance
Run full candidate CI, then QA on actual iPhone Safari and PC: release stick off-element, switch apps, return, release keyboard while unfocused; verify no continued motion or unwanted attack. Aim, rotate, change distance, cancel, switch kit, open inventory and enter combat; verify one ghost, correct validity, no leftover ghost, no loss of kit on cancellation, successful place once. Use existing performance monitor for same route/settings before and after; record stationary/turning/traversal/building samples and actual freezes (not background suspension). A device profile is required to attribute remaining freezes. No device acceptance or candidate CI pass claimed in this commit.
