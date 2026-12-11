#!/usr/bin/env bash
# usage: PORT=18662 run-spec.sh <grep> [extra playwright args]
PORT=${PORT:-18662}; B=/Users/ben/popbot/workspaces/dirk4/work/packs-$PORT; [[ $PORT == 18662 ]] && B=/Users/ben/popbot/workspaces/dirk4/work/packs
cd /Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-acceptance
PLAYWRIGHT_TEST_URL="http://127.0.0.1:$PORT" PLAYWRIGHT_SETUP_API_URL="http://127.0.0.1:$PORT" \
  TEST_COMFYUI_DIR=$B \
  pnpm exec playwright test --project=nodes2-acceptance-packs --retries=0 --workers=1 \
  --reporter=line --output=/Users/ben/popbot/workspaces/dirk4/work/test-results-$PORT --grep "$1" "${@:2}"
