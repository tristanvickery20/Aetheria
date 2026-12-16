# INFRA-07: database-only cutover execution runbook

Status: prepared, **not authorized to execute**. Date: 2026-12-15 UTC. Supersedes the cutover sequence in INFRA-03/06; does not supersede outstanding QA approval.

## Scope and ownership

- Source: existing production Render PostgreSQL 16, dpg-dcc0j7sipgvc738i55e0-a. Source available, 3 temporary narrow allowlist rules; expires 2027-01-07 13:44 UTC.
- Existing production game: srv-dcc0jncipgvc738i6tjg, Starter 0.5 vCPU / 512 MiB, Ohio, auto-deploy off, branch drak/hosted-preview. Confirmed HEAD and live revision both 7e4d46e2c46cd51fbb3e05de2b59ce433af047dc. Live deployment dep-dcgi6bs9v7es739ki20g. No build command, start command, JWT, invite, Redis, network or gameplay changes in this release.
- Destination: Neon project icy-fire-64611356, default main br-purple-cloud-bdbsrv2j, ep-tiny-dust-bdnsxdgk, database drak, Ohio, PostgreSQL 16. Main explicitly rechecked empty: 0 public tables, no Prisma ledger. Main compute suspended after readback. Staging and all recovery branches forbidden as production targets.
- Source versus verified recovery copy rechecked: 163 rows, 12/12 table counts/digests identical. This is a preflight check, not final synchronization.
- QA reviews INFRA-06 logical archive alternative, idle test evidence, and signs off independently. Manager approves maintenance and explicit connectivity switch. CORE/INT cannot merge to hosted-preview during database-only operation. Owner confirms confidential recovery kit stored separately/offline. Confirm actual Neon quota dashboard before approval; no paid changes. Stage has candidate 13 migrations, current baseline has 12; do not run candidate migrations on source or target.
- Render's connector cannot change maintenance mode, open private SSH or alter database allowlist. A manager with dashboard access is needed for those operations. Never send connection strings or recovery private key through chat or public repository.

## Preconditions (all mandatory before starting)

1. Confirm QA approval of independent encrypted logical archive plus verified native roundtrip from reconstructed snapshot (not a direct source-native archive). If QA requires direct native dump, trusted operator must execute INFRA-03 pg_dump procedure before proceeding. Confirm key custody and a readable encrypted backup off-provider.
2. Verify target is empty, baseline branch pinned, source available, old URL recoverable from private Render Environment settings, production Redis unchanged, free quota sufficient. Confirm maintenance/SSH operator available. No other release or schema migrations in progress.
3. Agree on outage and abort criteria. Announce maintenance. No changes until explicit owner/manager authorization. Keep source accessible during cutover, do not delete or cancel it.

## Ordered migration sequence

A. Freeze writes (approved maintenance only)
- Manager enables Maintenance Mode on existing paid Render service. Public endpoints should return 503; private network/SSH remains reachable. Render maintenance does not stop the process, so it is not proof of a write freeze.
- Drain active users and confirm no other database writers. If needed, suspend existing game service only after approval; verify shutdown complete in logs (no timeout/failure) and no application sessions/writes. Never suspend source DB or production Redis. Confirm via read-only pg_stat_activity and application logs; check stable table fingerprints in two reads. A timed-out shutdown or live writer is an abort condition. Keep maintenance enabled through resume and validation. If dashboard cannot retain maintenance during suspend/resume, stop and obtain a tested traffic gate before proceeding.
- Record UTC freeze time and exact live commit, deployment, source/target IDs and nonsecret fingerprints. No credentials in evidence.

B. Final consistent synchronization (while frozen, before switching)
- Recheck source in a single SQL statement snapshot: all 12 public tables, including _prisma_migrations, ordered by id COLLATE "C", canonical JSONB, UTC timestamps, SHA-256 digests and counts. Do not print row contents. Validate exactly one complete payload per expected table. Verify original 12 migration checksums against pinned baseline and schema definitions. If any data changed since INFRA-06, produce fresh encrypted independent archive using verified owner public key, read back ciphertext and verify recoverability (or direct native source dump if authorized). Never overwrite previous backup.
- Reuse INFRA-02 verified logical restore approach on the empty main target: exact ordered baseline migration SQL + exact ledger DDL, then actual source rows in FK-safe order, one transaction where possible. If using native source dump, restore with no-owner/no-privileges, exit-on-error, single transaction, no destructive options. Do not write to staging or old source. Fail closed on nonempty main or any mismatch; no destructive cleanup without separate approval.
- Compare target/source table counts and SHA-256 digests, column order/types/defaults/nullability, named constraints, indexes, 12 completed ledger entries and exact file checksums; compare actual counts against fresh snapshot, not hardcoded 163 if new data exists. Check Prisma migrate status using direct Neon TLS connection at pinned baseline, and verify schema drift using approved baseline schema. The existing start command runs prisma migrate deploy; must be a no-op at the verified baseline. Confirm final source fingerprint again before proceeding. Any mismatch or source change aborts; do not switch.

C. Controlled connectivity switch (separate approval)
- Confirm freeze still in effect, QA has signed final target verification and owner explicitly approves connection switch. Record old private DATABASE_URL securely; keep source and managed Redis intact.
- Manager copies the **direct** Neon main drak URL with TLS into production Render DATABASE_URL only; retain existing production environment values. Use dashboard/private secret input, not chat. Save without deploying if suspended. Verify branch HEAD still equals pinned baseline. If suspended, resume once (paid service starts new deployment); do not trigger a duplicate deploy. If not suspended and verified no writers, one controlled deploy with merged env update. Public maintenance remains enabled. If old instance is still alive, verify terminated before validation.
- Use private SSH/loopback checks with production settings: health, baseline migration status, read-only source-versus-target fingerprint, existing character read path where no writes are expected. The normal login route may update persistent state; do not call it a read-only check. Do not exercise write-capable API until explicit acceptance of rollback boundary. Health alone is not DB readiness; confirm actual SQL query on correct target and no startup errors.
- Once QA accepts and owner authorizes opening writes, record UTC boundary **before first possible new write**, run controlled login/reconnect/persistence smoke, monitor error rate, latency, memory and Neon state. Reopen public traffic after acceptance. If smoke writes occurred, rollback requires reconciliation, even if public traffic is closed.
- Post-cutover verify normal user login, character state, equipment, save/reconnect, no wrong DB or missing schema, game health. Watch p95 SQL against provisional 30 ms reads / 100 ms two-read transactions and actual user latency; watch Neon active-time/quota, do not poll SQL during idle windows. QA performs a single consolidated iPhone/PC gameplay session for separate release, not duplicate regression.

D. Abort and rollback
- Before any Neon writes: keep maintenance on, stop new instance and verify no writers, restore original DATABASE_URL privately, recheck pinned baseline and resume/redeploy once. Verify source availability and readback, then reopen on approval. A code rollback alone does not guarantee environment rollback.
- After any Neon writes: freeze both sides and preserve encrypted snapshots; compare/reconcile new data into source or approved recovery target; get QA/owner approval before changing connection. Never blindly revert or overwrite diverged data.
- Retain original DB and restricted network rules until manager/QA no longer require them. Then manager removes only the three temporary /32 entries and any explicitly approved workstation /32; verify intended restricted access and unaffected internal connectivity. No source deletion, no paid extension without approval. Source expiration Jan 7 is a hard rollback deadline.

## Operational budget

Neon fixed at 0.25 CU, Free includes 100 CU-h/project/month; 400 active hours at this capacity shared by all branches. Keep inactive branches idle and avoid SQL keepalive probes. 24/7 active would be ~180 CU-h in 30 days. Exact usage unavailable via free consumption API; monitor dashboard at 50/75/90% and plan mitigation before quota exhaustion. No automatic upgrade. Keep game at existing $7/month Render tier. Control-plane status requests do not wake compute. Provider references: https://neon.com/docs/introduction/scale-to-zero ; https://neon.com/pricing ; https://render.com/docs/maintenance-mode ; https://render.com/docs/configure-environment-variables .

## Required signoffs

- QA independent archive acceptance + staging idle/wake evidence + final target verification.
- Owner recovery-key custody + maintenance authorization + explicit connection switch + write-open authorization.
- Manager verifies current source expiry, no concurrent merge, traffic gate/SSH operator, and access-rule cleanup after QA.

No production action performed by this document.
