# QA-02 independent acceptance protocol

Approved baseline: 7e4d46e2c46cd51fbb3e05de2b59ce433af047dc. Candidate pins are in the QA workflow. Change pins in QA branch only for a new candidate review. No hosted server or campaign data is used by automated tooling.

## Gates and limits
- QA-B01 Chromium and WebKit (iPhone viewport/touch emulation): real login, game entry, canvas, hotbar override/reset, screenshot, uncaught page errors. Emulation is not physical Safari acceptance. No FPS conclusions from headless software rendering.
- QA-M01 Run real two-client baseline: movement lease, equipment, combat, harvesting, crafting, construction, replication, and existing persistence checks.
- QA-R01 Snapshot committed gear, pet roster and structures after clean client exit; gracefully terminate and restart the actual server against the same database; reload browser and compare; kill process and restart with committed state. Does not test interruption mid-transaction, backup restoration or active room attempt persistence.
- QA-I01 Reuse the candidate chicken/wolf real two-client smoke fixtures in isolated process runs; verify committed pets after restart. Existing donor tests are supplementary, not independent proof of all behavior. Pending taming attempts are currently memory-only: approved restart durability requirement remains FAIL unless manager formally changes it or INT fixes it.
- QA-C01 CORE candidate must additionally pass preview lifecycle tests, same-route profiling and owner touch/keyboard/placement tests. No inference that a rendering optimization fixes unrelated stalls.
- New tests must record candidate SHA, runner/browser version, exact error, screenshots and logs. Do not approve on build success alone. A failing prerequisite blocks downstream tests; distinguish FAIL from BLOCKED.

## One owner session (only after a combined candidate passes automated gates)
Record build SHA; iPhone model/iOS/Safari version, PC CPU/GPU/RAM/OS/browser version, graphics quality/shadows/particles/render distance, resolution/orientation, network and monitor state. Use a disposable test character and a safe test area, not Maewing's real saves. Compare baseline and candidate on same hardware and route when both are available. On each device run 15 minutes active gameplay, including stationary rotation, traversal, combat and building. Record p95/max frame interval, average FPS, slow tick p95, RTT, location, screenshots and whether any stall followed tab/app switching. No active stall over 250 ms; sustained >=30 FPS iPhone, >=60 PC on agreed hardware; server tick p95 <50 ms. Exclude intentional background suspension but test recovery separately.
1. Move up/down hills, across chunk boundaries and into obstacles; release joystick off control, cancel by switching apps, release keyboard while unfocused, return. No stuck movement or unintended attack.
2. Gather with tool, check no combat switch; engage hostile, verify preferred weapon and combat bar; kill it, immediate exploration; manual override/reset.
3. Assign kit, aim/rotate/distance, invalid placement, cancel, switch kits, open inventory, combat interruption; verify ghost disappears and bag unchanged on cancel. Place once; second client sees exactly one piece and correct door state.
4. Feed chicken; subdue wolf and feed; peer sees state and cannot steal claim. Confirm completed ownership and remaining food; reconnect. Test restart recovery on isolated tooling, never restart live server for owner test.
5. Submit screenshots and exact FAIL steps; no feature approval until QA validates all gates.

## Storage
Render database drak-playtest-db-8z2f expires 2027-01-07 13:44 UTC. Free key-value cache is not campaign storage. Simplest recommended upgrade: existing paid Basic 256 MB PostgreSQL ~$6/month + $0.30/GB/month; retain free web and key-value for preview. Zero-cost alternative Neon PostgreSQL free tier (quota/cold start/network and migration risks). Before any change: encrypted pg_dump, restore into disposable PostgreSQL 16, compare table counts and critical saves, run migrations/tests, retain original until manager approves cutover. No billing or infrastructure change authorized by QA.

Sources: https://render.com/pricing ; https://render.com/docs/free ; https://neon.com/faqs ; PRs #3/#4; GitHub run 49527315381.
