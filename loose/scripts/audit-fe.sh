#!/bin/bash
F=/Users/ben/popbot/workspaces/comfyui-frontend
cd $F/dirk-dirk4-suite53 || exit 1
git fetch -q origin
git log --remotes=origin --since=2026-10-01 --no-merges -p 2>/dev/null | git patch-id --stable | awk '{print $1}' | sort -u > /tmp/origin-pids.txt
for w in overlay rev2-in lasty integration integration12 domdrag suite53 runA7b rerun runA7 runA9 runA8 integration-suite integration11 titlebuttons prA acceptance rev2-out bleedbase curvebleed mouseup effrow; do
  d=$F/dirk-dirk4-$w
  h=$(git -C $d rev-parse HEAD)
  cont=$(git -C $d branch -r --contains $h 2>/dev/null | grep -v HEAD | head -1 | tr -d ' ')
  uniq=$(git -C $d rev-list --count $h --not --remotes=origin)
  lost=""
  for c in $(git -C $d rev-list --no-merges $h --not --remotes=origin); do
    p=$(git -C $d show $c | git patch-id --stable | awk '{print $1}')
    grep -q "^$p$" /tmp/origin-pids.txt || lost="$lost ${c:0:10}"
  done
  echo "$w|${h:0:10}|uniq=$uniq|in=${cont:-none}|unmatched=[$(echo $lost | wc -w | tr -d ' ')]$lost"
  git -C $d status --porcelain | head -12 | sed 's/^/    /'
done
