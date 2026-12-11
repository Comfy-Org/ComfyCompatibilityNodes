#!/usr/bin/env bash
# usage: survey.sh <port> <label> <grep>   Runs the layout survey for the grepped packs into work/survey-<label>.
port=$1; label=$2; W=/Users/ben/popbot/workspaces/dirk4/work
B=$W/packs-$port
cd /Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-acceptance
NODES2_ACCEPTANCE_REPORT_DIR=$W/survey-$label NODES2_ACCEPTANCE_BUILD=$label \
PLAYWRIGHT_TEST_URL="http://127.0.0.1:$port" PLAYWRIGHT_SETUP_API_URL="http://127.0.0.1:$port" TEST_COMFYUI_DIR=$B \
  pnpm exec playwright test --project=nodes2-acceptance-layout --retries=0 --workers=1 --reporter=line \
  --output=$W/test-results-survey-$label-2 --grep "$3" browser_tests/tests/nodes2Acceptance/layout.survey.spec.ts
