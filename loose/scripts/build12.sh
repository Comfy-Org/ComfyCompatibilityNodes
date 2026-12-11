#!/usr/bin/env bash
# Build 12 (build 11 + integration-r4 325013f7ce: PR A 4a95023fc7, PR B 435f06d809): dist, typecheck and the changed unit tests,
# started after Run A #9 exits so it does not load the report-of-record run.
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
wt=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-integration12
until grep -q "^exit " "$work/runA-9.log" 2>/dev/null; do sleep 30; done
cd "$wt"
echo "build $(date +%T) $(git rev-parse --short=10 HEAD)"
NODE_ENV=production nice pnpm exec vite build --outDir "$work/dist-integration-12" --emptyOutDir >"$work/b12-build.log" 2>&1
echo "build rc=$? shims=$(ls "$work/dist-integration-12/scripts" 2>/dev/null | wc -l | tr -d ' ') $(date +%T)"
nice pnpm typecheck >"$work/b12-typecheck.log" 2>&1
echo "typecheck rc=$? $(date +%T)"
tests=$(git diff --name-only fcc98865a8 HEAD -- '*.test.ts' | tr '\n' ' ')
nice pnpm exec vitest run $tests >"$work/b12-vitest.log" 2>&1
echo "vitest rc=$? $(grep -E 'Tests +[0-9]' "$work/b12-vitest.log" | tail -1) $(date +%T)"
git checkout -q pnpm-lock.yaml 2>/dev/null
echo "build12 done"
