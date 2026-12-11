#!/usr/bin/env bash
# Build 11 (build 10 + FRONT-5176 d4cec93fbc + PR B 72aa10c146): dist, typecheck and the changed unit tests,
# started after Run A #7b's layout so it does not load the report-of-record run.
set -uo pipefail
work=/Users/ben/popbot/workspaces/dirk4/work
wt=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-integration11
until grep -q "^exit " "$work/runA-7b.log"; do sleep 30; done
cd "$wt"
echo "build $(date +%T) $(git rev-parse --short=10 HEAD)"
NODE_ENV=production nice pnpm exec vite build --outDir "$work/dist-integration-11" --emptyOutDir >"$work/b11-build.log" 2>&1
echo "build rc=$? shims=$(ls "$work/dist-integration-11/scripts" 2>/dev/null | wc -l | tr -d ' ') $(date +%T)"
nice pnpm typecheck >"$work/b11-typecheck.log" 2>&1
echo "typecheck rc=$? $(date +%T)"
tests=$(git diff --name-only c149bb3be1 HEAD -- '*.test.ts' | tr '\n' ' ')
nice pnpm exec vitest run $tests >"$work/b11-vitest.log" 2>&1
echo "vitest rc=$? $(grep -E 'Tests +[0-9]' "$work/b11-vitest.log" | tail -1) $(date +%T)"
git checkout -q pnpm-lock.yaml 2>/dev/null
echo "build11 done"
