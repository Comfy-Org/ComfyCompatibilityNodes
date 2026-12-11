"""Check an integration compat pack against the manifest of folders it must contain.

usage:
  python3 -I pack_manifest.py check <pack worktree> <manifest>
  python3 -I pack_manifest.py suggest <pack worktree>

The manifest has one line per folder: `<folder> <ref> <sha>`, `#` for comments. For each entry the check fails if
  - the pack has no compat/<folder>,
  - <sha> is not merged into the pack (the pack is older than the manifest),
  - the pack's compat/<folder> or web/<folder> tree differs from <sha>'s (a merge took the wrong side, or the
    pack carries a newer version the manifest doesn't name),
and it fails for a compat folder in the pack that the manifest doesn't list. It notes, without failing, when <ref>
has moved past <sha>. Exit 1 on any failure.
"""
import subprocess
import sys


def git(repo, *args, check=True):
    result = subprocess.run(["git", "-C", repo, *args], capture_output=True, text=True)
    if check and result.returncode:
        raise SystemExit(f"git {' '.join(args)}: {result.stderr.strip()}")
    return result


def tree(repo, rev, path):
    result = git(repo, "rev-parse", "-q", "--verify", f"{rev}:{path}", check=False)
    return result.stdout.strip() if result.returncode == 0 else None


def pack_folders(repo):
    listing = git(repo, "ls-tree", "-d", "--name-only", "HEAD", "compat/").stdout.split()
    return sorted(path.split("/", 1)[1] for path in listing if not path.endswith("__pycache__"))


def read_manifest(path):
    entries = []
    for number, line in enumerate(open(path, encoding="utf-8"), 1):
        line = line.split("#", 1)[0].strip()
        if not line:
            continue
        parts = line.split()
        if len(parts) != 3:
            raise SystemExit(f"{path}:{number}: expected `<folder> <ref> <sha>`")
        entries.append(parts)
    return entries


def check(repo, manifest):
    failures, notes = [], []
    entries = read_manifest(manifest)
    listed = {folder for folder, _, _ in entries}
    for folder, ref, sha in entries:
        if tree(repo, "HEAD", f"compat/{folder}") is None:
            failures.append(f"MISSING {folder}: no compat/{folder} in the pack")
            continue
        if git(repo, "merge-base", "--is-ancestor", sha, "HEAD", check=False).returncode:
            failures.append(f"STALE   {folder}: {sha} ({ref}) is not merged into the pack")
            continue
        for path in (f"compat/{folder}", f"web/{folder}"):
            if tree(repo, "HEAD", path) != tree(repo, sha, path):
                failures.append(f"DIFFERS {folder}: the pack's {path} is not {sha}'s; update the pack or the manifest")
        head = git(repo, "rev-parse", "-q", "--verify", ref, check=False).stdout.strip()
        if head and not head.startswith(sha) and tree(repo, head, f"compat/{folder}") != tree(repo, sha, f"compat/{folder}"):
            notes.append(f"note    {folder}: {ref} is at {head[:10]}, past {sha}")
    for folder in pack_folders(repo):
        if folder not in listed:
            failures.append(f"UNLISTED {folder}: in the pack but not in the manifest")
    head = git(repo, "rev-parse", "--short", "HEAD").stdout.strip()
    for line in failures + notes:
        print(line)
    print(f"pack {head}: {len(entries)} folders checked, {len(failures)} failures")
    return 1 if failures else 0


def suggest(repo):
    refs = git(repo, "for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes", "refs/dirk5").stdout.split()
    refs = [ref for ref in refs if "integration" not in ref and "backup" not in ref]
    for folder in pack_folders(repo):
        want = (tree(repo, "HEAD", f"compat/{folder}"), tree(repo, "HEAD", f"web/{folder}"))
        matches = [
            f"{ref.split('/', 2)[2] if ref.startswith('refs/heads/') else ref.removeprefix('refs/')} "
            f"{git(repo, 'rev-parse', '--short=10', ref).stdout.strip()}"
            for ref in refs
            if (tree(repo, ref, f"compat/{folder}"), tree(repo, ref, f"web/{folder}")) == want
        ]
        print(f"{folder}: {' | '.join(matches) or 'no ref matches'}")
    return 0


if __name__ == "__main__":
    if len(sys.argv) == 4 and sys.argv[1] == "check":
        sys.exit(check(sys.argv[2], sys.argv[3]))
    if len(sys.argv) == 3 and sys.argv[1] == "suggest":
        sys.exit(suggest(sys.argv[2]))
    raise SystemExit(__doc__)
