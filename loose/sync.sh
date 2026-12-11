#!/usr/bin/env bash
# Copy every compat/<cnr_id>/web/ into the dev pack's web/<cnr_id>/ (aiohttp won't follow symlinks).
set -euo pipefail
D=/Users/ben/popbot/workspaces/dirk4
for dir in "$D"/compat/*/web; do
  cnr=$(basename "$(dirname "$dir")")
  rm -rf "$D/dev-pack/web/$cnr"; mkdir -p "$D/dev-pack/web/$cnr"; cp -R "$dir"/. "$D/dev-pack/web/$cnr/"
done
