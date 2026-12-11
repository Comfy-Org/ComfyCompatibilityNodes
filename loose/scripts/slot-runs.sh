#!/usr/bin/env bash
# DIRK2's Run A rows (R1) and DIRK5's Preset Text red/green (P1-P4), one at a time, suite e9e51658ef.
set -uo pipefail
suite=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-presettext
work=/Users/ben/popbot/workspaces/dirk4/work
ccn=/Users/ben/popbot/workspaces/dirk4/ccn
staged="ComfyUI-Custom-Scripts=/Users/ben/popbot/workspaces/dirk5/staging/nc09/autocompleter.diff"
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
export NODES2_ACCEPTANCE_PROJECTS=packs NODES2_ACCEPTANCE_PACKS_PORT=18694

run() {
  local label=$1 dist=$2 grep=$3
  shift 3
  echo "=== $label $(date +%T) dist=$(basename "$dist") $*"
  (cd "$suite" && env "$@" NODES2_ACCEPTANCE_PROD_BUILD="$dist" NODES2_ACCEPTANCE_GREP="$grep" \
    NODES2_ACCEPTANCE_REPORT_DIR="$work/slot-$label" NODES2_ACCEPTANCE_BUILD="slot-$label" \
    bash scripts/nodes2-acceptance/run.sh >"$work/slot-$label.log" 2>&1)
  echo "=== $label exit $? $(grep -E 'finished' "$work/slot-$label.log" | tail -1)"
  (cd "$suite" && git checkout -q pnpm-lock.yaml 2>/dev/null)
}

hookerror=/Users/ben/popbot/workspaces/dirk5/work/dist-hookerror
run R1-dirk2 /Users/ben/popbot/workspaces/dirk5/work/dist-b7-running 'ComfyUI-Easy-Use on |ComfyUI_Fill-Nodes on ' \
  NODES2_ACCEPTANCE_COMPAT_PACK="$ccn/dirk5all-3a72d82"
run P1-green "$hookerror" 'Preset Text' NODES2_ACCEPTANCE_COMPAT_PACK="$ccn/dirk5all-3a72d82"
run P2-red "$work/dist-integration-9" 'Preset Text' NODES2_ACCEPTANCE_COMPAT_PACK="$ccn/dirk5all-3a72d82"
run P3-green "$hookerror" 'Preset Text' NODES2_ACCEPTANCE_UPSTREAM_PATCHES="$ccn/dirk5all-e0c669f" NODES2_ACCEPTANCE_STAGED_PATCHES="$staged"
run P4-red "$hookerror" 'Preset Text' NODES2_ACCEPTANCE_UPSTREAM_PATCHES="$ccn/dirk5all-3a72d82-exact" NODES2_ACCEPTANCE_STAGED_PATCHES="$staged"
echo "=== all done $(date +%T)"
