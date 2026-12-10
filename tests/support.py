"""Shared test helpers."""
import sys
import types
from pathlib import Path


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


class _ClassProperty:
    def __init__(self, f):
        self.f = f

    def __get__(self, instance, owner):
        return self.f(owner)


def install_fake_comfy_api(monkeypatch, node_replace, register) -> None:
    """comfy_api with only what the pack reaches: io.NodeReplace, ComfyAPISync().node_replacement.register, and the
    io.ComfyNode and internal.classproperty that building a V3 stand-in's class needs."""

    class ComfyAPISync:
        node_replacement = types.SimpleNamespace(register=register)

    latest = types.ModuleType("comfy_api.latest")
    latest.ComfyAPISync = ComfyAPISync
    latest.io = types.SimpleNamespace(NodeReplace=node_replace, ComfyNode=type("ComfyNode", (), {}))
    internal = types.ModuleType("comfy_api.internal")
    internal.classproperty = _ClassProperty
    monkeypatch.setitem(sys.modules, "comfy_api", types.ModuleType("comfy_api"))
    monkeypatch.setitem(sys.modules, "comfy_api.internal", internal)
    monkeypatch.setitem(sys.modules, "comfy_api.latest", latest)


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


def pack_source(cnr_id: str, original: str, other_folders: tuple[str, ...] = ()) -> str:
    return f'''
from ComfyCompatibilityNodes.comfy_compat.declarations import CompatNode, CompatPack, Upstream

PACK = CompatPack(
    cnr_id={cnr_id!r},
    upstream=Upstream(repo="https://example.invalid/{cnr_id}", base_commit="0" * 40),
    nodes=[CompatNode(original_type={original!r}, compat_type="{original} (Compat)", issue="broken")],
    other_folders={other_folders!r},
)
'''
