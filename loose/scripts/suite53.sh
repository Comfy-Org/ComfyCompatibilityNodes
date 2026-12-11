#!/usr/bin/env bash
# DIRK2's suite batch 53b9bcfe77 (browser red/green for its gate), after b12runs.sh, under my Playwright lock.
# Run A on build 11 with pack integration-i, as Run A #9 but on the new suite.
#   S53-LAYOUT: radiance and its neighbours, plus mxToolkit as the positive control (a real in-rect response flags).
#   S53-ALONE / S53-AFTER-ALEKPET: Image Saver + Inspire on one fresh work dir, alone and then after AlekPet.
set -uo pipefail
load1() { sysctl -n vm.loadavg | awk '{print $2}'; }
work=/Users/ben/popbot/workspaces/dirk4/work
suite=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-suite53
pack=/Users/ben/popbot/workspaces/dirk4/ccn/integration-i
fresh="$work/n2a-fresh-53"
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python

until grep -q "^=== b12 runs done" "$work/b12runs.out" 2>/dev/null; do sleep 30; done
python3 -I /Users/ben/popbot/workspaces/dirk4/scripts/pack_manifest.py check "$pack" /Users/ben/popbot/workspaces/dirk4/pack-manifest.txt \
  || { echo "=== pack manifest check failed"; exit 1; }
while :; do
  until [ "$(sysctl -n vm.loadavg | awk '{print int($2)}')" -lt 60 ]; do sleep 60; done
  while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
  [ "$(sysctl -n vm.loadavg | awk '{print int($2)}')" -lt 60 ] && break
done
mkdir "$work/pw.lock" || { echo "=== lock taken"; exit 1; }
trap 'rm -rf "$work/pw.lock"' EXIT
echo "=== suite $(git -C "$suite" rev-parse --short=10 HEAD) pack $(git -C "$pack" rev-parse --short HEAD) build dist-integration-11"

suite_run() {
  local label=$1 projects=$2 grep=$3
  shift 3
  echo "=== $label $(date +%T) load $(load1) $*"
  (cd "$suite" && env NODES2_ACCEPTANCE_PACKS_PORT=18694 NODES2_ACCEPTANCE_PROJECTS="$projects" "$@" \
    NODES2_ACCEPTANCE_COMPAT_PACK="$pack" NODES2_ACCEPTANCE_PROD_BUILD="$work/dist-integration-11" \
    NODES2_ACCEPTANCE_GREP="$grep" NODES2_ACCEPTANCE_REPORT_DIR="$work/r-$label" NODES2_ACCEPTANCE_BUILD="$label" \
    bash scripts/nodes2-acceptance/run.sh >"$work/r-$label.log" 2>&1)
  echo "=== $label exit $? $(grep -E 'finished' "$work/r-$label.log" | tail -1) load $(load1)"
  (cd "$suite" && git checkout -q pnpm-lock.yaml 2>/dev/null)
}

suite_run S53-LAYOUT layout \
  'radiance collects layout|comfyui-deno-custom-nodes collects layout|TTS-Audio-Suite collects layout|ComfyUI-JakeUpgrade collects layout|ComfyUI-mxToolkit collects layout' \
  NODES2_ACCEPTANCE_LAYOUT_SHARDS=1
rm -rf "$fresh"
suite_run S53-ALONE layout 'ComfyUI-Image-Saver|ComfyUI-Inspire-Pack' \
  NODES2_ACCEPTANCE_LAYOUT_SHARDS=1 NODES2_ACCEPTANCE_WORK_DIR="$fresh"
suite_run S53-AFTER-ALEKPET layout 'ComfyUI_Custom_Nodes_AlekPet|ComfyUI-Image-Saver|ComfyUI-Inspire-Pack' \
  NODES2_ACCEPTANCE_LAYOUT_SHARDS=1 NODES2_ACCEPTANCE_WORK_DIR="$fresh"
echo "=== suite53 done $(date +%T)"
