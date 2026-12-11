#!/usr/bin/env bash
# Run A #6: build 9, suite 084c04b7a9, compat pack 2bc8889. Waits for any other Playwright run to finish.
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
while [ -e /Users/ben/popbot/workspaces/dirk5/work/pw.lock ] || pgrep -qf "playwright test"; do sleep 20; done
mkdir "$work/pw.lock" 2>/dev/null; trap 'rm -rf "$work/pw.lock"' EXIT
cd /Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-runA6
echo "start $(date +%T) suite $(git rev-parse --short=10 HEAD) pack $(git -C /Users/ben/popbot/workspaces/dirk4/ccn/integration/ComfyCompatibilityNodes rev-parse --short HEAD)"
COMFYUI_DIR=/Users/ben/popbot/workspaces/comfyui/dirk4-integration \
COMFYUI_PYTHON=$HOME/comfy/ComfyUI/.venv/bin/python \
NODES2_ACCEPTANCE_PROJECTS="packs layout" \
NODES2_ACCEPTANCE_PACKS_PORT=18694 \
NODES2_ACCEPTANCE_LAYOUT_SHARDS=3 \
NODES2_ACCEPTANCE_PROD_BUILD="$work/dist-integration-9" \
NODES2_ACCEPTANCE_COMPAT_PACK=/Users/ben/popbot/workspaces/dirk4/ccn/integration/ComfyCompatibilityNodes \
NODES2_ACCEPTANCE_REPORT_DIR=nodes2-acceptance-report/runA-6 \
  bash scripts/nodes2-acceptance/run.sh
echo "exit $? $(date +%T)"
git checkout -q pnpm-lock.yaml 2>/dev/null
