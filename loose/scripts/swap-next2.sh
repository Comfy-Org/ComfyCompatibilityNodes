#!/usr/bin/env bash
# Run A on pack integration-dbeb, under my Playwright lock:
#   SWAP-A: rgthree row menu, mtb colour and RMBG Canvas swap probes on PR A cd9fdfc3c6;
#   NEXT2-A: deno sync, deno more and last_y probes on build 11 (nodes moved below the tab bar).
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
probes=/Users/ben/popbot/workspaces/dirk4/probes
suite=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA8
pack=/Users/ben/popbot/workspaces/dirk4/ccn/integration-dbeb
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
files=(probe.rowMenu.spec.ts probe.mtbColor.spec.ts probe.rmbgSwap.spec.ts probe.denoSync.spec.ts probe.denoMore.spec.ts probe.lasty.spec.ts)

for dist in "$work/dist-prA-cd9f" "$work/dist-integration-11"; do
  [ -f "$dist/index.html" ] || { echo "=== no dist at $dist"; exit 1; }
done
while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" 2>/dev/null
trap 'for f in "${files[@]}"; do rm -f "$suite/browser_tests/tests/nodes2Acceptance/$f"; done; rm -rf "$work/pw.lock"' EXIT

git -C "$suite" checkout -q --detach refs/dirk4/suite-a709
for f in "${files[@]}"; do cp "$probes/$f" "$suite/browser_tests/tests/nodes2Acceptance/$f"; done
echo "=== pack $(git -C "$pack" rev-parse --short HEAD) suite $(git -C "$suite" rev-parse --short=10 HEAD)"

probe_run() {
  local label=$1 dist=$2 grep=$3
  echo "=== $label $(date +%T) $(basename "$dist")"
  (cd "$suite" && env NODES2_ACCEPTANCE_PACKS_PORT=18694 NODES2_ACCEPTANCE_PROJECTS=packs \
    NODES2_ACCEPTANCE_COMPAT_PACK="$pack" \
    NODES2_ACCEPTANCE_PROD_BUILD="$dist" NODES2_ACCEPTANCE_GREP="$grep" \
    NODES2_ACCEPTANCE_REPORT_DIR="$work/r-$label" NODES2_ACCEPTANCE_BUILD="$label" \
    bash scripts/nodes2-acceptance/run.sh >"$work/r-$label.log" 2>&1)
  echo "=== $label exit $? $(grep -E 'finished' "$work/r-$label.log" | tail -1)"
  (cd "$suite" && git checkout -q pnpm-lock.yaml 2>/dev/null)
}

probe_run SWAP-A "$work/dist-prA-cd9f" 'row menu probe|mtb colour probe|rmbg swap probe'
probe_run NEXT2-A "$work/dist-integration-11" 'deno sync probe|deno more probe|last_y probe'
echo "=== swap next2 done $(date +%T)"
