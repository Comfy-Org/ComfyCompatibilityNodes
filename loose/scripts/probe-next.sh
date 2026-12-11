#!/usr/bin/env bash
# Probes on build 11 with pack integration-next (deno stand-ins + undo, RMBG, shared-web):
# Run A (stand-ins) and Run B (upstream patches), under my Playwright lock.
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
probes=/Users/ben/popbot/workspaces/dirk4/probes
suite=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA8
pack=/Users/ben/popbot/workspaces/dirk4/ccn/integration-next
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
files=(probe.denoSync.spec.ts probe.denoMore.spec.ts probe.lasty.spec.ts)
grep='deno sync probe|deno more probe|last_y probe'

while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" 2>/dev/null
trap 'for f in "${files[@]}"; do rm -f "$suite/browser_tests/tests/nodes2Acceptance/$f"; done; rm -rf "$work/pw.lock"' EXIT

git -C "$suite" checkout -q --detach refs/dirk4/suite-a709
for f in "${files[@]}"; do cp "$probes/$f" "$suite/browser_tests/tests/nodes2Acceptance/$f"; done
echo "=== pack $(git -C "$pack" rev-parse --short HEAD) suite $(git -C "$suite" rev-parse --short=10 HEAD)"

probe_run() {
  local label=$1
  shift
  echo "=== $label $(date +%T) $*"
  (cd "$suite" && env NODES2_ACCEPTANCE_PACKS_PORT=18694 NODES2_ACCEPTANCE_PROJECTS=packs "$@" \
    NODES2_ACCEPTANCE_PROD_BUILD="$work/dist-integration-11" NODES2_ACCEPTANCE_GREP="$grep" \
    NODES2_ACCEPTANCE_REPORT_DIR="$work/b11-$label" NODES2_ACCEPTANCE_BUILD="b11-$label" \
    bash scripts/nodes2-acceptance/run.sh >"$work/b11-$label.log" 2>&1)
  echo "=== $label exit $? $(grep -E 'finished' "$work/b11-$label.log" | tail -1)"
  (cd "$suite" && git checkout -q pnpm-lock.yaml 2>/dev/null)
}

probe_run NEXT-A NODES2_ACCEPTANCE_COMPAT_PACK="$pack"
probe_run NEXT-B NODES2_ACCEPTANCE_UPSTREAM_PATCHES="$pack"
echo "=== probe next done $(date +%T)"
