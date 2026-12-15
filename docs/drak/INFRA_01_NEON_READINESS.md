# INFRA-01: Neon migration readiness and QA acceptance gate

Date: 2026-12-15 (UTC). Baseline: `7e4d46e2c46cd51fbb3e05de2b59ce433af047dc`.

**Release gate: WITHHELD.** No production DB connection changes, gameplay changes, deploys or source deletion were performed. CORE and INT candidates remain separate.

## Observed evidence

| Test | Result | Evidence |
|---|---|---|
| Compatibility | PASS (isolated) | PostgreSQL 16; target in Ohio, matching Render. |
| Schema rehearsal | PASS | All 12 versioned migrations, 35 statements, 11 gameplay tables, constraints verified on QA branch. |
| Restart persistence | PASS (synthetic) | Postmaster start changed from 11:36:03 to 11:45:09 UTC. HP 12, structure revision 1, loot quantity 2 and resource remaining 3 matched before/after. |
| Recovery drill | PASS (synthetic branch copy) | Independent branch created 11:45:42 UTC returned the same four values and all 11 tables. Not an off-provider backup. |
| Idle suspension | PASS (unconnected main) | Last active 11:39:44; suspended 11:44:46 (302 seconds). Forced suspension and wake also passed on QA compute. All unused endpoints suspended after testing. |
| Connector timing | Informational only | SELECT 1 cold 2169 ms; warm 942, 1113, 1132, 953 ms. Includes connector overhead, not Render-to-Neon RTT. |
| Backup protection | PARTIAL | Six-hour Neon history retention; no automatic snapshot schedule; snapshot request on non-root QA branch rejected. |
| Source export | BLOCKED | Render source denies external connections; available integration cannot mutate networking, open private shell, or transfer binary dump. |
| Player data and Prisma history | BLOCKED | Destination main has zero public tables and no _prisma_migrations ledger. Schema rehearsal is not a restored migration ledger. |
| Actual game and multiplayer restart | NOT TESTED | No staging server has been deployed for this migration. |
| Live-server idle suspension / network latency | NOT TESTED | Requires isolated staging application and direct measurements. |

Neon free configuration actually observed: 0.25 CU minimum and maximum, 1 GiB logical storage limit, six-hour restore history. Do not assume higher configured compute or unlimited active time. Code inspection: character autosave every 20 seconds for active real players, building refresh every 2.5 seconds when players are in field; other background work must be measured on staging.

Original Render source remains available and unchanged; expires 2027-01-07 13:44 UTC. This is a hard operational deadline, not a safe backup.

## Secure migration procedure (pending execution)

Prefer a trusted migration workstation, or an authorized Render shell using internal network access and a secure off-host backup destination. If a workstation uses external access, temporarily allow only its trusted public IP /32 in Render Networking and revoke it immediately after the export. Never allow unrestricted public access. The Render integration's read-only SQL access is not a substitute for a complete logical export. Do not put credentials, dumps, user records, hashes or database URLs into this repository, chat, logs or CI artifacts.

1. Use PostgreSQL 16 client utilities; use TLS for external connections. Supply connection strings via private local secret inputs. With a secure working directory (`umask 077`), execute a complete, consistent logical export:

   ```sh
   pg_dump --format=custom --no-owner --no-privileges \
     --file=drak-precutover.dump "$SOURCE_DATABASE_URL"
   pg_restore --list drak-precutover.dump > drak-precutover.manifest
   sha256sum drak-precutover.dump
   ```

   No table filters; retain the exact Prisma migration ledger, application data, schema, sequences and constraints. Encrypt backup off-host and verify decryptability and checksum. The manifest contains schema metadata and is not itself a backup. Do not store an unencrypted archive on ephemeral Render storage.

2. Restore into an empty, isolated Neon destination with no manually pre-applied schema:

   ```sh
   pg_restore --exit-on-error --single-transaction \
     --no-owner --no-privileges --dbname="$TARGET_DATABASE_URL" \
     drak-precutover.dump
   ```

   No destructive flags. Check exit status, counts, constraints, indexes and migration ledger. Compare per-table exact counts and canonical sorted row digests against the source snapshot, including _prisma_migrations; compare migration names, checksums, finished/rollback state and baseline. Run Prisma migrate status against destination; check schema drift. Never publish row contents or hashes of credentials. If writes continue during verification, distinguish the export snapshot from later live state.

3. Deploy isolated staging on the exact baseline after coordinating with QA; do not alter production. Test registration, login, two-player gameplay, reconnect, inventory, building/resource persistence and server restart. Measure Render-to-Neon cold and warm query RTT, p50/p95 and error rate, alongside source DB baseline. Confirm actual app idles without ongoing background queries and estimate compute quota. Verify independent encrypted backup by restoring it to a separate empty test database.

4. Before any eventual cutover, obtain explicit approval, coordinate with CORE/INT and QA, quiesce production writes, capture a final consistent dump and repeat verification. Keep old database and its original connectivity details securely for rollback. No cutover before QA signoff. Post-cutover writes need a reconciliation plan before rollback to avoid losing new data.

## QA acceptance criteria

- [ ] Secure full source dump and verified off-provider recovery.
- [ ] Exact source snapshot data and migration history restored and matched.
- [ ] Actual staging gameplay and multiplayer restart tests pass.
- [ ] Render-side latency and app-idle suspension verified.
- [ ] Source access restriction retained or temporarily narrowed and restored.
- [ ] QA reviews evidence independently; owner approves production cutover separately.

Public vendor references: https://render.com/docs/postgresql-creating-connecting ; https://render.com/docs/postgresql-backups ; https://render.com/docs/ssh ; https://neon.com/faqs .
