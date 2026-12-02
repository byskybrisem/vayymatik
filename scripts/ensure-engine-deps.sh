#!/usr/bin/env bash
# Install engine/ dependencies only when package-lock.json changed since the last successful install.
# Persistent trusted render hosts then skip a ~minute of `npm ci` per job; first use or any lock change
# still performs the exact locked install. Safe to call from every job.
set -euo pipefail
cd "$(dirname "$0")/../engine"
want="$(sha256sum package-lock.json | cut -d' ' -f1)"
stamp=node_modules/.vayy-lock-sha256
if [[ -x node_modules/.bin/remotion && -f "$stamp" && "$(cat "$stamp")" == "$want" ]]; then
  echo "[deps] engine dependencies current (${want:0:12})"
  exit 0
fi
npm ci --no-audit --no-fund
echo "$want" > "$stamp"
echo "[deps] engine dependencies installed (${want:0:12})"
