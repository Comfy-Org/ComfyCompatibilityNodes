"""Shared test helpers."""
import sys
import types
from pathlib import Path

from _package import PACKAGE, ROOT  # importing _package also makes PACKAGE importable


class Original:
    RELATIVE_PYTHON_MODULE = "custom_nodes.Example-Pack"

    @classmethod
    def INPUT_TYPES(cls):
        return {"required": {"value": ("INT", {"default": 1, "min": 0, "max": 10})}}

    RETURN_TYPES = ("INT",)
    RETURN_NAMES = ("X",)
    FUNCTION = "main"
    CATEGORY = "utils/example"

    def main(self, value):
        return (value * 2,)


def write_package(root: Path, name: str, compat_folders: dict[str, str]) -> Path:
    """A throwaway package laid out like this repo, with compat/<folder>/__init__.py holding the given source."""
    for folder, source in compat_folders.items():
        (root / name / "compat" / folder).mkdir(parents=True)
        (root / name / "compat" / folder / "__init__.py").write_text(source)
    package = types.ModuleType(name)
    package.__path__ = [str(root / name)]
    sys.modules[name] = package
    return root / name / "compat"


def forget_package(name: str) -> None:
    for module in [module for module in sys.modules if module == name or module.startswith(f"{name}.")]:
        del sys.modules[module]


def pack_source(cnr_id: str, original: str) -> str:
    return f'''
from ComfyCompatibilityNodes.comfy_compat.declarations import CompatNode, CompatPack, Upstream

PACK = CompatPack(
    cnr_id={cnr_id!r},
    upstream=Upstream(repo="https://example.invalid/{cnr_id}", base_commit="0" * 40),
    nodes=[CompatNode(original_type={original!r}, compat_type="{original} (Compat)", issue="broken")],
)
'''
