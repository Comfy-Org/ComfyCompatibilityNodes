#!/usr/bin/env bash
# usage: run-survey.sh <port> <label>   Runs the layout survey for DIRK4's packs against that backend.
PORT=$1; LABEL=$2; D=/Users/ben/popbot/workspaces/dirk4; B=$D/work/packs-$PORT
cd /Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-acceptance
NODES2_ACCEPTANCE_REPORT_DIR=$D/work/survey-$LABEL NODES2_ACCEPTANCE_BUILD=$LABEL \
PLAYWRIGHT_TEST_URL="http://127.0.0.1:$PORT" PLAYWRIGHT_SETUP_API_URL="http://127.0.0.1:$PORT" TEST_COMFYUI_DIR=$B \
  pnpm exec playwright test --project=nodes2-acceptance-layout --retries=0 --workers=1 --reporter=line \
  --output=$D/work/test-results-survey-$LABEL \
  --grep "(ComfyUI-VideoHelperSuite|ComfyUI-mxToolkit|rgthree-comfy|comfyui-deno-custom-nodes|ComfyUI-Impact-Subpack|ComfyUI-Easy-Use) collects" \
  browser_tests/tests/nodes2Acceptance/layout.survey.spec.ts
