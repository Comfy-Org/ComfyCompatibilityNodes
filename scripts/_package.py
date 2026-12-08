"""Where this repo is, and how to import it as the ComfyCompatibilityNodes package outside ComfyUI."""
import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = "ComfyCompatibilityNodes"


def import_repo() -> None:
    """Make the repo importable as PACKAGE without running its __init__, which needs ComfyUI."""
    if PACKAGE not in sys.modules:
        package = types.ModuleType(PACKAGE)
        package.__path__ = [str(ROOT)]
        sys.modules[PACKAGE] = package
