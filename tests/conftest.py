import sys
import types
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).parent))

from support import PACKAGE, ROOT  # noqa: E402

# Make the repo importable as a package without running its __init__, which needs ComfyUI.
# Pytest also imports the repo's package under its checkout folder name, so stub that too.
for name in {PACKAGE, ROOT.name}:
    if name not in sys.modules:
        package = types.ModuleType(name)
        package.__path__ = [str(ROOT)]
        sys.modules[name] = package


@pytest.fixture
def custom_nodes(tmp_path):
    root = tmp_path / "custom_nodes"
    root.mkdir()
    return root
