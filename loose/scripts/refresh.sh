#!/usr/bin/env bash
# deno refresh red/green: the refresh probe on build 11 with integration-dbeb, Run A (stand-ins) and Run B (upstream patch).
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
probes=/Users/ben/popbot/workspaces/dirk4/probes
suite=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA8
pack=/Users/ben/popbot/workspaces/dirk4/ccn/integration-dbeb
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
files=(probe.denoRefresh.spec.ts)

[ -f "$work/dist-integration-11/index.html" ] || { echo "=== no dist"; exit 1; }
while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" 2>/dev/null
trap 'for f in "${files[@]}"; do rm -f "$suite/browser_tests/tests/nodes2Acceptance/$f"; done; rm -rf "$work/pw.lock"' EXIT

git -C "$suite" checkout -q --detach refs/dirk4/suite-a709
for f in "${files[@]}"; do cp "$probes/$f" "$suite/browser_tests/tests/nodes2Acceptance/$f"; done
echo "=== pack $(git -C "$pack" rev-parse --short HEAD) suite $(git -C "$suite" rev-parse --short=10 HEAD)"

probe_run() {
  local label=$1 mode=$2
  echo "=== $label $(date +%T) $(basename "$work/dist-integration-11")"
  (cd "$suite" && env NODES2_ACCEPTANCE_PACKS_PORT=18694 NODES2_ACCEPTANCE_PROJECTS=packs \
    "$mode"="$pack" \
    NODES2_ACCEPTANCE_PROD_BUILD="$work/dist-integration-11" NODES2_ACCEPTANCE_GREP="deno refresh probe" \
    NODES2_ACCEPTANCE_REPORT_DIR="$work/r-$label" NODES2_ACCEPTANCE_BUILD="$label" \
    bash scripts/nodes2-acceptance/run.sh >"$work/r-$label.log" 2>&1)
  echo "=== $label exit $? $(grep -E 'finished' "$work/r-$label.log" | tail -1)"
  (cd "$suite" && git checkout -q pnpm-lock.yaml 2>/dev/null)
}

probe_run "REFRESH-$1-A" NODES2_ACCEPTANCE_COMPAT_PACK
probe_run "REFRESH-$1-B" NODES2_ACCEPTANCE_UPSTREAM_PATCHES
echo "=== refresh $1 done $(date +%T)"
