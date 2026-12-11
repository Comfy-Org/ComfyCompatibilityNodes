#!/usr/bin/env bash
# After prA-full.sh, under my Playwright lock:
#   UNDO-ISO-11I: deno undo probe on build 11 with pack integration-i (manifest pack-manifest-i.txt), to tell whether
#     the classic stand-in undo failure in B12-UNDO-A2..4 comes from build 12 or from the pack.
#   Then pack-manifest.txt becomes integration-j's (rgthree 207b8a7, deno cc63869), and
#   B12J-PROBES-A/B: row menu, rmbg swap and deno undo probes on build 12 with integration-j, Run A and Run B
#     (B12-PROBES-B on integration-i timed out in beforeEach throughout while the machine was loaded).
set -uo pipefail
load1() { sysctl -n vm.loadavg | awk '{print $2}'; }
dirk4=/Users/ben/popbot/workspaces/dirk4
work=$dirk4/work
probes=$dirk4/probes
suite8=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA8
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python
files=(probe.rowMenu.spec.ts probe.rmbgSwap.spec.ts probe.denoSync.spec.ts)

until grep -q "^=== prA full done" "$work/prA-full.out" 2>/dev/null; do sleep 30; done
python3 -I "$dirk4/scripts/pack_manifest.py" check "$dirk4/ccn/integration-i" "$dirk4/pack-manifest-i.txt" \
  || { echo "=== pack manifest check (integration-i) failed"; exit 1; }
while :; do
  until [ "$(sysctl -n vm.loadavg | awk '{print int($2)}')" -lt 60 ]; do sleep 60; done
  while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
  [ "$(sysctl -n vm.loadavg | awk '{print int($2)}')" -lt 60 ] && break
done
mkdir "$work/pw.lock" || { echo "=== lock taken"; exit 1; }
trap 'for f in "${files[@]}"; do rm -f "$suite8/browser_tests/tests/nodes2Acceptance/$f"; done; rm -rf "$work/pw.lock"' EXIT

git -C "$suite8" checkout -q --detach refs/dirk4/suite-a709
for f in "${files[@]}"; do cp "$probes/$f" "$suite8/browser_tests/tests/nodes2Acceptance/$f"; done

suite_run() {
  local label=$1 dist=$2 grep=$3
  shift 3
  echo "=== $label $(date +%T) load $(load1) suite $(git -C "$suite8" rev-parse --short=10 HEAD) $(basename "$dist") $*"
  (cd "$suite8" && env NODES2_ACCEPTANCE_PACKS_PORT=18694 NODES2_ACCEPTANCE_PROJECTS=packs "$@" \
    NODES2_ACCEPTANCE_PROD_BUILD="$dist" NODES2_ACCEPTANCE_GREP="$grep" \
    NODES2_ACCEPTANCE_REPORT_DIR="$work/r-$label" NODES2_ACCEPTANCE_BUILD="$label" \
    bash scripts/nodes2-acceptance/run.sh >"$work/r-$label.log" 2>&1)
  echo "=== $label exit $? $(grep -E 'finished' "$work/r-$label.log" | tail -1) load $(load1)"
  (cd "$suite8" && git checkout -q pnpm-lock.yaml 2>/dev/null)
}

suite_run UNDO-ISO-11I "$work/dist-integration-11" 'deno sync probe.*undo' \
  NODES2_ACCEPTANCE_COMPAT_PACK="$dirk4/ccn/integration-i"

cp "$dirk4/pack-manifest-j.txt" "$dirk4/pack-manifest.txt"
python3 -I "$dirk4/scripts/pack_manifest.py" check "$dirk4/ccn/integration-j" "$dirk4/pack-manifest.txt" \
  || { echo "=== pack manifest check (integration-j) failed"; exit 1; }
probe_grep='row menu probe|rmbg swap probe|deno sync probe.*undo'
suite_run B12J-PROBES-A "$work/dist-integration-12" "$probe_grep" NODES2_ACCEPTANCE_COMPAT_PACK="$dirk4/ccn/integration-j"
suite_run B12J-PROBES-B "$work/dist-integration-12" "$probe_grep" NODES2_ACCEPTANCE_UPSTREAM_PATCHES="$dirk4/ccn/integration-j"
echo "=== after12 done $(date +%T)"
