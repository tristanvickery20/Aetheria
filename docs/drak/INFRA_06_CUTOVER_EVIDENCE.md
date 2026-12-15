# INFRA-06: Independent encrypted archive, ten-client load and cutover gate

Date: 2026-12-15 UTC. **Engineering verification PASS; production cutover WITHHELD pending independent QA and owner approval.**

## Independent backup and restore

- Fresh production snapshot captured 13:08:44.375298 UTC, baseline 7e4d46e2. All 163 rows, 12 public tables and the original 12 Prisma migrations matched the prior recovery copy using exact table counts and SHA-256 of ordered canonical PostgreSQL JSONB.
- Produced an OpenPGP AES-256 encrypted logical archive (10,936 bytes) containing all 12 canonical table payloads, exact migration SQL files, ledger DDL, manifest and snapshot metadata. Ciphertext SHA-256: 5d61110d024995d100714d26bc717c42acdc897f723472a6a40157bebed4eb48. Plaintext SHA-256: b985234699e52f8925a8b82449599c2fdd6c7cd9395e298d627e448615a8f981.
- Stored ciphertext only off-provider in the owner's personal Google Drive; permission readback showed owner-only and not shared. Read back the ciphertext, verified bytes/hash, downloaded the archive, decrypted with GnuPG in a separate local runtime, and verified all table and migration digests. Generated password-protected recovery key; private key/passphrase kit is separately delivered to owner, NOT in Drive/GitHub/Render/Neon. Owner must retain it offline. Public key fingerprint 0D3479964C5E97798C6F6DBF0FC2B2E0E96EC74A. Key re-import/decryption verified in a fresh keyring.
- Actual archived plaintext was streamed from local GnuPG decryption into one-time symmetric encryption. Verified identical plaintext SHA on a dedicated free restore-only Render container, no connection to production or staging DB. Branch drak/infra-06-restore-only commit 70d6dedbe1f1621f6a30ec8b7098320415e3bcf0, service srv-dcgjqbbl550s73fbbvf0, deployment dep-dcgjqbjl550s73fbc0m0. Restored into fresh PostgreSQL 16.16 over a private Unix socket. At 13:14:58 UTC: 163/163 rows, 12/12 table digests, 12/12 migrations, 152 columns, 15 constraints, 26 indexes verified. At 13:15:00: generated a native custom-format pg_dump (29,456 bytes) in memory, restored it into a second empty local DB and verified identical data/schema counts. Both temporary databases removed; runner environment transfer secrets cleared; runner suspended. Temporary encrypted transit file moved to Trash. Archival private key never passed to runner.
- Important distinction: independent archived artifact is a logical backup, not a direct native pg_dump of the live source cluster. Native pg_dump/pg_restore roundtrip was performed on the faithfully reconstructed snapshot. Full source cluster ACL/ownership/roles are outside archive scope. Request QA/manager acceptance of this verified alternative; do not mislabel it as a direct native source dump.

## Sustained ten-player staging test

Stage-only commit 09fba8ba6a1a7a0338d55eff9d9e04a3ebbd0bfa; Render deployment dep-dcgjkrivcj2c73dmpkv0 LIVE on isolated free Ohio service. Existing combined QA candidate 4407b50 and authenticated local Redis reused. Production code and Redis untouched. Ten distinct authenticated Colyseus clients joined the same room, issued movement input at approximately 5Hz, queried autosave timestamps once per minute and sampled server metrics every 5 seconds. No full browser or WAN-latency simulation.

| Metric | Result |
|---|---:|
| Soak start / end UTC | 13:05:13 / 13:15:14 |
| Sustained duration | 601.11 s |
| Concurrent players | 10 |
| Movement input messages | 29,280 |
| Observed movement updates | 28,732 |
| Characters with advanced save timestamp | 10/10 |
| Disconnect/error events | 0 |
| Perf replies | 120/120 |
| Probe RTT p50 / p95 / max, local loopback | 0.65 / 3.12 / 193.73 ms |
| Window tick p95 median / p95 / max | 2 / 8 / 100 ms |
| Window tick-gap p95 median / p95 / max | 52 / 100 / 201 ms |
| Peak sampled cgroup memory, 250 ms samples | 184.62 / 512 MiB (36.1%) |
| Render sampled memory maximum | 163,909,630 B (30 s resolution) |
| Render sampled CPU max / limit | 0.15 / 0.15 vCPU |

Soak result PASS, 10/10 clients remained visible, no disconnections, all autosaves. CPU reached free-instance limit; occasional tick-gap outliers require normal device playtest. Existing paid production 0.5 vCPU offers more CPU but was not load-tested here. Probe clients lacked handlers for some nonessential world messages; warnings are expected from headless harness, not browser behavior evidence. No game production changes.

## Neon compute and cost

Stage compute fixed 0.25 CU (min=max). Active endpoint timestamp 12:54:30 UTC, explicitly suspended after clients disconnected at 13:16:12 UTC (21m42s reported active window). Estimated compute for 601.11-second soak = 0.04174 CU-h; full observed active window including setup/idle = 0.09042 CU-h. Branch counters before and after reported 620 active seconds/158 compute seconds, unchanged despite test. Detailed consumption API returned HTTP 403 (paid-plan only). These estimates derive from observed duration and fixed capacity, not fresh billed metering. Neon Free published quota 100 CU-h/project/month (https://neon.com/pricing ; https://neon.com/faqs/free-plan-limits-and-quotas), equivalent to 400 active hours at 0.25 CU including ALL project branches. Continuous 24/7 DB activity will exceed free quota. Stage compute and unused export/recovery/main computes suspended after testing; stage service remains available to QA and can wake its database. Verify automatic application-idle suspension and actual monthly usage dashboard; no paid upgrade approved. Restore-only service free and suspended. No recurring additional cost.

## Final synchronization/cutover readiness (not executed)

- Fresh post-test source read matched 163/163 rows in recovery copy; production candidate main remains empty (zero public tables), original Render database available, 3 narrow temporary allowlist entries remain, expiration 2027-01-07 13:44 UTC. Production still LIVE on exact baseline 7e4d46e2 (deployment dep-dcgi6bs9v7es739ki20g). Production managed Redis unchanged.
- Keep database-only migration on existing baseline separate from CORE/INT release unless manager explicitly authorizes combined release. Staging candidate has 13 migrations; baseline production archive has 12. Never connect live server to synthetic staging or export/recovery branches.
- Management/QA: review INFRA-06 evidence, accept verified logical backup alternative or explicitly require source-native dump via trusted shell; confirm owner has secured the recovery kit separately, verify actual Neon dashboard quota and app-idle behavior, approve maintenance/write freeze and candidate. Do not cut over yet.
- After approval, stop new sessions, gracefully drain and freeze all writers; verify no active writes, keep original source and production Redis unchanged. Capture final source snapshot, counts/digests and ledger, encrypt a fresh independent archive with owner public key if any data changed. Reuse INFRA-02 consistent logical transfer or authorized native pg_dump/restore, into the exact empty Neon main target. Verify exact 12 table fingerprints, schema counts, 12 migration file checksums and Prisma status at approved baseline. No destructive restore flags. Do not reuse a stale rehearsal as final state.
- Only with separate explicit connectivity approval, preserve old DATABASE_URL securely, configure live Render service with private Neon main URL and TLS, keep JWT/invite/Redis/other settings unchanged, verify pinned code commit and one controlled deploy; confirm health, login, character state and persistence. Open writes only after QA accepts, record first-write time. Monitor compute and latency.
- Before first Neon write, rollback by restoring original connection and pinned baseline deploy with traffic still closed; after Neon writes, freeze and reconcile new writes before any rollback. Keep original database. Remove temporary source /32 rules after verification by management, not before. Source expiry is a hard deadline for rollback planning.
- No source data, credentials, archive key, private archive URL or recovery kit stored in repository. QA independent signoff requested. User action: secure recovery key kit offline; no production cutover approval implied.
