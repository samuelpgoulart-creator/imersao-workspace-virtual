#!/usr/bin/env bash
set -euo pipefail
# Starts an isolated local PostgreSQL cluster; never connects to Lovable Cloud.
root="$(mktemp -d /tmp/smartplace-compact-office-XXXXXX)"
runner=()
if [[ "$(id -u)" == 0 ]]; then
  chown lovable "$root"
  runner=(python3 -c 'import os,sys; os.setgid(1000); os.setuid(1000); os.execvp(sys.argv[1],sys.argv[1:])')
fi
cleanup() {
  "${runner[@]}" pg_ctl -D "$root/data" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$root"
}
trap cleanup EXIT
"${runner[@]}" initdb -D "$root/data" -A trust -U lovable --no-locale >"$root/init.log"
"${runner[@]}" pg_ctl -D "$root/data" -l "$root/server.log" -o "-k $root -p 55439 -c listen_addresses=''" -w start
SMARTPLACE_COMPACT_TEST_SOCKET="$root" bunx vitest run --config tests/compact-office.config.ts --maxWorkers=1