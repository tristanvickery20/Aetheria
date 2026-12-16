#!/usr/bin/env bash
set -euo pipefail
test "$QA_DISPOSABLE" = 1
test "$DATABASE_URL" = 'postgresql://drak_ci:drak_ci_ephemeral@127.0.0.1:5432/drak_ci?schema=public'
baseline=869aaab493079070e6d45e344f3ca9fecca6d300
candidate=ea4094192ca22b7165f9714aaa566630dc835c18
root="$PWD"
out="$RUNNER_TEMP/qa02d01"
mkdir -p "$out"
cp tools/qa/qa02d01-common.mjs "$out/common.mjs"
export QA_BROWSER_PACKAGE="$RUNNER_TEMP/qa-browser/package.json"
export JWT_SECRET="$(openssl rand -hex 48)"
export DRAK_PREVIEW_INVITE="$(openssl rand -hex 32)"
echo "::add-mask::$JWT_SECRET"
echo "::add-mask::$DRAK_PREVIEW_INVITE"
# Both exact revisions share the server, shared package, workspace lockfile and dependency manifests.
git diff --exit-code "$baseline" "$candidate" -- packages/server packages/shared pnpm-lock.yaml package.json packages/client/package.json
git rev-parse "$baseline" "$candidate"
sha256sum "$out/common.mjs"
uname -a
cat /etc/os-release
echo "runner=$ImageOS image=$ImageVersion order=$QA_ARM_ORDER suite=$QA_SUITE"
node --version
pnpm --version
node -e 'const p=require(process.env.QA_BROWSER_PACKAGE.replace(/package.json$/,"node_modules/playwright"));console.log("Playwright",require(process.env.QA_BROWSER_PACKAGE.replace(/package.json$/,"node_modules/playwright/package.json")).version,"WebKit executable",p.webkit.executablePath())'
find "$HOME/.cache/ms-playwright" -name MiniBrowser -type f -exec sha256sum {} \; || true
# Same real backend throughout. Fresh independent browser and actor per arm;
# no test data or server state changes outside disposable CI.
NODE_ENV=production node packages/server/dist/index.js > "$out/server.log" 2>&1 &
spid=$!
vpid=""
cleanup(){ if [ -n "$vpid" ]; then kill "$vpid" 2>/dev/null || true; wait "$vpid" 2>/dev/null || true; fi; kill "$spid" 2>/dev/null || true; }
trap cleanup EXIT
for i in $(seq 1 90); do if curl -fsS --max-time 2 http://127.0.0.1:2567/health >/dev/null; then break; fi; sleep 1; done
curl -fsS http://127.0.0.1:2567/health
for arm in $QA_ARM_ORDER; do
 export QA_ARM="$arm"
 dest="$out/$arm"
 mkdir -p "$dest"
 sha="$candidate"
 if [ "$arm" = baseline ]; then sha="$baseline"; fi
 git checkout --detach --force "$sha"
 test "$(git rev-parse HEAD)" = "$sha"
 git diff --exit-code HEAD -- packages/client/src
 # Diagnostic ablations only: preserve all action handlers and server behavior.
 # Same source and CSS except exact render-path switches. Never commit modified app.
 if [ "$arm" != baseline ] && [ "$arm" != full ]; then
  python3 - "$arm" <<'PY'
from pathlib import Path
import sys
arm=sys.argv[1]
p=Path("packages/client/src/ui/DrakContextBar.tsx")
s=p.read_text()
def change(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
if arm in ("portal-off","both-off"):
 change('const mount=exploring?document.getElementById("game-canvas"):null;', 'const mount=exploring&&false?document.getElementById("game-canvas"):null;')
if arm in ("slots-off","both-off"):
 change('    if(exploring){','    if(exploring&&false){')
p.write_text(s)
PY
 fi
 git diff -- packages/client/src > "$dest/diagnostic-only.patch"
 echo "QA02D ARM START $arm $sha $(date -u +%FT%TZ)"
 free -m
 cat /sys/fs/cgroup/memory.events || true
 sudo dmesg > "$dest/kernel-before.log" || true
 # Fresh Vite optimizer for every arm and exact same port. Launch vite directly
 # so killing PID stops listener; no orphan pnpm wrapper.
 (cd packages/client && exec node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173 --strictPort --force) > "$dest/vite.log" 2>&1 &
 vpid=$!
 for i in $(seq 1 90); do
  if curl -fsS --max-time 2 http://127.0.0.1:5173 >/dev/null; then break; fi
  if ! kill -0 "$vpid" 2>/dev/null; then break; fi
  sleep 1
 done
 set +e
 (cd "$dest" && curl -fsS http://127.0.0.1:5173 >/dev/null && timeout 180s node "$out/common.mjs") 2>&1 | tee "$dest/results.jsonl"
 status=${PIPESTATUS[0]}
 set -e
 sudo dmesg > "$dest/kernel-after.log" || true
 diff -u "$dest/kernel-before.log" "$dest/kernel-after.log" > "$dest/kernel-delta.log" || true
 grep -Ei 'trap invalid opcode|WPEWebProcess|oom|segfault' "$dest/kernel-delta.log" | tail -20 || true
 echo "QA02D ARM END $arm $sha status=$status $(date -u +%FT%TZ)" | tee -a "$out/summary.txt"
 cat /sys/fs/cgroup/memory.events || true
 kill "$vpid" 2>/dev/null || true
 wait "$vpid" 2>/dev/null || true
 vpid=""
 # Allow the room leave to settle; same interval for every arm.
 sleep 2
done
cat "$out/summary.txt"
# Diagnostic workflow completion is not an all-green regression claim.
# All arm outcomes are explicitly retained; any nonzero arm fails the job.
if grep -Eq 'status=[1-9][0-9]* ' "$out/summary.txt"; then exit 1; fi
