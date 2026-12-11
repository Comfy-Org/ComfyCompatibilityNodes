#!/usr/bin/env bash
# PR A base check: build a2552d6dad, then run the two "Installed nodes" selection tests once each,
# after bleed-e2e2.sh, under my Playwright lock.
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
wt=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-prAbase
serve=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA6/scripts/nodes2-acceptance/serve.sh
port=18696
backend="$work/prAbase-backend"
dist="$work/dist-prAbase"
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
export COMFYUI_OVERLAY=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA7b/temp/nodes2-acceptance/comfyui-overlay

echo "=== PRABASE build $(date +%T) $(git -C "$wt" rev-parse --short=10 HEAD)"
(cd "$wt" && pnpm install --frozen-lockfile >"$work/prAbase-install.log" 2>&1) || { echo "=== PRABASE install failed"; exit 1; }
(cd "$wt" && NODE_ENV=production nice pnpm exec vite build --outDir "$dist" --emptyOutDir >"$work/prAbase-build.log" 2>&1) || { echo "=== PRABASE build failed"; exit 1; }
echo "=== PRABASE built $(date +%T)"

until grep -q "^=== bleed2 done" "$work/bleed-e2e2.log"; do sleep 30; done
while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" 2>/dev/null; trap 'rm -rf "$work/pw.lock"' EXIT
echo "=== PRABASE run $(date +%T)"
if "$serve" "$port" "$backend" "$dist" >"$work/prAbase-serve.log" 2>&1; then
  (cd "$wt" && PLAYWRIGHT_TEST_URL="http://127.0.0.1:$port" PLAYWRIGHT_SETUP_API_URL="http://127.0.0.1:$port" \
    TEST_COMFYUI_DIR="$backend" pnpm exec playwright test browser_tests/tests/nodeReplacement.spec.ts \
    --grep "Replaces one installed node outside the selection|Replaces only eligible selected nodes" \
    --project=chromium --workers=1 --retries=0 --reporter=list --output="$work/prAbase-results" >"$work/prAbase.log" 2>&1)
  echo "=== PRABASE exit $? $(grep -E '^ +[0-9]+ (passed|failed|flaky|skipped)' "$work/prAbase.log" | tr -s ' ' | tr '\n' ' ')"
  kill "$(cat "$backend/server.pid")" 2>/dev/null
  rm -f "$backend/server.pid"
else
  echo "=== PRABASE serve failed"
fi
(cd "$wt" && git checkout -q pnpm-lock.yaml 2>/dev/null)
echo "=== prAbase done $(date +%T)"
