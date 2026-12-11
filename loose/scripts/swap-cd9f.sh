#!/usr/bin/env bash
# Swap reruns on PR A cd9fdfc3c6: rgthree row menu, mtb colour and RMBG Canvas probes,
# pack integration-dbeb (stand-ins), under my Playwright lock.
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
probes=/Users/ben/popbot/workspaces/dirk4/probes
suite=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA8
pack=/Users/ben/popbot/workspaces/dirk4/ccn/integration-dbeb
dist=$work/dist-prA-cd9f
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
files=(probe.rowMenu.spec.ts probe.mtbColor.spec.ts probe.rmbgSwap.spec.ts)
grep='row menu probe|mtb colour probe|rmbg swap probe'

[ -f "$dist/index.html" ] || { echo "=== SWAP no dist at $dist"; exit 1; }
while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" 2>/dev/null
trap 'for f in "${files[@]}"; do rm -f "$suite/browser_tests/tests/nodes2Acceptance/$f"; done; rm -rf "$work/pw.lock"' EXIT

git -C "$suite" checkout -q --detach refs/dirk4/suite-a709
for f in "${files[@]}"; do cp "$probes/$f" "$suite/browser_tests/tests/nodes2Acceptance/$f"; done
echo "=== pack $(git -C "$pack" rev-parse --short HEAD) suite $(git -C "$suite" rev-parse --short=10 HEAD) dist prA-cd9f"

label=SWAP-A
echo "=== $label $(date +%T)"
(cd "$suite" && env NODES2_ACCEPTANCE_PACKS_PORT=18694 NODES2_ACCEPTANCE_PROJECTS=packs \
  NODES2_ACCEPTANCE_COMPAT_PACK="$pack" \
  NODES2_ACCEPTANCE_PROD_BUILD="$dist" NODES2_ACCEPTANCE_GREP="$grep" \
  NODES2_ACCEPTANCE_REPORT_DIR="$work/cd9f-$label" NODES2_ACCEPTANCE_BUILD="cd9f-$label" \
  bash scripts/nodes2-acceptance/run.sh >"$work/cd9f-$label.log" 2>&1)
echo "=== $label exit $? $(grep -E 'finished' "$work/cd9f-$label.log" | tail -1)"
(cd "$suite" && git checkout -q pnpm-lock.yaml 2>/dev/null)
echo "=== swap cd9f done $(date +%T)"
