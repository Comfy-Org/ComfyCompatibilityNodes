#!/usr/bin/env bash
# Build 10 extras after Run A #7, one at a time: Preset Text and Efficiency in Run B,
# the deno sync and last_y probes. Usage: reruns-b10.sh <suite worktree with the option-3 accept>
set -uo pipefail
suite=${1:?suite worktree}
work=/Users/ben/popbot/workspaces/dirk4/work
ccn=/Users/ben/popbot/workspaces/dirk4/ccn
probes=/Users/ben/popbot/workspaces/dirk4/probes
b10=$work/dist-integration-10
pack=$ccn/integration/ComfyCompatibilityNodes
staged="ComfyUI-Custom-Scripts=/Users/ben/popbot/workspaces/dirk5/staging/nc09/autocompleter.diff"
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
export NODES2_ACCEPTANCE_PACKS_PORT=18694

while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" 2>/dev/null; trap 'rm -rf "$work/pw.lock"' EXIT

for f in probe.denoSync.spec.ts probe.lasty.spec.ts; do
  cp "$probes/$f" "$suite/browser_tests/tests/nodes2Acceptance/$f"
done

run() {
  local label=$1 grep=$2
  shift 2
  run_on "$b10" "$label" "$grep" "$@"
}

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

d4ce=/Users/ben/popbot/workspaces/dirk5/work/dist-hookerror-d4ce
b11=$work/dist-integration-11
run_on "$d4ce" PRESET-A-D4CE 'Preset Text' NODES2_ACCEPTANCE_COMPAT_PACK="$pack"
run_on "$d4ce" PRESET-B-D4CE 'Preset Text' NODES2_ACCEPTANCE_UPSTREAM_PATCHES="$pack" NODES2_ACCEPTANCE_STAGED_PATCHES="$staged"
run PRESET-B 'Preset Text' NODES2_ACCEPTANCE_UPSTREAM_PATCHES="$pack" NODES2_ACCEPTANCE_STAGED_PATCHES="$staged"
run EFF-B 'KSampler \(Efficient\)' NODES2_ACCEPTANCE_UPSTREAM_PATCHES="$pack"
run DENO-SYNC 'deno sync probe' NODES2_ACCEPTANCE_COMPAT_PACK="$pack"
run LASTY 'last_y probe' NODES2_ACCEPTANCE_COMPAT_PACK="$pack"
run SURVEY-RECHECK 'ComfyUI-iTools|ComfyUI-Image-Saver|ComfyUI-Inspire-Pack|radiance' NODES2_ACCEPTANCE_COMPAT_PACK="$pack" NODES2_ACCEPTANCE_PROJECTS=layout NODES2_ACCEPTANCE_LAYOUT_SHARDS=1
if [ -e "$b11/index.html" ]; then
  run_on "$b11" PRESET-A-B11 'Preset Text' NODES2_ACCEPTANCE_COMPAT_PACK="$pack"
  run_on "$b11" PRESET-B-B11 'Preset Text' NODES2_ACCEPTANCE_UPSTREAM_PATCHES="$pack" NODES2_ACCEPTANCE_STAGED_PATCHES="$staged"
fi
for f in probe.denoSync.spec.ts probe.lasty.spec.ts; do
  rm -f "$suite/browser_tests/tests/nodes2Acceptance/$f"
done
echo "=== all done $(date +%T)"
