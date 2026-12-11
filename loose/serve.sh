#!/usr/bin/env bash
# usage: serve.sh <port>   Starts a private backend for that port (backend dir work/packs-<port>), sharing the custom_nodes symlinks.
set -euo pipefail
D=/Users/ben/popbot/workspaces/dirk4; port=$1
B=$D/work/packs-$port
if [[ -f $B/custom.lock ]]; then :
elif [[ $port != 18662 ]]; then
  mkdir -p "$B/custom_nodes"
  for p in $(cat $D/work/packs/packs.txt); do ln -sfn "$(readlink $D/work/packs/custom_nodes/$p)" "$B/custom_nodes/$p"; done
  ln -sfn $D/work/packs/python-overlay $B/python-overlay; cp $D/work/packs/packs.txt $B/packs.txt
else B=$D/work/packs; fi
"$D/sync.sh"
cd /Users/ben/popbot/workspaces/comfyui-frontend/dirk-dirk4-acceptance
read -r -a packs < "$B/packs.txt"
COMFYUI_DIR=~/comfy/ComfyUI scripts/nodes2-acceptance/serve.sh "$port" "$B" "$D/work/dist-prod" "${packs[@]}"
echo "backend $B pid $(cat $B/server.pid) on $port"
