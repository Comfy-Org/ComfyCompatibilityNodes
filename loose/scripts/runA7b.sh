#!/usr/bin/env bash
# Run A #7b: build 10 on suite d094e4489c (legacy widgets measured by their hit area), packs + layout,
# after DIRK5's rename.spec gap; then the bleed e2e and the build 10 Run B rows and probes.
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
suite=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA7b
pack=/Users/ben/popbot/workspaces/dirk4/ccn/integration/ComfyCompatibilityNodes

sleep 150
while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" 2>/dev/null
cd "$suite"
echo "start $(date +%T) suite $(git rev-parse --short=10 HEAD) build dist-integration-10 pack $(git -C "$pack" rev-parse --short HEAD)"
COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration \
COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python \
NODES2_ACCEPTANCE_PROJECTS="packs layout" \
NODES2_ACCEPTANCE_PACKS_PORT=18694 \
NODES2_ACCEPTANCE_LAYOUT_SHARDS=3 \
NODES2_ACCEPTANCE_PROD_BUILD="$work/dist-integration-10" \
NODES2_ACCEPTANCE_COMPAT_PACK="$pack" \
NODES2_ACCEPTANCE_REPORT_DIR=nodes2-acceptance-report/runA-7b \
  bash scripts/nodes2-acceptance/run.sh
echo "exit $? $(date +%T)"
git checkout -q pnpm-lock.yaml 2>/dev/null
rm -rf "$work/pw.lock"
GAP_SECONDS=0 bash /Users/ben/popbot/workspaces/dirk4/scripts/bleed-e2e.sh > "$work/bleed-e2e.log" 2>&1
bash /Users/ben/popbot/workspaces/dirk4/scripts/reruns-b10.sh "$suite" > "$work/reruns-b10.log" 2>&1
echo "chain done $(date +%T)"
