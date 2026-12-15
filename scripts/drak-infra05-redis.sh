#!/usr/bin/env bash
# Only the dedicated Render staging service may build this disposable Redis.
set -euo pipefail
[[ "${DRAK_INFRA03_STAGE:-}" == 1 ]] || exit 0
[[ "${RENDER:-}" == true && "${RENDER_SERVICE_ID:-}" == srv-dcgj8eugekts73f6faag ]] || exit 1
cd "$(dirname "$0")/.."
umask 077
mkdir -p .infra05
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
# Redis 7.2.13 release, upstream SHA-256 verified. No npm dependencies or root access.
curl --fail --silent --show-error --location --max-time 90 https://download.redis.io/releases/redis-7.2.13.tar.gz -o "$tmp/redis.tar.gz"
printf '%s  %s\n' b3eeef15ea90a41c568f1f97a78d3370400baad55566869bbbf1af9f9106d85c "$tmp/redis.tar.gz" | sha256sum -c -
tar -xzf "$tmp/redis.tar.gz" -C "$tmp"
make -C "$tmp/redis-7.2.13" -j2 MALLOC=libc OPT=-O2 REDIS_CFLAGS= REDIS_LDFLAGS= redis-server
install -m 700 "$tmp/redis-7.2.13/src/redis-server" .infra05/redis-server
.infra05/redis-server --version
