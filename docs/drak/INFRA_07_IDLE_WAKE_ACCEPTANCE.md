# INFRA-07: application-idle suspension and wake acceptance

Date 2026-12-15 UTC. Engineering acceptance: PASS for isolated staging idle and wake; production cutover remains WITHHELD.

## Test evidence

- Stage-only commit 5e94c2c754f612e6f35e256613a0b871d6d807b8, deployment dep-dcgk0p6c6qcc73f6dp70, LIVE on existing free Ohio service srv-dcgj8eugekts73f6faag. Combined QA candidate remains the underlying game code. Only staging probe changed; database target/service identity/TLS and authenticated loopback Redis guards retained.
- Neon stage endpoint ep-holy-hill-bdfqgx6s, fixed 0.25 CU. Timeout 0 means plan default (five minutes), not disabled. No manual suspend/start calls, direct staging SQL, or other known test traffic during observation. Control-plane state reads only. Probe registered one synthetic account, joined, read gear, left, and thereafter used only the memory-only /health endpoint.
- 13:30:32.276: zero-player idle window began, game PID 193. Health reports at 0, 60, 120, 180, 240, 300, 360, 420 and 480 seconds: zero players/rooms, same PID, uptime monotonically advanced 16 to 496 seconds.
- 13:35:45: provider operation suspend_compute started; finished 13:35:46, state idle. 313.724 seconds from idle window start. Endpoint still idle at 6-minute and 7-minute health checks; application remained live. Last recorded activity timestamp was 13:30:15 (provider timestamp granularity/lag; measured interval is from controlled application idle start).
- 13:38:32.301: ordinary application login began. Neon start_compute at 13:38:32 finished. 13:38:36.799: wake result PASS, cold login including application authentication 2685.77 ms, saved gear matched, player rejoined, same PID. No application restart or manual Neon wake. Total observed zero-player window 480 s. Staging remains live for QA.
- Production was checked afterward: same LIVE deployment dep-dcgi6bs9v7es739ki20g at baseline 7e4d46e2, no connectivity change.

## Scope and cost

PASS for a single observed application idle/wake cycle on combined-candidate staging. Baseline and combined candidate share Prisma client initialization, memory-only /health and player-driven 20-second autosave; this is not a direct production idle test. Do not certify unlimited idle behavior or WAN login latency. Cold login can take a few seconds. Verify actual production idle/wake after separately approved database-only cutover; do not add SQL health keepalives. Neon detailed metering unavailable on Free; 100 CU-h/project/month, equivalent to 400 active hours at fixed 0.25 CU. Confirm current dashboard usage and monitor quotas across branches. No upgrades approved.

## Handoff

Final runbook: docs/drak/INFRA_07_DATABASE_ONLY_CUTOVER.md (0f1904f). Read-only verification SQL scripts/drak-cutover-fingerprint.sql (92304f3), tested full JSON exact match on original source/recovery: 163 rows, 12 tables, 152 columns, 15 constraints, 26 indexes, 12 migration entries. Source is available, expires Jan 7 2027 13:44 UTC; main target empty at preflight. Existing source read showed 6 other idle client connections, no active clients/open transactions at instant of check, not a write freeze.

QA: independently review archive/idle evidence, accept logical backup alternative, confirm owner recovery-key custody, validate current dashboard quota, and final target fingerprint before any switch. Release staging for consolidated QA testing. Manager must coordinate dashboard maintenance/SSH and later temporary allowlist removal; connector lacks those controls. No merge, production deployment, connectivity change, deletion or added cost. Separate explicit maintenance and connection switch approval required.
