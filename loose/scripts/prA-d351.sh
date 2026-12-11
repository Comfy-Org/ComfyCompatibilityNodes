#!/usr/bin/env bash
# PR A d351c665f4: rebuild dist-prA, then under my Playwright lock run the after-restart spec,
# the 'Compatible replacements' describe and the deprecated-node test (:335, needs example.png).
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
prA=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-prA
serve=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA6/scripts/nodes2-acceptance/serve.sh
port=18696
sha=d351c665f4
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
export COMFYUI_OVERLAY=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA7b/temp/nodes2-acceptance/comfyui-overlay

git -C "$prA" checkout -q pnpm-lock.yaml 2>/dev/null
git -C "$prA" checkout -q --detach refs/dirk4/prA-d351 || { echo "=== PRA-D351 checkout failed"; exit 1; }
echo "=== PRA-D351 build $(date +%T) $(git -C "$prA" rev-parse --short=10 HEAD)"
(cd "$prA" && pnpm install --frozen-lockfile >"$work/prA-d351-install.log" 2>&1) || { echo "=== PRA-D351 install failed"; exit 1; }
rm -rf "$work/dist-prA-877b" && mv "$work/dist-prA" "$work/dist-prA-877b"
(cd "$prA" && NODE_ENV=production nice pnpm exec vite build --outDir "$work/dist-prA" --emptyOutDir >"$work/prA-d351-build.log" 2>&1) || { echo "=== PRA-D351 build failed"; exit 1; }
echo "=== PRA-D351 built $(date +%T)"

while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" 2>/dev/null; trap 'rm -rf "$work/pw.lock"' EXIT

run() {
  local label=$1 backend=$2
  shift 2
  echo "=== $label $(date +%T)"
  mkdir -p "$backend/input" && cp /Users/ben/comfy/ComfyUI/input/example.png "$backend/input/"
  if "$serve" "$port" "$backend" "$work/dist-prA" >"$work/prA-$label-serve.log" 2>&1; then
    (cd "$prA" && PLAYWRIGHT_TEST_URL="http://127.0.0.1:$port" PLAYWRIGHT_SETUP_API_URL="http://127.0.0.1:$port" \
      TEST_COMFYUI_DIR="$backend" pnpm exec playwright test "$@" \
      --project=chromium --workers=1 --retries=0 --reporter=list --output="$work/prA-$label-results" >"$work/prA-$label.log" 2>&1)
    echo "=== $label exit $? $(grep -E '^ +[0-9]+ (passed|failed|flaky|skipped)' "$work/prA-$label.log" | tr -s ' ' | tr '\n' ' ')"
    kill "$(cat "$backend/server.pid")" 2>/dev/null
    rm -f "$backend/server.pid"
  else
    echo "=== $label serve failed"
  fi
}

run d351-compat "$work/prA-backend" browser_tests/tests/nodeReplacement.spec.ts \
  --grep "Compatible replacements|Offers installed deprecated nodes for replacement"
run d351-restart "$work/prA-backend2" browser_tests/tests/nodeReplacementAfterRestart.spec.ts
(cd "$prA" && git checkout -q pnpm-lock.yaml 2>/dev/null)
echo "=== prA d351 done $(date +%T)"
