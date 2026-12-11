#!/usr/bin/env bash
# After Run A #6: Run A #7 (build 10, suite 29608cb1d2, integration pack), then the bleed e2e,
# then the build 10 Run B rows and probes. One Playwright run at a time.
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
scripts=/Users/ben/popbot/workspaces/dirk4/scripts
suite=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA7
pack=/Users/ben/popbot/workspaces/dirk4/ccn/integration/ComfyCompatibilityNodes

until grep -q "^exit " "$work/runA-6.log"; do sleep 30; done
while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || [ -e "$work/pw.lock" ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" 2>/dev/null
cd "$suite"
echo "start $(date +%T) suite $(git rev-parse --short=10 HEAD) build $(basename "$work/dist-integration-10") pack $(git -C "$pack" rev-parse --short HEAD)"
COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration \
COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python \
NODES2_ACCEPTANCE_PROJECTS="packs layout" \
NODES2_ACCEPTANCE_PACKS_PORT=18694 \
NODES2_ACCEPTANCE_LAYOUT_SHARDS=3 \
NODES2_ACCEPTANCE_PROD_BUILD="$work/dist-integration-10" \
NODES2_ACCEPTANCE_COMPAT_PACK="$pack" \
NODES2_ACCEPTANCE_REPORT_DIR=nodes2-acceptance-report/runA-7 \
  bash scripts/nodes2-acceptance/run.sh
echo "exit $? $(date +%T)"
git checkout -q pnpm-lock.yaml 2>/dev/null
rm -rf "$work/pw.lock"

bash "$scripts/bleed-e2e.sh" > "$work/bleed-e2e.log" 2>&1
bash "$scripts/reruns-b10.sh" "$suite" > "$work/reruns-b10.log" 2>&1
echo "chain done $(date +%T)"
