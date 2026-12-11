#!/usr/bin/env bash
# After Run A #6: Preset Text P1-P4 and the Efficiency row on suite 91c5308592, the deno sync and
# last_y probes, then the deno-alone layout timing on 084c04b7a9. One at a time, holding my lock.
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
ccn=/Users/ben/popbot/workspaces/dirk4/ccn
probes=/Users/ben/popbot/workspaces/dirk4/probes
rerun=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-rerun
runA6=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA6
staged="ComfyUI-Custom-Scripts=/Users/ben/popbot/workspaces/dirk5/staging/nc09/autocompleter.diff"
hookerror=/Users/ben/popbot/workspaces/dirk5/work/dist-hookerror
b9=$work/dist-integration-9
pack=$ccn/integration/ComfyCompatibilityNodes
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
export NODES2_ACCEPTANCE_PACKS_PORT=18694

until grep -q "^exit " "$work/runA-6.log"; do sleep 30; done
while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" 2>/dev/null; trap 'rm -rf "$work/pw.lock"' EXIT

for f in probe.denoSync.spec.ts probe.lasty.spec.ts; do
  [ -f "$probes/$f" ] && cp "$probes/$f" "$rerun/browser_tests/tests/nodes2Acceptance/$f"
done

run() {
  local suite=$1 project=$2 label=$3 dist=$4 grep=$5
  shift 5
  echo "=== $label $(date +%T) suite=$(git -C "$suite" rev-parse --short=10 HEAD) dist=$(basename "$dist") $*"
  (cd "$suite" && env "$@" NODES2_ACCEPTANCE_PROJECTS="$project" NODES2_ACCEPTANCE_PROD_BUILD="$dist" \
    NODES2_ACCEPTANCE_GREP="$grep" NODES2_ACCEPTANCE_REPORT_DIR="$work/slot-$label" \
    NODES2_ACCEPTANCE_BUILD="slot-$label" bash scripts/nodes2-acceptance/run.sh >"$work/slot-$label.log" 2>&1)
  echo "=== $label exit $? $(grep -E 'finished' "$work/slot-$label.log" | tail -1)"
  (cd "$suite" && git checkout -q pnpm-lock.yaml 2>/dev/null)
}

run "$rerun" packs P1-green-91c "$hookerror" 'Preset Text' NODES2_ACCEPTANCE_COMPAT_PACK="$ccn/dirk5all-3a72d82"
run "$rerun" packs P2-red-91c "$b9" 'Preset Text' NODES2_ACCEPTANCE_COMPAT_PACK="$ccn/dirk5all-3a72d82"
run "$rerun" packs P3-green-91c "$hookerror" 'Preset Text' NODES2_ACCEPTANCE_UPSTREAM_PATCHES="$ccn/dirk5all-e0c669f" NODES2_ACCEPTANCE_STAGED_PATCHES="$staged"
run "$rerun" packs P4-red-91c "$hookerror" 'Preset Text' NODES2_ACCEPTANCE_UPSTREAM_PATCHES="$ccn/dirk5all-3a72d82-exact" NODES2_ACCEPTANCE_STAGED_PATCHES="$staged"
run "$rerun" packs EFF-A "$b9" 'KSampler \(Efficient\)' NODES2_ACCEPTANCE_COMPAT_PACK="$pack"
run "$rerun" packs EFF-B "$b9" 'KSampler \(Efficient\)' NODES2_ACCEPTANCE_UPSTREAM_PATCHES="$pack"
run "$rerun" packs DENO-SYNC "$b9" 'deno sync probe' NODES2_ACCEPTANCE_COMPAT_PACK="$pack"
[ -f "$rerun/browser_tests/tests/nodes2Acceptance/probe.lasty.spec.ts" ] &&
  run "$rerun" packs LASTY "$b9" 'last_y probe' NODES2_ACCEPTANCE_COMPAT_PACK="$pack"
run "$runA6" layout DENO-ALONE "$b9" 'comfyui-deno-custom-nodes' NODES2_ACCEPTANCE_COMPAT_PACK="$pack" NODES2_ACCEPTANCE_LAYOUT_SHARDS=1
echo "=== all done $(date +%T)"
