"""Nightly: run every compat node's broken_signature against its pack's upstream default branch.

Updates upstream_status.json and PATCHES.md, and prints one line per node whose result flipped,
as `FLIP <cnr_id> <node> fixed|broken <sha>`, for the workflow to open issues from.
"""
import importlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

from _package import PACKAGE, ROOT

catalog = importlib.import_module(f"{PACKAGE}.comfy_compat.catalog")
signature = importlib.import_module(f"{PACKAGE}.comfy_compat.signature")


def clone_default_branch(repo: str, into: Path) -> str:
    subprocess.run(["git", "clone", "--quiet", "--depth", "1", repo, str(into)], check=True)
    return subprocess.run(["git", "-C", str(into), "rev-parse", "HEAD"], check=True, capture_output=True,
                          text=True).stdout.strip()


def main() -> int:
    packs = catalog.load_packs(PACKAGE, ROOT / "compat")
    status = catalog.read_upstream_status(ROOT)
    updated = {}
    for pack in packs:
        with tempfile.TemporaryDirectory() as tmp:
            try:
                sha = clone_default_branch(pack.upstream.repo, Path(tmp) / "pack")
            except subprocess.CalledProcessError:
                print(f"WARN could not clone {pack.upstream.repo}", file=sys.stderr)
                if pack.cnr_id in status:
                    updated[pack.cnr_id] = status[pack.cnr_id]
                continue
            for node in pack.nodes:
                fixed = signature.is_signature_fixed(node.broken_signature, Path(tmp) / "pack")
                previous = status.get(pack.cnr_id, {}).get(node.original_type)
                if fixed:
                    updated.setdefault(pack.cnr_id, {})[node.original_type] = previous or {"fixed_at": sha}
                if fixed != bool(previous):
                    print(f"FLIP {pack.cnr_id} {node.original_type} {'fixed' if fixed else 'broken'} {sha}")
    (ROOT / catalog.UPSTREAM_STATUS).write_text(json.dumps(updated, indent=2, sort_keys=True) + "\n")
    catalog.write_generated(ROOT, packs)
    return 0


if __name__ == "__main__":
    sys.exit(main())
