#!/usr/bin/env bash
# PR A's nodeReplacement specs (rerun: b12runs.sh served without the overlay) and its full chromium e2e on its latest
# dist, after suite53.sh, under my Playwright lock.
set -uo pipefail
load1() { sysctl -n vm.loadavg | awk '{print $2}'; }
work=/Users/ben/popbot/workspaces/dirk4/work
prA=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-prA
distA="$work/dist-prA-8c05"
serve=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA6/scripts/nodes2-acceptance/serve.sh
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
export COMFYUI_OVERLAY=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA7b/temp/nodes2-acceptance/comfyui-overlay
port=18696
backend="$work/prA-backend2"

until grep -q "^=== fill1e2 done" "$work/fill1e2.out" 2>/dev/null; do sleep 30; done
[ -f "$distA/index.html" ] || { echo "=== no dist at $distA"; exit 1; }
while :; do
  until [ "$(sysctl -n vm.loadavg | awk '{print int($2)}')" -lt 60 ]; do sleep 60; done
  while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
  [ "$(sysctl -n vm.loadavg | awk '{print int($2)}')" -lt 60 ] && break
done
mkdir "$work/pw.lock" || { echo "=== lock taken"; exit 1; }
trap 'rm -rf "$work/pw.lock"; (cd "$prA" && git checkout -q pnpm-lock.yaml 2>/dev/null)' EXIT
echo "=== PRA-E2E $(date +%T) $(git -C "$prA" rev-parse --short=10 HEAD)"
if "$serve" "$port" "$backend" "$distA" >"$work/prA-full-serve.log" 2>&1; then
  e2e() {
    local label=$1
    shift
    echo "=== $label start $(date +%T) load $(load1)"
    (cd "$prA" && PLAYWRIGHT_TEST_URL="http://127.0.0.1:$port" PLAYWRIGHT_SETUP_API_URL="http://127.0.0.1:$port" \
      TEST_COMFYUI_DIR="$backend" pnpm exec playwright test "$@" --project=chromium --retries=0 --reporter=list \
      --output="$work/$label-results" >"$work/$label.log" 2>&1)
    echo "=== $label exit $? $(grep -E '^ +[0-9]+ (passed|failed|flaky|skipped|did not run)' "$work/$label.log" | tr -s ' ' | tr '\n' ' ') load $(load1)"
  }
  e2e PRA-E2E-REPL browser_tests/tests/nodeReplacement.spec.ts browser_tests/tests/nodeReplacementAfterRestart.spec.ts --workers=1
  e2e PRA-E2E-FULL --workers=4
  kill "$(cat "$backend/server.pid")" 2>/dev/null
  rm -f "$backend/server.pid"
else
  echo "=== PRA-E2E-FULL serve failed"
fi
echo "=== prA full done $(date +%T)"
