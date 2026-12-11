#!/usr/bin/env bash
# PR A 877b72e721: nodeReplacementAfterRestart.spec.ts, after deno-undo.sh, under my Playwright lock.
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
prA=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-prA
serve=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA6/scripts/nodes2-acceptance/serve.sh
port=18696
backend="$work/prA-backend2"
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
export COMFYUI_OVERLAY=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA7b/temp/nodes2-acceptance/comfyui-overlay

until grep -q "^=== deno undo done" "$work/deno-undo.log"; do sleep 30; done
while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" 2>/dev/null; trap 'rm -rf "$work/pw.lock"' EXIT
echo "=== PRA-RESTART $(date +%T) branch=$(git -C "$prA" rev-parse --short=10 HEAD)"
if "$serve" "$port" "$backend" "$work/dist-prA" >"$work/prA-serve2.log" 2>&1; then
  (cd "$prA" && PLAYWRIGHT_TEST_URL="http://127.0.0.1:$port" PLAYWRIGHT_SETUP_API_URL="http://127.0.0.1:$port" \
    TEST_COMFYUI_DIR="$backend" pnpm exec playwright test browser_tests/tests/nodeReplacementAfterRestart.spec.ts \
    --project=chromium --workers=1 --retries=0 --reporter=list --output="$work/prA-restart-results" >"$work/prA-restart.log" 2>&1)
  echo "=== PRA-RESTART exit $? $(grep -E '^ +[0-9]+ (passed|failed|flaky|skipped)' "$work/prA-restart.log" | tr -s ' ' | tr '\n' ' ')"
  kill "$(cat "$backend/server.pid")" 2>/dev/null
  rm -f "$backend/server.pid"
else
  echo "=== PRA-RESTART serve failed"
fi
(cd "$prA" && git checkout -q pnpm-lock.yaml 2>/dev/null)
