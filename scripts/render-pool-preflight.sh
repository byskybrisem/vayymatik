#!/usr/bin/env bash
# Read-only diagnostic; run once on EACH actual Linux render host.
# Does not provision VMs, register runners, install packages, or change settings.
set -uo pipefail
cd "$(dirname "$0")/.."
fail=0
check() { if command -v "$1" >/dev/null 2>&1; then printf 'OK tool %s\n' "$1"; else printf 'FAIL missing %s\n' "$1"; fail=1; fi; }
printf 'Architecture: %s\n' "$(uname -m)"
printf 'Logical CPUs: %s\n' "$(getconf _NPROCESSORS_ONLN)"
free -m || true
df -h .
for tool in python node npm ffmpeg ffprobe git; do check "$tool"; done
if command -v python >/dev/null; then python -c 'import sys; print(sys.version); assert sys.version_info >= (3,12)' || fail=1; fi
if command -v node >/dev/null; then node -e 'console.log(process.version); if (+process.versions.node.split(".")[0]<22) process.exit(1)' || fail=1; fi
if command -v python >/dev/null; then python -m pip check || fail=1; fi
if [[ -x engine/node_modules/.bin/remotion ]]; then
  (cd engine && node --input-type=module -e 'await import("@remotion/renderer"); console.log("OK renderer import")') || fail=1
else
  echo 'FAIL locked engine dependencies not installed'; fail=1
fi
printf 'Browser candidates (actual WebGL render still required):\n'
for browser in chromium chromium-browser google-chrome; do command -v "$browser" || true; done
if ((fail)); then echo 'PREFLIGHT FAIL'; exit 1; fi
echo 'PREFLIGHT PASS (dependencies only; not proof of render capacity)'
