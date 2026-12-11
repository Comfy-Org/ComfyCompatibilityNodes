#!/usr/bin/env bash
# WidgetLegacy bleed e2e, second pass: the revised behaviour spec against the fixed build (green)
# and the base build (red), with an HTML report so the parity screenshots are kept.
# Runs after prA-restart.sh, holding my Playwright lock.
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
branch=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-curvebleed
serve=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA6/scripts/nodes2-acceptance/serve.sh
port=18696
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
export COMFYUI_OVERLAY=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA7b/temp/nodes2-acceptance/comfyui-overlay
specs=(
  browser_tests/tests/vueNodes/widgets/legacyWidgetBleed.spec.ts
  browser_tests/tests/vueNodes/widgets/legacy.spec.ts
  browser_tests/tests/legacyDoNotReplicate/foreignWidgetRendererInvocation.spec.ts
)

until grep -q "^=== deno undo done" "$work/deno-undo.log"; do sleep 30; done
while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" 2>/dev/null; trap 'rm -rf "$work/pw.lock"' EXIT

run() {
  local label=$1 dist=$2 backend="$work/bleed-backend-$1"
  echo "=== $label $(date +%T) dist=$(basename "$dist") branch=$(git -C "$branch" rev-parse --short=10 HEAD) dirty=$(git -C "$branch" status --porcelain | wc -l | tr -d ' ')"
  "$serve" "$port" "$backend" "$dist" >"$work/bleed2-$label-serve.log" 2>&1 || { echo "=== $label serve failed"; return; }
  (cd "$branch" && PLAYWRIGHT_TEST_URL="http://127.0.0.1:$port" PLAYWRIGHT_SETUP_API_URL="http://127.0.0.1:$port" \
    TEST_COMFYUI_DIR="$backend" PLAYWRIGHT_HTML_OPEN=never \
    PLAYWRIGHT_HTML_OUTPUT_DIR="$work/bleed2-$label-html" PLAYWRIGHT_HTML_REPORT="$work/bleed2-$label-html" \
    pnpm exec playwright test "${specs[@]}" --project=chromium --workers=1 --retries=0 \
    --reporter=list,html --output="$work/bleed2-$label-results" >"$work/bleed2-$label.log" 2>&1)
  echo "=== $label exit $? $(grep -E '^ +[0-9]+ (passed|failed|flaky|skipped)' "$work/bleed2-$label.log" | tr -s ' ' | tr '\n' ' ')"
  kill "$(cat "$backend/server.pid")" 2>/dev/null
  rm -f "$backend/server.pid"
  (cd "$branch" && git checkout -q pnpm-lock.yaml 2>/dev/null)
}

run green "$work/dist-bleed"
run red "$work/dist-bleedbase"
echo "=== bleed2 done $(date +%T)"
