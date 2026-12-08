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


def _project(pyproject: Path) -> dict:
    try:
        with pyproject.open("rb") as file:
            return tomllib.load(file).get("project", {})
    except (OSError, tomllib.TOMLDecodeError):
        return {}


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
            project = _project(path / "pyproject.toml")
            version = project.get("version")
            version = version if isinstance(version, str) else None
            if str(project.get("name", "")).lower() == wanted:
                return InstalledPack(path, version)
            if by_folder is None and path.name.lower() == wanted:
                by_folder = InstalledPack(path, version)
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
