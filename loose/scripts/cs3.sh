#!/usr/bin/env bash
# DIRK3's Custom-Scripts autocomplete runs (mail/DIRK3-2026-12-10-cs-autocomplete-run.md), after after12.sh, once the
# 1-minute load is under 60, under my Playwright lock. Frontend: DIRK5's gap PR A build dist-completion-a5df.
# Backends are my own dirs under work/cs3, each with the custom_nodes symlinks of DIRK3's sets in dirk3-run.
#   CS3-AC / CS3-AC-NOGATE / CS3-AC-PATCHED: probe.csAutocomplete.spec.ts on both renderers.
#   CS3-AC-ROW: the suite row "Autocomplete offers words while typing in a prompt box" on cs-ac.
set -uo pipefail
load1() { sysctl -n vm.loadavg | awk '{print $2}'; }
work=/Users/ben/popbot/workspaces/dirk4/work
suite=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA8
probe=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk3-work/probes/probe.csAutocomplete.spec.ts
dist=/Users/ben/popbot/workspaces/dirk5/work/dist-completion-a5df
sets=/Users/ben/popbot/workspaces/dirk3-run
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
export COMFYUI_OVERLAY=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA7b/temp/nodes2-acceptance/comfyui-overlay
port=18697
dest=browser_tests/tests/nodes2Acceptance/probe.csAutocomplete.spec.ts

until grep -q "^=== after12 done" "$work/after12.out" 2>/dev/null; do sleep 30; done
[ -f "$dist/index.html" ] || { echo "=== no dist at $dist"; exit 1; }
load() { sysctl -n vm.loadavg | awk '{print int($2)}'; }
until [ "$(load)" -lt 60 ]; do sleep 60; done
while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" || { echo "=== lock taken"; exit 1; }
trap 'rm -f "$suite/$dest"; rm -rf "$work/pw.lock"; (cd "$suite" && git checkout -q pnpm-lock.yaml 2>/dev/null)' EXIT
git -C "$suite" checkout -q --detach refs/dirk4/suite-a709
cp "$probe" "$suite/$dest"
echo "=== cs3 start $(date +%T) load $(load) suite $(git -C "$suite" rev-parse --short=10 HEAD) dist $(cat "$dist/.sha" 2>/dev/null)"

run() {
  local label=$1 set=$2
  shift 2
  local backend="$work/cs3/$set"
  rm -rf "$backend"
  mkdir -p "$backend/custom_nodes"
  for link in ComfyCompatibilityNodes ComfyUI-Custom-Scripts; do
    ln -s "$(readlink "$sets/$set/custom_nodes/$link")" "$backend/custom_nodes/$link"
  done
  echo "=== $label $(date +%T) load $(load) ccn $(git -C "$backend/custom_nodes/ComfyCompatibilityNodes/" rev-parse --short HEAD 2>/dev/null) cs $(git -C "$backend/custom_nodes/ComfyUI-Custom-Scripts/" rev-parse --short HEAD 2>/dev/null)"
  if ! (cd "$suite" && scripts/nodes2-acceptance/serve.sh "$port" "$backend" "$dist" ComfyCompatibilityNodes ComfyUI-Custom-Scripts) >"$work/$label-serve.log" 2>&1; then
    echo "=== $label serve failed"
    return
  fi
  (cd "$suite" && PLAYWRIGHT_TEST_URL="http://127.0.0.1:$port" PLAYWRIGHT_SETUP_API_URL="http://127.0.0.1:$port" \
    TEST_COMFYUI_DIR="$backend" NODES2_ACCEPTANCE_RUN="$label" \
    pnpm exec playwright test --project=nodes2-acceptance-packs --retries=0 --workers=1 --reporter=list \
    --output="$work/$label-results" "$@" >"$work/$label.log" 2>&1)
  echo "=== $label exit $? $(grep -E '^ +[0-9]+ (passed|failed|flaky|skipped|did not run)' "$work/$label.log" | tr -s ' ' | tr '\n' ' ') load $(load1)"
  kill "$(cat "$backend/server.pid")" 2>/dev/null
  rm -f "$backend/server.pid"
}

run CS3-AC cs-ac "$dest"
run CS3-AC-NOGATE cs-ac-nogate "$dest"
run CS3-AC-PATCHED cs-ac-patched "$dest"
run CS3-AC-ROW cs-ac browser_tests/tests/nodes2Acceptance/packs.customScripts.spec.ts --grep 'Autocomplete offers words while typing in a prompt box'
echo "=== cs3 done $(date +%T)"
