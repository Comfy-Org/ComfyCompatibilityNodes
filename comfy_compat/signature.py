"""Decide from an installed pack's source whether the broken code a compat node works around is still there."""
from __future__ import annotations

import re
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class SignatureCheck:
    """One place the broken code lives.

    path: glob relative to the pack root, e.g. "web/js/VHS.core.js" or "js/*.js".
    broken: regex for the broken code.
    defined: regex proving the node is still defined there, e.g. its type string.
    """

    path: str
    broken: str
    defined: str

    def is_fixed(self, pack_root: Path) -> bool:
        try:
            files = sorted(path for path in pack_root.glob(self.path) if path.is_file())
            if not files:
                return False
            broken = re.compile(self.broken, re.MULTILINE)
            defined = re.compile(self.defined, re.MULTILINE)
            sources = [path.read_text(encoding="utf-8") for path in files]
        except (OSError, UnicodeDecodeError, re.error, ValueError, NotImplementedError):
            return False
        return any(defined.search(source) for source in sources) and not any(
            broken.search(source) for source in sources
        )


def signature(*checks: SignatureCheck | tuple[str, str, str]) -> tuple[SignatureCheck, ...]:
    """A broken_signature from checks or (path, broken, defined) tuples."""
    return tuple(check if isinstance(check, SignatureCheck) else SignatureCheck(*check) for check in checks)


def is_signature_fixed(checks: tuple[SignatureCheck, ...] | None, pack_root: Path) -> bool:
    """Fixed only when there are checks and every one reads fixed.

    No signature (for example a built or minified bundle) never reads fixed: such nodes
    retire by version or marker only. A missing or moved file, a read error, a bad regex
    or a node that is no longer found all count as not fixed.
    """
    return bool(checks) and all(check.is_fixed(pack_root) for check in checks)
