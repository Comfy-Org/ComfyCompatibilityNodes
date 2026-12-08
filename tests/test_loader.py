import os
import sys
import types

import pytest

from ComfyCompatibilityNodes.comfy_compat import find_installed_pack, load_compat_folders

from support import PACKAGE, ROOT, write_pack

PINNED_PACKS = os.environ.get("COMFY_COMPAT_PACKS_DIR")


def test_loads_every_compat_folder(custom_nodes):
    write_pack(custom_nodes, "ComfyUI-mxToolkit", "comfyui-mxtoolkit", "0.9.92")
    registration = load_compat_folders(PACKAGE, ROOT / "compat", [custom_nodes], lambda: {})
    assert "mxSlider (Compat)" in registration.node_class_mappings
    assert any(r.old_node_id == "mxSlider" and r.kind == "compatibility" for r in registration.replacements)


def test_a_broken_folder_is_skipped(tmp_path, custom_nodes):
    package = "BrokenCompatPack"
    (tmp_path / package / "compat" / "broken").mkdir(parents=True)
    (tmp_path / package / "compat" / "broken" / "__init__.py").write_text("raise RuntimeError('boom')\n")
    module = types.ModuleType(package)
    module.__path__ = [str(tmp_path / package)]
    sys.modules[package] = module
    try:
        assert load_compat_folders(package, tmp_path / package / "compat", [custom_nodes]).replacements == []
    finally:
        for name in [n for n in sys.modules if n.startswith(package)]:
            del sys.modules[name]


@pytest.mark.skipif(not PINNED_PACKS, reason="set COMFY_COMPAT_PACKS_DIR to a custom_nodes dir with the original packs")
def test_every_compat_node_matches_its_original_schema(monkeypatch):
    """Load each original pack for real and check each replacement has the same schema."""
    import importlib.util

    fake_nodes = types.ModuleType("nodes")
    fake_nodes.NODE_CLASS_MAPPINGS = {}
    monkeypatch.setitem(sys.modules, "nodes", fake_nodes)
    registration = load_compat_folders(PACKAGE, ROOT / "compat", [PINNED_PACKS], lambda: fake_nodes.NODE_CLASS_MAPPINGS)
    for folder in (ROOT / "compat").iterdir():
        installed = find_installed_pack(folder.name, [PINNED_PACKS])
        init = installed and installed.path / "__init__.py"
        if not init or not init.is_file():
            continue
        spec = importlib.util.spec_from_file_location(f"pinned_{folder.name.replace('-', '_')}", init,
                                                      submodule_search_locations=[str(installed.path)])
        module = importlib.util.module_from_spec(spec)
        sys.modules[spec.name] = module
        spec.loader.exec_module(module)
        fake_nodes.NODE_CLASS_MAPPINGS.update(module.NODE_CLASS_MAPPINGS)
    checked = 0
    for compat_type, compat in registration.node_class_mappings.items():
        original = fake_nodes.NODE_CLASS_MAPPINGS.get(compat.COMPAT_ORIGINAL_TYPE)
        if original is None:
            continue
        assert compat.INPUT_TYPES() == original.INPUT_TYPES(), compat_type
        assert compat.RETURN_TYPES == original.RETURN_TYPES, compat_type
        assert getattr(compat, "RETURN_NAMES", None) == getattr(original, "RETURN_NAMES", None), compat_type
        assert getattr(compat, "OUTPUT_IS_LIST", None) == getattr(original, "OUTPUT_IS_LIST", None), compat_type
        checked += 1
    assert checked > 0
