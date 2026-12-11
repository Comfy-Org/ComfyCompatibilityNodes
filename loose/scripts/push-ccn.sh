#!/bin/bash
set -u
cd /Users/ben/popbot/workspaces/dirk4/ccn/shared-web
specs=()
for b in compat/comfyui-deno-custom-nodes compat/comfyui-easy-use compat/comfyui-mxtoolkit compat/comfyui-rmbg compat/rgthree-comfy; do specs+=("refs/heads/$b:refs/heads/$b"); done
specs+=("refs/heads/compat/comfy-mtb:refs/heads/dirk4/compat-comfy-mtb")
for b in dirk4-integration dirk4-integration-dbeb dirk4-integration-f8a dirk4-integration-g dirk4-integration-h dirk4-integration-i dirk4-integration-j dirk4-integration-next; do specs+=("refs/heads/$b:refs/heads/dirk4/${b#dirk4-}"); done
for b in $(git for-each-ref --format='%(refname:short)' refs/heads/backup); do specs+=("refs/heads/$b:refs/heads/dirk4/$b"); done
specs+=("refs/heads/old/compat-comfyui-easy-use:refs/heads/dirk4/old/compat-comfyui-easy-use")
specs+=("$(git rev-parse 1add125):refs/heads/dirk4/archive/dirk5all-merge-1add125")
remote=$(git ls-remote --heads origin)
for s in "${specs[@]}"; do d=${s#*:}; echo "$remote" | grep -q "	$d\$" && echo "EXISTS $d"; done
echo "pushing ${#specs[@]} refs"
git push origin "${specs[@]}" 2>&1
echo "exit $?"
