#!/usr/bin/env bash
# usage: mutate.sh <id> <file> <perl-subst> <test files...>
set -u
WT=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-rev2-in
id=$1; file=$2; expr=$3; shift 3
cd "$WT"
before=$(git hash-object "$file")
perl -0pi -e "$expr" "$file"
after=$(git hash-object "$file")
if [ "$before" = "$after" ]; then echo "$id NOT-APPLIED"; exit 0; fi
out=$(timeout 300 pnpm exec vitest run "$@" --maxWorkers=3 2>&1)
summary=$(echo "$out" | grep -E "^\s+Tests " | tr -s ' ')
fails=$(echo "$out" | grep -E "^\s+(FAIL|×)" | sed 's/^ *//' | head -8 | tr '\n' '|')
echo "$id :: $summary :: $fails"
git checkout -- . 
