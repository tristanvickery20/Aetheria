# Character creator integration spike

Candidate: https://github.com/holokat/game-assets at 3d07a13c4c300c5e5b19388f77ae90346b4568d2. MIT project-authored code/assets; retain MIT copyright and applicable third-party notices. Upstream Three r169 is close to Drak's r170; do not import its separate Three runtime. Quaternius motions have separate CC0 provenance.

The active studio factory uses chibi proportions for warrior/wizard/rogue/ranger. Drak will evaluate its alternative historical character factory directly rather than adopting the chibi aesthetic or the complete studio editor. It provides male/female fits, preset faces and hair, color channels, armor slots, skinned rig and equipment sockets. The raw source uses Z-up facing -Y; adapt with a parent transform to Drak Y-up facing +Z, and normalize height. This proof is NOT an appearance approval or mobile benchmark.

A separate CI workflow fetches the pinned source temporarily, checks the shared Three instance, builds both body fits, applies a chain chest and hair preset, mounts sword/shield, checks finite bounds and samples seven motion paths. It reports mesh and triangle counts. No external repository is fetched at runtime by the game. No existing characters or combat code are changed. This proof will identify any unresolved dependency or Three version issue before vendoring.

Next, after passing: retain only audited dependency closure and license notices, add a lazy-loaded preview adapter, verify mobile rendering with a single model, integrate a versioned appearance profile using server-approved IDs, then reuse identical configuration and rig in creation, selection and world rendering. Equipment appearance must be derived from server-authoritative inventory once combat/equipment migration is ready. Keep the old model fallback for old saves and unsupported configurations. Do not copy the source game's classes, stats, lore or balance. Racial meshes (ears/tusks/proportions) need separate work. Multi-slider body morphs are not verified upstream capabilities.

Rules engine remains an independent workstream: the CI-only network trial passed, playable encounter and authoritative HUD remain next on that track.
