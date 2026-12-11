#!/bin/bash
WT=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-rev2-in
O=/Users/ben/popbot/workspaces/dirk4/review/nc06/round4-confirming
SRC="src/lib/litegraph/src/LGraphCanvas.ts src/renderer/extensions/vueNodes/widgets/components/WidgetDOM.vue"
cd $WT || exit 1
: > $O/mutations.txt
for m in "$@"; do
  while [ "$(uptime | awk -F'load averages: ' '{print int($2)}')" -ge 60 ]; do echo "load high, waiting" >> $O/mutations.txt; sleep 20; done
  git checkout -q -- $SRC || exit 1
  python3 -I $O/scripts/mutate.py $WT $m || { echo "== $m APPLY FAIL" >> $O/mutations.txt; continue; }
  git diff --stat -- $SRC | tail -1 >> $O/mutations.txt
  timeout 500 pnpm exec vitest run src/lib/litegraph/src/LGraphCanvas.gesture.test.ts src/renderer/extensions/vueNodes/widgets/components/WidgetDOM.test.ts --maxWorkers=3 > $O/mut-$m.txt 2>&1
  rc=$?
  git checkout -q pnpm-lock.yaml
  echo "== $m exit=$rc" >> $O/mutations.txt
  sed 's/\x1b\[[0-9;]*m//g' $O/mut-$m.txt | grep -E "^ FAIL " | sort -u | sed 's/.*LGraphCanvas pointer gestures > //; s/.*WidgetDOM > /WidgetDOM > /' | head -14 >> $O/mutations.txt
  grep -E "Tests +" $O/mut-$m.txt >> $O/mutations.txt
done
git checkout -q -- $SRC
echo "status after:" >> $O/mutations.txt
git status --short >> $O/mutations.txt
echo DONE >> $O/mutations.txt
