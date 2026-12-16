# INFRA-02: Actual-source Neon migration rehearsal

Date: 2026-12-15 UTC. Baseline: `7e4d46e2c46cd51fbb3e05de2b59ce433af047dc`.

**Production cutover is withheld.** This document supersedes INFRA-01's source access and restoration blockers, but not its independent backup, staging acceptance, or owner approval gates. No production database connectivity changes, deploys, gameplay edits or source deletions were performed.

## Access and consistent source export

Management's restricted Render allowlist was verified. Three individual /32 entries allow the approved integration; no unrestricted rule is present. The source remains available, PostgreSQL 16.16, with a reported size of 8,903,703 bytes. It expires 2027-01-07 at 13:44 UTC.

A single read-only SQL statement captured all 12 public tables from one PostgreSQL statement snapshot at **2026-12-15 11:58:47.554716 UTC**. The application schema was recreated from the exact 12 versioned migration files and the source Prisma ledger definition on a fresh isolated Neon branch, `infra-02-source-rehearsal`. No sequences, views or routines were present in the public source schema. The data was transferred directly between authorized database operations, in one target transaction; no row payloads, password hashes, credentials or connection strings were published or committed. This is a logical table-data export, not a native pg_dump archive.

## Data and schema evidence

| Table | Source snapshot | Restored | SHA-256 match |
|---|---:|---:|---|
| User | 1 | 1 | PASS |
| Character | 2 | 2 | PASS |
| AuctionListing | 0 | 0 | PASS |
| AuditLog | 144 | 144 | PASS |
| DrakResourceNode | 1 | 1 | PASS |
| DrakStructure | 0 | 0 | PASS |
| DrakLootDrop | 0 | 0 | PASS |
| Guild | 0 | 0 | PASS |
| LeaderboardEntry | 3 | 3 | PASS |
| Mail | 0 | 0 | PASS |
| World | 0 | 0 | PASS |
| _prisma_migrations | 12 | 12 | PASS |
| **Total** | **163** | **163** | **12/12 tables** |

Canonical PostgreSQL JSONB table payloads were ordered by primary ID using C collation and hashed server-side with SHA-256; timestamps used UTC. All source counts and digests matched restored values. The public schema comparison also matched all 152 column definitions (type, order, nullability, default), all 15 named constraints and all 26 index definitions. The 12 restored ledger checksums independently matched the exact migration file contents at the baseline; all were finished, none rolled back, each recorded one applied step. Prisma CLI migrate status and full database-level ACL/ownership/extension equivalence were not executed or claimed.

## Recovery and restart evidence

- Restarted the isolated restored Neon compute. PostgreSQL postmaster start time changed from 11:57:39.648166 to 11:59:17.997641 UTC. All 12 table digests matched before and after.
- Created a separate Neon recovery branch, `infra-02-source-backup`, from the restored branch. Independently queried that branch: 12/12 table counts and digests matched, totaling 163 rows.
- Both INFRA-02 computes were suspended after verification. No paid resources were provisioned.
- The original Render source remains intact; the Neon recovery branch is a same-provider logical recovery copy, not an independent encrypted archive. No native pg_dump file or off-provider backup was produced because the available source integration is read-only SQL and has no secure binary export or shell operation.
- The default Neon main and unrelated QA branches were not modified. The production Render deployment remains live on the baseline commit, deployment created by the server upgrade at 11:23 UTC.

## Remaining release gates

- [x] Verify source access without unrestricted exposure.
- [x] Capture consistent source table data, restore on isolated Neon, validate row counts, hashes, schema and migration ledger.
- [x] Verify real restored-data restart persistence and separate recovery branch.
- [ ] Create independent encrypted native backup with PostgreSQL 16 pg_dump and test restore using authorized private shell/workstation as described in INFRA-01. Verify full schema/ownership/ACL/extension expectations as applicable.
- [ ] Run Prisma migrate status and isolated application acceptance: existing login, character selection, two-player gameplay, new inventory/building/loot writes, reconnect and game server restart. Existing structure/loot tables are empty, so source-copy checks alone do not test live mutations.
- [ ] Measure direct Render-to-Neon cold/warm query latency and live application idle suspension/compute usage. INFRA-01 connector timings were not game-server network timings.
- [ ] QA independently verifies results. No production connectivity change without separate owner approval; final consistent source capture after approved write freeze is required because live changes after the rehearsal timestamp are not in this copy.
- [ ] Remove temporary source allowlist entries when QA/export access is no longer needed. The integration cannot edit them; management must perform that step. Preserve original source for rollback, and address its expiration before January 7.

No production cutover, merge or deployment is authorized by this document.
