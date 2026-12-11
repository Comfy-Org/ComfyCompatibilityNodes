#!/usr/bin/env bash
# Build 12 follow-ups, after build12.sh and post9.sh, under my Playwright lock:
#   PR A dist; B12-PACKS-A: the packs project on build 12 with pack integration-i (rgthree back in);
#   B12-PROBES-A/B: row menu, rmbg swap and deno undo probes (Run A, Run B); deno undo repeated 3x on Run A;
#   PRA-E2E: PR A's nodeReplacement specs (the full chromium e2e is prA-full.sh, after suite53.sh).
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
probes=/Users/ben/popbot/workspaces/dirk4/probes
suite9=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA9
suite8=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA8
prA=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-prA
pack=/Users/ben/popbot/workspaces/dirk4/ccn/integration-i
dist12="$work/dist-integration-12"
distA="$work/dist-prA-8c05"
serve=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA6/scripts/nodes2-acceptance/serve.sh
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
files=(probe.rowMenu.spec.ts probe.rmbgSwap.spec.ts probe.denoSync.spec.ts)

until grep -q "^build12 done" "$work/build12.out" 2>/dev/null; do sleep 30; done
echo "=== PR A dist $(date +%T) $(git -C "$prA" rev-parse --short=10 HEAD)"
(cd "$prA" && NODE_ENV=production nice pnpm exec vite build --outDir "$distA" --emptyOutDir >"$work/prA-8c05-build.log" 2>&1)
echo "=== PR A dist rc=$? $(date +%T)"
(cd "$prA" && git checkout -q pnpm-lock.yaml 2>/dev/null)
for dist in "$dist12" "$distA"; do
  [ -f "$dist/index.html" ] || { echo "=== no dist at $dist"; exit 1; }
done

until grep -q "^=== post9 done" "$work/post9.out" 2>/dev/null; do sleep 30; done
while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
python3 -I /Users/ben/popbot/workspaces/dirk4/scripts/pack_manifest.py check "$pack" /Users/ben/popbot/workspaces/dirk4/pack-manifest.txt \
  || { echo "=== pack manifest check failed"; exit 1; }
mkdir "$work/pw.lock" || { echo "=== lock taken"; exit 1; }
trap 'for f in "${files[@]}"; do rm -f "$suite8/browser_tests/tests/nodes2Acceptance/$f"; done; rm -rf "$work/pw.lock"' EXIT
echo "=== pack $(git -C "$pack" rev-parse --short HEAD) build12 $(git -C /Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-integration12 rev-parse --short=10 HEAD)"

suite_run() {
  local label=$1 suite=$2 grep=$3
  shift 3
  echo "=== $label $(date +%T) suite $(git -C "$suite" rev-parse --short=10 HEAD) $*"
  (cd "$suite" && env NODES2_ACCEPTANCE_PACKS_PORT=18694 NODES2_ACCEPTANCE_PROJECTS=packs "$@" \
    NODES2_ACCEPTANCE_PROD_BUILD="$dist12" ${grep:+NODES2_ACCEPTANCE_GREP="$grep"} \
    NODES2_ACCEPTANCE_REPORT_DIR="$work/r-$label" NODES2_ACCEPTANCE_BUILD="$label" \
    bash scripts/nodes2-acceptance/run.sh >"$work/r-$label.log" 2>&1)
  echo "=== $label exit $? $(grep -E 'finished' "$work/r-$label.log" | tail -1)"
  (cd "$suite" && git checkout -q pnpm-lock.yaml 2>/dev/null)
}

suite_run B12-PACKS-A "$suite9" '' NODES2_ACCEPTANCE_COMPAT_PACK="$pack"

git -C "$suite8" checkout -q --detach refs/dirk4/suite-a709
for f in "${files[@]}"; do cp "$probes/$f" "$suite8/browser_tests/tests/nodes2Acceptance/$f"; done
probe_grep='row menu probe|rmbg swap probe|deno sync probe.*undo'
suite_run B12-PROBES-A "$suite8" "$probe_grep" NODES2_ACCEPTANCE_COMPAT_PACK="$pack"
suite_run B12-PROBES-B "$suite8" "$probe_grep" NODES2_ACCEPTANCE_UPSTREAM_PATCHES="$pack"
for i in 2 3 4; do
  suite_run "B12-UNDO-A$i" "$suite8" 'deno sync probe.*undo' NODES2_ACCEPTANCE_COMPAT_PACK="$pack"
done

port=18696
backend="$work/prA-backend2"
echo "=== PRA-E2E $(date +%T) $(git -C "$prA" rev-parse --short=10 HEAD)"
if "$serve" "$port" "$backend" "$distA" >"$work/prA-8c05-serve.log" 2>&1; then
  e2e() {
    local label=$1
    shift
    (cd "$prA" && PLAYWRIGHT_TEST_URL="http://127.0.0.1:$port" PLAYWRIGHT_SETUP_API_URL="http://127.0.0.1:$port" \
      TEST_COMFYUI_DIR="$backend" pnpm exec playwright test "$@" --project=chromium --retries=0 --reporter=list \
      --output="$work/$label-results" >"$work/$label.log" 2>&1)
    echo "=== $label exit $? $(grep -E '^ +[0-9]+ (passed|failed|flaky|skipped|did not run)' "$work/$label.log" | tr -s ' ' | tr '\n' ' ')"
  }
  e2e PRA-E2E-REPL browser_tests/tests/nodeReplacement.spec.ts browser_tests/tests/nodeReplacementAfterRestart.spec.ts --workers=1
  kill "$(cat "$backend/server.pid")" 2>/dev/null
  rm -f "$backend/server.pid"
else
  echo "=== PRA-E2E serve failed"
fi
(cd "$prA" && git checkout -q pnpm-lock.yaml 2>/dev/null)
echo "=== b12 runs done $(date +%T)"
