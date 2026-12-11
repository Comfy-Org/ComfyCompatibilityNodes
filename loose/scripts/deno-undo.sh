#!/usr/bin/env bash
# deno probe undo rows (with undo-queue diagnostics) on build 11, Run A (stand-in pack) and Run B (new patch).
# Runs after the bleed step, taking the slot after DIRK5's games run through the usual lock protocol.
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
suite=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA8
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python

until grep -q "^=== all done" "$work/bleed-e2e.log"; do sleep 30; done
sleep 150
while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" 2>/dev/null; trap 'rm -rf "$work/pw.lock"; rm -f "$suite/browser_tests/tests/nodes2Acceptance/probe.denoSync.spec.ts"' EXIT
cp /Users/ben/popbot/workspaces/dirk4/probes/probe.denoSync.spec.ts "$suite/browser_tests/tests/nodes2Acceptance/"

probe_run() {
  local label=$1
  shift
  echo "=== $label $(date +%T) suite=$(git -C "$suite" rev-parse --short=10 HEAD) $*"
  (cd "$suite" && env NODES2_ACCEPTANCE_PACKS_PORT=18694 NODES2_ACCEPTANCE_PROJECTS=packs "$@" \
    NODES2_ACCEPTANCE_PROD_BUILD="$work/dist-integration-11" NODES2_ACCEPTANCE_GREP='deno sync probe.*undo' \
    NODES2_ACCEPTANCE_REPORT_DIR="$work/b11-$label" NODES2_ACCEPTANCE_BUILD="b11-$label" \
    bash scripts/nodes2-acceptance/run.sh >"$work/b11-$label.log" 2>&1)
  echo "=== $label exit $? $(grep -E 'finished' "$work/b11-$label.log" | tail -1)"
  (cd "$suite" && git checkout -q pnpm-lock.yaml 2>/dev/null)
}
probe_run DENO-UNDO-A NODES2_ACCEPTANCE_COMPAT_PACK=/Users/ben/popbot/workspaces/dirk4/ccn/integration-next
probe_run DENO-UNDO-B NODES2_ACCEPTANCE_UPSTREAM_PATCHES=/Users/ben/popbot/workspaces/dirk4/ccn/deno
echo "=== deno undo done $(date +%T)"
