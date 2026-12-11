#!/bin/bash
WT=/Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-rev2-in
O=/Users/ben/popbot/workspaces/dirk4/review/nc06/round2-confirming
cd $WT || exit 1
: > $O/mutations.txt
for m in no-up-guard up-guard-all-modes no-reset isDown-false-not-reset always-stop never-stop no-decline decline-early-return widget-always-stop widget-never-stop; do
  while :; do l=$(sysctl -n vm.loadavg | awk '{print int($2)}'); [ $l -le 60 ] && break; echo "load $l, waiting" >> $O/mutations.txt; sleep 120; done
  git checkout -q -- src || exit 1
  python3 -I $O/scripts/mutate.py $WT $m || { echo "$m APPLY FAIL" >> $O/mutations.txt; continue; }
  pnpm exec vitest run src/lib/litegraph/src/LGraphCanvas.gesture.test.ts src/renderer/extensions/vueNodes/widgets/components/WidgetDOM.test.ts --maxWorkers=3 > $O/mut-$m.txt 2>&1
  rc=$?
  echo "== $m exit=$rc" >> $O/mutations.txt
  grep -E "^ +(FAIL|×)|✗| ×" $O/mut-$m.txt | sed 's/\x1b\[[0-9;]*m//g' | head -12 >> $O/mutations.txt
  grep -E "Tests +" $O/mut-$m.txt >> $O/mutations.txt
done
git checkout -q -- src
git status --short >> $O/mutations.txt
echo DONE >> $O/mutations.txt
