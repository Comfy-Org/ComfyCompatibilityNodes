#!/usr/bin/env bash
# After green, on pack integration-g, under my Playwright lock:
#   MTB-A: mtb colour probe, named-default picker check, on PR A 2ab455daba.
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
probes=/Users/ben/popbot/workspaces/dirk4/probes
suite=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA8
pack=/Users/ben/popbot/workspaces/dirk4/ccn/integration-g
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
files=(probe.mtbColor.spec.ts)

for dist in "$work/dist-integration-11" "$work/dist-prA-2ab4"; do
  [ -f "$dist/index.html" ] || { echo "=== no dist at $dist"; exit 1; }
done
until grep -q "^=== next done" "$work/next.out" 2>/dev/null; do sleep 20; done
while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" || { echo "=== lock taken"; exit 1; }
trap 'for f in "${files[@]}"; do rm -f "$suite/browser_tests/tests/nodes2Acceptance/$f"; done; rm -rf "$work/pw.lock"' EXIT

git -C "$suite" checkout -q --detach refs/dirk4/suite-a709
for f in "${files[@]}"; do cp "$probes/$f" "$suite/browser_tests/tests/nodes2Acceptance/$f"; done
echo "=== pack $(git -C "$pack" rev-parse --short HEAD) suite $(git -C "$suite" rev-parse --short=10 HEAD)"

probe_run() {
  local label=$1 mode=$2 dist=$3 grep=$4
  echo "=== $label $(date +%T) $(basename "$dist")"
  (cd "$suite" && env NODES2_ACCEPTANCE_PACKS_PORT=18694 NODES2_ACCEPTANCE_PROJECTS=packs \
    "$mode"="$pack" \
    NODES2_ACCEPTANCE_PROD_BUILD="$dist" NODES2_ACCEPTANCE_GREP="$grep" \
    NODES2_ACCEPTANCE_REPORT_DIR="$work/r-$label" NODES2_ACCEPTANCE_BUILD="$label" \
    bash scripts/nodes2-acceptance/run.sh >"$work/r-$label.log" 2>&1)
  echo "=== $label exit $? $(grep -E 'finished' "$work/r-$label.log" | tail -1)"
  (cd "$suite" && git checkout -q pnpm-lock.yaml 2>/dev/null)
}

probe_run MTB-A NODES2_ACCEPTANCE_COMPAT_PACK "$work/dist-prA-2ab4" "mtb colour probe.*named default"
echo "=== mtb done $(date +%T)"
