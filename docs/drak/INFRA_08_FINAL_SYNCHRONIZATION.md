# INFRA-08: write freeze and final Neon synchronization

Date: 2026-12-15 UTC. Status: **engineering synchronization PASS; connectivity switch withheld for independent QA and private environment safeguards.** Owner authorized downtime and migration and confirmed offline key custody. Independent QA conditional GO accepted the logical backup alternative; final verification remains required.

## Freeze evidence
- Production Render service srv-dcc0jncipgvc738i6tjg, revision 7e4d46e2c46cd51fbb3e05de2b59ce433af047dc, last live deployment dep-dcgi6bs9v7es739ki20g. Hosted-preview HEAD matches; auto-deploy off.
- Maintenance mode enabled by owner at 14:03:38 UTC (Render event). Service suspended at 14:04:48 UTC after explicit authorization. Maintenance mode remains enabled.
- Initially six idle private sessions and one instance metric remained. Waited for instance count zero before preparing the disconnected target; did not switch connectivity. Instance count zero from 14:05:30 UTC onward. Shutdown start at 14:06:49.179 UTC; Colyseus logged already_shutting_down, then server.shutdown.complete at 14:06:49.183 UTC, no timeout reported. Six sessions disappeared; source read at 14:07:40.658886 UTC showed zero other client sessions, zero active sessions and zero open transactions. No source writer observed during snapshot.
- Original source dpg-dcc0j7sipgvc738i55e0-a retained. No termination SQL, schema changes or writes issued to original database. Original Render DB expires 2027-01-07 13:44 UTC.

## Synchronization evidence
- Source snapshot 14:07:11.419496 UTC: single PostgreSQL statement, 12 public table payloads in canonical JSONB, ID C collation, UTC. All counts/digests matched INFRA-06 independently restored archive/recovery copy; no changed data requiring new archive. Source migration ledger 12/12 exact file checksums against pinned baseline, completed with no rollback.
- Destination is exact Neon main br-purple-cloud-bdbsrv2j, database drak, endpoint ep-tiny-dust-bdnsxdgk; verified empty immediately before restore. Recreated 35 schema statements from 12 pinned migrations, original ledger DDL, and all actual rows in one transaction with a digest/count assertion that aborts on mismatch.
- Post-restore independent readback by infrastructure using scripts/drak-cutover-fingerprint.sql (92304f3): source and Neon main full canonical fingerprint equal. 163/163 records, all 12 tables, 152 column definitions, 15 constraints, 26 indexes, 12 ledger entries, all completed. Readback source after shutdown verified no drift. No player payloads or credentials published.
- Project reports 2133 CU-seconds used (~0.5925 CU-h; ~99.4075 remaining of 100 monthly, counters may lag). No paid change.

## Release hold and next authorized steps
1. Independent QA run exact read-only fingerprint on original source and Neon main, verify freeze evidence and 12 baseline migrations (not staging's 13). No staging candidate or gameplay merge. Prisma CLI status on production target still not executed. Confirm schema/readiness at pinned baseline using trusted private environment; no login or game writers before recording the first-write boundary.
2. Owner/manager privately save original DATABASE_URL from Render Environment for rollback. Connector lists key names only, not existing values. Production DATABASE_URL has not changed. Existing JWT, invite, Redis, all other variables untouched. After QA final target acceptance, update DATABASE_URL only with exact direct TLS Neon main URL privately; keep maintenance enabled. Resume existing paid service once, verify pinned baseline and maintain gate; no duplicate deploy.
3. Verify private DB connection/read-only smoke and migration status. Independent QA accepts before opening writes or public traffic. Record first possible write boundary; subsequent rollback requires reconciliation. Original Render DB and temporary restricted access retained. Do not remove original or switch automatically in response to this evidence.
4. Until QA final target gate and private secret custody are verified, service remains suspended in maintenance. Management may elect rollback to original unchanged connection under maintenance instead of extending downtime.

No production connectivity change, deployment, gameplay change, source deletion or additional cost.
