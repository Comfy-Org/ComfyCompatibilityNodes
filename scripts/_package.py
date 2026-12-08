"""Import this repo as the ComfyCompatibilityNodes package without running its __init__, which needs ComfyUI."""
import sys
import types
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = "ComfyCompatibilityNodes"

if PACKAGE not in sys.modules:
    package = types.ModuleType(PACKAGE)
    package.__path__ = [str(ROOT)]
    sys.modules[PACKAGE] = package
