#!/usr/bin/env bash
# usage: stop.sh <port>
D=/Users/ben/popbot/workspaces/dirk4; port=$1
B=$D/work/packs-$port; [[ $port == 18662 ]] && B=$D/work/packs
[[ -f $B/server.pid ]] && kill "$(cat $B/server.pid)" 2>/dev/null; rm -f $B/server.pid; echo stopped $port
