#!/bin/bash
# Usage: archive-clones.sh <out-dir> <checkout>...
set -u
out=$1; shift
W=/Users/ben/popbot/workspaces
T="timeout 300"
for d in "$@"; do
  name=$(echo "${d#$W/dirk4/}" | sed 's#/#__#g')
  o=$out/$name
  mkdir -p "$o"
  echo "== $d -> $name"
  {
    echo "path: $d"
    echo "HEAD: $($T git -C "$d" rev-parse HEAD)"
    echo "branch: $($T git -C "$d" rev-parse --abbrev-ref HEAD)"
    echo "origin: $($T git -C "$d" remote get-url origin 2>/dev/null || echo none)"
    echo "git-dir: $($T git -C "$d" rev-parse --path-format=absolute --git-common-dir)"
    echo "subject: $($T git -C "$d" log -1 --format='%s (%an, %ad)' --date=short)"
    echo
    echo "recent commits:"
    $T git -C "$d" log -8 --format='%h %ad %an %s' --date=short
  } > "$o/HEAD.txt"
  $T git -C "$d" diff --binary HEAD > "$o/worktree.diff"
  [ -s "$o/worktree.diff" ] || rm -f "$o/worktree.diff"
  n=$($T git -C "$d" rev-list --count HEAD --not --remotes 2>/dev/null || echo x)
  if [ "$n" = x ] || [ "$n" -gt 50 ]; then
    range=$($T git -C "$d" rev-list HEAD --since=2026-11-25 --author='Comfy Compatibility' --author=benjcooley --author=bencooley --author=DIRK | tail -1)
    [ -n "$range" ] && $T git -C "$d" format-patch -q -o "$o/commits" "$range^..HEAD"
    echo "local commits: no remote base ($n not on a remote); saved commits since 2026-11-25 by our authors" >> "$o/HEAD.txt"
  elif [ "$n" -gt 0 ]; then
    i=1
    for c in $($T git -C "$d" rev-list --reverse HEAD --not --remotes); do
      $T git -C "$d" format-patch -q -1 --start-number $i -o "$o/commits" "$c"
      i=$((i + 1))
    done
    echo "local commits: $n (in commits/)" >> "$o/HEAD.txt"
  else
    echo "local commits: 0" >> "$o/HEAD.txt"
  fi
  $T git -C "$d" ls-files --others --exclude-standard > "$o/untracked.txt"
  if [ -s "$o/untracked.txt" ]; then
    size=$(cd "$d" && tr '\n' '\0' < "$o/untracked.txt" | xargs -0 du -ck 2>/dev/null | tail -1 | cut -f1)
    if [ "${size:-0}" -lt 5120 ]; then
      (cd "$d" && tr '\n' '\0' < "$o/untracked.txt" | xargs -0 -I{} rsync -R {} "$o/untracked/")
    else
      echo "(untracked files total ${size}K, listed only)" >> "$o/untracked.txt"
    fi
  else
    rm -f "$o/untracked.txt"
  fi
done
echo DONE
