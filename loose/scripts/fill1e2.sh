#!/usr/bin/env bash
# DIRK2's suite 1e279c4605 (body probes press canvas-drawn widgets): Fill layout (Bullet Hell, Tetris) right after suite53.sh,
# taking the lock before prA-full.sh does. Run A on build 11 with pack integration-i, as S53.
set -uo pipefail
load1() { sysctl -n vm.loadavg | awk '{print $2}'; }
work=/Users/ben/popbot/workspaces/dirk4/work
suite=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-suite53
pack=/Users/ben/popbot/workspaces/dirk4/ccn/integration-i
sha=1e279c4605
export COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration
export COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python

git -C "$suite" fetch -q /Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk2-acceptance-compat "$(git -C /Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk2-acceptance-compat rev-parse "$sha")":refs/dirk4/suite-1e27 \
  || { echo "=== fetch of $sha failed"; exit 1; }
until grep -q "^=== suite53 done" "$work/suite53.out" 2>/dev/null; do sleep 1; done
python3 -I /Users/ben/popbot/workspaces/dirk4/scripts/pack_manifest.py check "$pack" /Users/ben/popbot/workspaces/dirk4/pack-manifest.txt \
  || { echo "=== pack manifest check failed"; exit 1; }
while :; do
  until [ "$(sysctl -n vm.loadavg | awk '{print int($2)}')" -lt 60 ]; do sleep 60; done
  while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
  [ "$(sysctl -n vm.loadavg | awk '{print int($2)}')" -lt 60 ] && break
done
mkdir "$work/pw.lock" || { echo "=== lock taken"; exit 1; }
trap 'rm -rf "$work/pw.lock"' EXIT
git -C "$suite" checkout -q --detach refs/dirk4/suite-1e27 || { echo "=== checkout failed"; exit 1; }
echo "=== suite $(git -C "$suite" rev-parse --short=10 HEAD) pack $(git -C "$pack" rev-parse --short HEAD) build dist-integration-11"
label=S1E2-FILL
echo "=== $label $(date +%T) load $(load1)"
(cd "$suite" && env NODES2_ACCEPTANCE_PACKS_PORT=18694 NODES2_ACCEPTANCE_PROJECTS=layout NODES2_ACCEPTANCE_LAYOUT_SHARDS=1 \
  NODES2_ACCEPTANCE_COMPAT_PACK="$pack" NODES2_ACCEPTANCE_PROD_BUILD="$work/dist-integration-11" \
  NODES2_ACCEPTANCE_GREP='ComfyUI_Fill-Nodes collects layout' NODES2_ACCEPTANCE_REPORT_DIR="$work/r-$label" NODES2_ACCEPTANCE_BUILD="$label" \
  bash scripts/nodes2-acceptance/run.sh >"$work/r-$label.log" 2>&1)
echo "=== $label exit $? $(grep -E 'finished' "$work/r-$label.log" | tail -1) load $(load1)"
(cd "$suite" && git checkout -q pnpm-lock.yaml 2>/dev/null)
echo "=== fill1e2 done $(date +%T)"
