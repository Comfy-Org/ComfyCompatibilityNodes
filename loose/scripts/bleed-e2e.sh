#!/usr/bin/env bash
# WidgetLegacy bleed e2e: the branch specs against the fixed build (green) and the base build (red).
# Runs after Run A #6 finishes, holding my Playwright lock.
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

until [ -n "${SKIP_CHAIN_WAIT:-}" ] || grep -q "^chain done" "$work/runA-7b.log"; do sleep 30; done
sleep "${GAP_SECONDS:-150}"
while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" 2>/dev/null; trap 'rm -rf "$work/pw.lock"' EXIT

EFF_SUITE=${EFF_SUITE-/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA7b}
if [ -n "$EFF_SUITE" ]; then
  git -C "$EFF_SUITE" checkout -q --detach refs/dirk4/suite-2e2f
  echo "=== EFF-A-CLASSIC $(date +%T) suite=$(git -C "$EFF_SUITE" rev-parse --short=10 HEAD)"
  (cd "$EFF_SUITE" && NODES2_ACCEPTANCE_PACKS_PORT=18694 NODES2_ACCEPTANCE_PROJECTS=packs \
    NODES2_ACCEPTANCE_PROD_BUILD="$work/dist-integration-10" \
    NODES2_ACCEPTANCE_COMPAT_PACK=/Users/ben/popbot/workspaces/dirk4/ccn/integration/ComfyCompatibilityNodes \
    NODES2_ACCEPTANCE_GREP='on classic.*sampler preview' NODES2_ACCEPTANCE_REPORT_DIR="$work/b10-EFF-A-CLASSIC" \
    NODES2_ACCEPTANCE_BUILD=b10-EFF-A-CLASSIC bash scripts/nodes2-acceptance/run.sh >"$work/b10-EFF-A-CLASSIC.log" 2>&1)
  echo "=== EFF-A-CLASSIC exit $? $(grep -E 'finished' "$work/b10-EFF-A-CLASSIC.log" | tail -1)"
  (cd "$EFF_SUITE" && git checkout -q pnpm-lock.yaml 2>/dev/null)
fi

PROBE_SUITE=${PROBE_SUITE-/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA8}
if [ -n "$PROBE_SUITE" ]; then
  probes=/Users/ben/popbot/workspaces/dirk4/probes
  git -C "$PROBE_SUITE" checkout -q --detach refs/dirk4/suite-a709
  for f in probe.denoSync.spec.ts probe.lasty.spec.ts; do cp "$probes/$f" "$PROBE_SUITE/browser_tests/tests/nodes2Acceptance/$f"; done
  probe_run() {
    local label=$1 grep=$2
    shift 2
    echo "=== $label $(date +%T) suite=$(git -C "$PROBE_SUITE" rev-parse --short=10 HEAD) $*"
    (cd "$PROBE_SUITE" && env NODES2_ACCEPTANCE_PACKS_PORT=18694 NODES2_ACCEPTANCE_PROJECTS=packs "$@" \
      NODES2_ACCEPTANCE_PROD_BUILD="$work/dist-integration-11" NODES2_ACCEPTANCE_GREP="$grep" \
      NODES2_ACCEPTANCE_REPORT_DIR="$work/b11-$label" NODES2_ACCEPTANCE_BUILD="b11-$label" \
      bash scripts/nodes2-acceptance/run.sh >"$work/b11-$label.log" 2>&1)
    echo "=== $label exit $? $(grep -E 'finished' "$work/b11-$label.log" | tail -1)"
    (cd "$PROBE_SUITE" && git checkout -q pnpm-lock.yaml 2>/dev/null)
  }
  probe_run DENO-SYNC3-A 'deno sync probe' NODES2_ACCEPTANCE_COMPAT_PACK=/Users/ben/popbot/workspaces/dirk4/ccn/integration-next
  probe_run DENO-SYNC3-B 'deno sync probe' NODES2_ACCEPTANCE_UPSTREAM_PATCHES=/Users/ben/popbot/workspaces/dirk4/ccn/deno
  probe_run LASTY2 'last_y probe' NODES2_ACCEPTANCE_COMPAT_PACK=/Users/ben/popbot/workspaces/dirk4/ccn/integration/ComfyCompatibilityNodes
  probe_run CURVE-SURVEY 'comfy_mtb collects' NODES2_ACCEPTANCE_COMPAT_PACK=/Users/ben/popbot/workspaces/dirk4/ccn/integration/ComfyCompatibilityNodes NODES2_ACCEPTANCE_PROJECTS=layout NODES2_ACCEPTANCE_LAYOUT_SHARDS=1
  for f in probe.denoSync.spec.ts probe.lasty.spec.ts; do rm -f "$PROBE_SUITE/browser_tests/tests/nodes2Acceptance/$f"; done
fi

run() {
  local label=$1 dist=$2 backend="$work/bleed-backend-$1"
  echo "=== $label $(date +%T) dist=$(basename "$dist") branch=$(git -C "$branch" rev-parse --short=10 HEAD)"
  "$serve" "$port" "$backend" "$dist" >"$work/bleed-$label-serve.log" 2>&1 || { echo "=== $label serve failed"; return; }
  (cd "$branch" && PLAYWRIGHT_TEST_URL="http://127.0.0.1:$port" PLAYWRIGHT_SETUP_API_URL="http://127.0.0.1:$port" \
    TEST_COMFYUI_DIR="$backend" pnpm exec playwright test "${specs[@]}" --project=chromium --workers=1 --retries=0 \
    --reporter=list --output="$work/bleed-$label-results" >"$work/bleed-$label.log" 2>&1)
  echo "=== $label exit $? $(grep -E '^ +[0-9]+ (passed|failed|flaky|skipped)' "$work/bleed-$label.log" | tr -s ' ' | tr '\n' ' ')"
  kill "$(cat "$backend/server.pid")" 2>/dev/null
  rm -f "$backend/server.pid"
  (cd "$branch" && git checkout -q pnpm-lock.yaml 2>/dev/null)
}

run green "$work/dist-bleed"
run red "$work/dist-bleedbase"

prA=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-prA
if [ -d "$prA" ]; then
  backend="$work/prA-backend"
  echo "=== PRA-E2E $(date +%T) dist=dist-prA branch=$(git -C "$prA" rev-parse --short=10 HEAD)"
  if "$serve" "$port" "$backend" "$work/dist-prA" >"$work/prA-serve.log" 2>&1; then
    (cd "$prA" && PLAYWRIGHT_TEST_URL="http://127.0.0.1:$port" PLAYWRIGHT_SETUP_API_URL="http://127.0.0.1:$port" \
      TEST_COMFYUI_DIR="$backend" pnpm exec playwright test browser_tests/tests/nodeReplacement.spec.ts --project=chromium \
      --workers=1 --retries=0 --reporter=list --output="$work/prA-results" >"$work/prA-e2e.log" 2>&1)
    echo "=== PRA-E2E exit $? $(grep -E '^ +[0-9]+ (passed|failed|flaky|skipped)' "$work/prA-e2e.log" | tr -s ' ' | tr '\n' ' ')"
    kill "$(cat "$backend/server.pid")" 2>/dev/null
    rm -f "$backend/server.pid"
  else
    echo "=== PRA-E2E serve failed"
  fi
  (cd "$prA" && git checkout -q pnpm-lock.yaml 2>/dev/null)
fi
echo "=== all done $(date +%T)"
