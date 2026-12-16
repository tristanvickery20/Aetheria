#!/usr/bin/env bash
# Run on an authorized workstation with PostgreSQL 16 tools and a user-held GPG key.
set -euo pipefail
umask 077
export PGOPTIONS='-c timezone=UTC'
export PGCONNECT_TIMEOUT=10
SOURCE=drak-source
RESTORE=drak-infra03-restore
SOURCE_DB=drak_playtest_db_8z2f
RESTORE_DB=drak_infra03_native_restore
fail(){ printf 'INFRA-03: %s\n' "$*" >&2; exit 1; }
query(){ PGSERVICE="$1" psql -X -qAt -v ON_ERROR_STOP=1 -c "$2"; }
identity(){ [[ "$(query "$1" 'SELECT current_database()')" == "$2" ]] || fail 'unexpected database identity'; }
fingerprint(){
  local svc=$1 t sql=''
  for t in AuctionListing AuditLog Character DrakLootDrop DrakResourceNode DrakStructure Guild LeaderboardEntry Mail User World _prisma_migrations; do
    [[ -z "$sql" ]] || sql+=' UNION ALL '
    sql+="SELECT '$t',count(*),encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.id COLLATE \"C\"),'[]'::jsonb)::text,'UTF8')),'hex') FROM public.\"$t\" x"
  done
  query "$svc" "$sql ORDER BY 1"
}
mode=${1:-}; out=${2:-}
[[ -n "$out" ]] || fail 'usage: backup|restore /private/path/archive.gpg [verified-recipient-fingerprint]'
for cmd in psql pg_dump pg_restore gpg sha256sum; do command -v "$cmd" >/dev/null || fail "missing $cmd"; done
case "$mode" in
 backup)
  fingerprint_key=${3:-}; [[ "$fingerprint_key" =~ ^[0-9A-Fa-f]{40}$ ]] || fail 'verified GPG recipient fingerprint required'
  [[ ! -e "$out" && ! -e "$out.sha256" && ! -e "$out.manifest" ]] || fail 'archive or sidecar already exists'
  identity "$SOURCE" "$SOURCE_DB"
  gpg --batch --list-keys "$fingerprint_key" >/dev/null 2>&1 || fail 'recipient public key unavailable'
  tmp=$(mktemp "${out}.partial.XXXXXX"); before=$(mktemp "${out}.before.XXXXXX"); after=$(mktemp "${out}.after.XXXXXX")
  trap 'rm -f -- "$tmp" "$before" "$after"' EXIT
  fingerprint "$SOURCE" > "$before"
  PGSERVICE="$SOURCE" pg_dump --format=custom --no-owner --no-privileges \
    | gpg --batch --yes --no-tty --trust-model always --encrypt --recipient "$fingerprint_key" --output "$tmp"
  fingerprint "$SOURCE" > "$after"
  mv -- "$tmp" "$out"
  sha256sum "$out" | cut -d' ' -f1 > "$out.sha256"
  if ! cmp -s "$before" "$after"; then fail 'source changed during backup; encrypted archive retained, manifest not certified; repeat under write freeze'; fi
  mv -- "$before" "$out.manifest"
  printf 'Encrypted archive and stable source manifest created; independent restore still required.\n'
  ;;
 restore)
  [[ -f "$out" && -f "$out.sha256" && -f "$out.manifest" ]] || fail 'archive and certified sidecars required'
  expected=$(cat "$out.sha256"); actual=$(sha256sum "$out" | cut -d' ' -f1)
  [[ "$expected" =~ ^[0-9a-f]{64}$ && "$expected" == "$actual" ]] || fail 'ciphertext checksum mismatch'
  identity "$RESTORE" "$RESTORE_DB"
  [[ "$(query "$RESTORE" "SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind IN ('r','p','v','m','S','f')")" == 0 ]] || fail 'restore database is not empty'
  after=$(mktemp "${out}.restore.XXXXXX"); trap 'rm -f -- "$after"' EXIT
  gpg --batch --no-tty --decrypt "$out" | PGSERVICE="$RESTORE" pg_restore --exit-on-error --single-transaction --no-owner --no-privileges --dbname="service=$RESTORE"
  fingerprint "$RESTORE" > "$after"
  cmp -s "$out.manifest" "$after" || fail 'restored data differs from certified manifest'
  printf 'PASS: decrypted native archive restored; all 12 table fingerprints match.\n'
  ;;
 *) fail 'unknown mode';;
esac
