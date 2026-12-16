# INFRA-05: hosted multiplayer, restart and memory acceptance

**Result: assigned INFRA-05 checks PASS. Production cutover remains WITHHELD pending independent QA and remaining INFRA-03 release gates.**

## Provenance and isolation
- Combined QA candidate: 4407b502a4043165320fbf856bae7f53109a8d75. Existing successful QA regression runs 49534018832 and 49534018823 reused; no gameplay source edits.
- Staging-only revision: 3b0fa640b13afa869a501d8d1f89f5f1cb052d95, branch drak/infra-03-staging.
- Render staging deployment dep-dcgjhjon74is73f0sfbg, service srv-dcgj8eugekts73f6faag, free Ohio instance. Render marked LIVE at 2026-12-15 12:58:32.569 UTC. URL https://drak-infra03-stage-m4cf.onrender.com. Dashboard https://dashboard.render.com/web/srv-dcgj8eugekts73f6faag.
- Stage-only PostgreSQL host guard (direct or exact pooled endpoint), database name, TLS, service identity and staging flag verified before queries. External Redis URL rejected before local Redis starts. Existing production auth/Colyseus configuration reused.
- Local Redis bound to 127.0.0.1, random password, protected mode, 16 MiB dataset cap, noeviction and no persistence. Existing ioredis dependency reused; no new npm dependencies. Build script prepares a pinned checksum-verified Redis binary on the staging branch. No production Redis change or paid resources.
- Initial failed staging attempts: missing Redis caused production-mode auth startup failure; then a synthetic name exceeded the existing 16-character maximum. Corrected only the staging harness; did not relax gameplay validation.

## Hosted acceptance evidence (UTC)
| Check | Time | Result |
|---|---|---|
| Stage isolation and 512 MiB cgroup limit | 12:57:04 | PASS |
| Authenticated local Redis config and PING | 12:57:04 | PASS |
| Render-to-Neon latency | 12:57:05 | PASS |
| Prisma migrate deploy/status | 12:57:33 | PASS |
| Real game process health | 12:57:46 | PASS |
| Two independent authenticated WebSocket clients in same world | 12:57:58 | PASS |
| Shield unequip persisted and reflected in both clients | 12:57:59 | PASS |
| Graceful game process shutdown (exit 0) | 12:57:59 | PASS |
| New game PID and health | 12:58:11 | PASS |
| Both players log in, rejoin, saved gear equality and peer state | 12:58:18 | PASS |
| Test completion and second graceful shutdown | 12:58:19 | PASS |
| Normal staging service starts and Render marks LIVE | 12:58:32 | PASS |

Independent readback from staging database: 13/13 migrations finished without rollback; two synthetic characters present. Colyseus warnings for unhandled dailyReward, questUpdate, mail:unreadCount and drakPrivateGear messages were emitted by the minimal probe clients; not evidence of a browser-client regression, but full browser behavior is outside this test.

## Memory and latency
Sampled total cgroup memory every 250 ms, including Redis, game, probe and subprocesses. Limit 512 MiB; guard stops test at 450 MiB or 90% of limit, whichever is lower. Observed successful run:
| Phase | Container MiB |
|---|---:|
| Redis ready | 32.42 |
| First game start | 126.36 |
| Two players | 139.13 |
| Gear committed | 138.82 |
| Game restarted | 129.92 |
| Two players reconnected | 137.73 |
| Final server launch (before readiness) | 78.53 |
Peak sampled through test completion and final launch: 139.26 MiB (27.2% of limit); Redis RSS 5.38 MiB, max observed Redis allocated memory 1.48 MiB. Earlier unsuccessful test reached 187.4 MiB at initial server readiness, also under limit. Render separately confirmed 512 MiB limit. These are short two-client tests, not a sustained ten-player load certification.

Latest run: 30 warm reads p50 1.93 ms, p95 5.82 ms, max 105.25 ms; 30 two-read transactions p50 7.66 ms, p95 47.99 ms, max 56.73 ms. First query including connection initialization 514.4 ms (not certified cold wake). Both p95 thresholds passed (30/100 ms). No source latency comparison in this test.

## Remaining gates
- QA independently reviews this evidence and consolidates manual device testing; no redundant full automated regression requested.
- Local Redis is for staging only. The game process was restarted while Redis stayed alive; full container recycle would lose temporary Redis sessions. Character gear persisted in Neon. No claim of full instance restart/session persistence, ten-player soak, or production idle compute verification.
- Staging remains live for QA; suspend the staging service after QA no longer needs it to avoid consuming free quotas.
- Real independent encrypted native production dump/restore, final write-frozen capture, approved source access removal, QA release approval and explicit production cutover approval remain outstanding. INFRA-03 rollback plan remains applicable. Original Render source available, expiry 2027-01-07 13:44 UTC; three temporary allowlist entries remain.
- Verified original production deployment still LIVE at 7e4d46e2, same deployment dep-dcgi6bs9v7es739ki20g; only existing production Key Value resource red-dcc0j7sipgvc738i5580 is listed. No production environment mutation, merge, deployment, deletion or purchase. Monthly infrastructure remains $7.
