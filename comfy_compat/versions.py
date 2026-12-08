"""Find an installed pack on disk and compare its version, independent of custom node load order."""
from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable

try:
    import tomllib
except ImportError:  # Python 3.10
    import tomli as tomllib


@dataclass(frozen=True)
class InstalledPack:
    path: Path
    version: str | None
    nodes2_compatible: frozenset[str] = frozenset()
    """Node types the pack declares fixed, from `[tool.comfy] nodes2_compatible` in its pyproject."""


def _pyproject(path: Path) -> dict:
    try:
        with path.open("rb") as file:
            return tomllib.load(file)
    except (OSError, tomllib.TOMLDecodeError):
        return {}


def _installed(path: Path, pyproject: dict) -> InstalledPack:
    version = pyproject.get("project", {}).get("version")
    declared = pyproject.get("tool", {}).get("comfy", {}).get("nodes2_compatible", [])
    return InstalledPack(
        path,
        version if isinstance(version, str) else None,
        frozenset(name for name in declared if isinstance(name, str)) if isinstance(declared, list) else frozenset(),
    )


def find_installed_pack(cnr_id: str, custom_nodes_dirs: Iterable[str | Path]) -> InstalledPack | None:
    """The enabled pack whose pyproject name is cnr_id, else whose folder name is cnr_id (case-insensitive)."""
    wanted = cnr_id.lower()
    by_folder = None
    for root in custom_nodes_dirs:
        root = Path(root)
        if not root.is_dir():
            continue
        for path in sorted(root.iterdir()):
            if not path.is_dir() or path.name.endswith(".disabled") or path.name.startswith("."):
                continue
            pyproject = _pyproject(path / "pyproject.toml")
            if str(pyproject.get("project", {}).get("name", "")).lower() == wanted:
                return _installed(path, pyproject)
            if by_folder is None and path.name.lower() == wanted:
                by_folder = _installed(path, pyproject)
    return by_folder


def _release(version: str) -> tuple[int, ...]:
    match = re.match(r"v?(\d+(?:\.\d+)*)", version.strip())
    if not match:
        raise ValueError(f"Not a release version: {version!r}")
    parts = [int(part) for part in match.group(1).split(".")]
    while len(parts) > 1 and parts[-1] == 0:
        parts.pop()
    return tuple(parts)


def is_fixed(installed_version: str | None, fixed_in: str | None) -> bool:
    """True when the installed pack is at or above the version that ships the author's fix.

    An unknown installed version, or no fix released yet, counts as not fixed.
    """
    if fixed_in is None or installed_version is None:
        return False
    try:
        return _release(installed_version) >= _release(fixed_in)
    except ValueError:
        return False
