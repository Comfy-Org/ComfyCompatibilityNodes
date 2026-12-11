#!/usr/bin/env bash
# The rest of the build 10 chain after PRESET-B, with Run A #8 (build 11 + DIRK2's no-punt suite) slotted in
# at the first boundary after work/runA8.go appears. runA8.go sets SUITE8 (worktree) and DIST8 (dist).
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
scripts=/Users/ben/popbot/workspaces/dirk4/scripts
suite=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA7b
pack=/Users/ben/popbot/workspaces/dirk4/ccn/integration/ComfyCompatibilityNodes
staged="ComfyUI-Custom-Scripts=/Users/ben/popbot/workspaces/dirk5/staging/nc09/autocompleter.diff"
b10=$work/dist-integration-10
b11=$work/dist-integration-11
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
export NODES2_ACCEPTANCE_PACKS_PORT=18694

until grep -q "finished (exit" "$work/b10-PRESET-B.log"; do sleep 10; done
while pgrep -qf "playwright test" || [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ]; do sleep 10; done
sleep 10
echo "=== PRESET-B exit $(grep -E 'finished' "$work/b10-PRESET-B.log" | tail -1)"
(cd "$suite" && git checkout -q pnpm-lock.yaml 2>/dev/null)
mkdir -p "$work/pw.lock"; trap 'rm -rf "$work/pw.lock"' EXIT

run_on() {
  local dist=$1 label=$2 grep=$3
  shift 3
  echo "=== $label $(date +%T) suite=$(git -C "$suite" rev-parse --short=10 HEAD) dist=$(basename "$dist") $*"
  (cd "$suite" && env NODES2_ACCEPTANCE_PROJECTS=packs "$@" NODES2_ACCEPTANCE_PROD_BUILD="$dist" \
    NODES2_ACCEPTANCE_GREP="$grep" NODES2_ACCEPTANCE_REPORT_DIR="$work/b10-$label" \
    NODES2_ACCEPTANCE_BUILD="b10-$label" bash scripts/nodes2-acceptance/run.sh >"$work/b10-$label.log" 2>&1)
  echo "=== $label exit $? $(grep -E 'finished' "$work/b10-$label.log" | tail -1)"
  (cd "$suite" && git checkout -q pnpm-lock.yaml 2>/dev/null)
}

maybe8() {
  [ -f "$work/runA8.go" ] && [ ! -f "$work/runA8.done" ] || return 0
  # shellcheck disable=SC1091
  . "$work/runA8.go"
  echo "=== RUN-A-8 $(date +%T) suite=$(git -C "$SUITE8" rev-parse --short=10 HEAD) dist=$(basename "$DIST8")"
  (cd "$SUITE8" && NODES2_ACCEPTANCE_PROJECTS="packs layout" NODES2_ACCEPTANCE_LAYOUT_SHARDS=3 \
    NODES2_ACCEPTANCE_PROD_BUILD="$DIST8" NODES2_ACCEPTANCE_COMPAT_PACK="$pack" \
    NODES2_ACCEPTANCE_REPORT_DIR=nodes2-acceptance-report/runA-8 bash scripts/nodes2-acceptance/run.sh >"$work/runA-8.log" 2>&1)
  echo "=== RUN-A-8 exit $? $(date +%T)"
  (cd "$SUITE8" && git checkout -q pnpm-lock.yaml 2>/dev/null)
  touch "$work/runA8.done"
}

maybe8
run_on "$b10" EFF-B 'KSampler \(Efficient\)' NODES2_ACCEPTANCE_UPSTREAM_PATCHES="$pack"
maybe8
run_on "$b10" DENO-SYNC 'deno sync probe' NODES2_ACCEPTANCE_COMPAT_PACK="$pack"
maybe8
run_on "$b10" LASTY 'last_y probe' NODES2_ACCEPTANCE_COMPAT_PACK="$pack"
for f in probe.denoSync.spec.ts probe.lasty.spec.ts; do rm -f "$suite/browser_tests/tests/nodes2Acceptance/$f"; done
maybe8
run_on "$b10" SURVEY-RECHECK 'ComfyUI-iTools|ComfyUI-Image-Saver|ComfyUI-Inspire-Pack|radiance' NODES2_ACCEPTANCE_COMPAT_PACK="$pack" NODES2_ACCEPTANCE_PROJECTS=layout NODES2_ACCEPTANCE_LAYOUT_SHARDS=1
maybe8
run_on "$b11" PRESET-A-B11 'Preset Text' NODES2_ACCEPTANCE_COMPAT_PACK="$pack"
run_on "$b11" PRESET-B-B11 'Preset Text' NODES2_ACCEPTANCE_UPSTREAM_PATCHES="$pack" NODES2_ACCEPTANCE_STAGED_PATCHES="$staged"
maybe8
rm -rf "$work/pw.lock"
SKIP_CHAIN_WAIT=1 EFF_SUITE= GAP_SECONDS=0 bash "$scripts/bleed-e2e.sh" > "$work/bleed-e2e.log" 2>&1
echo "=== bleed done $(date +%T)"
until [ -f "$work/runA8.done" ]; do
  if [ -f "$work/runA8.go" ]; then
    while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
    mkdir -p "$work/pw.lock"
    maybe8
    rm -rf "$work/pw.lock"
  else
    sleep 30
  fi
done
echo "chain done $(date +%T)"
