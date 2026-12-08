import sys
import types

from ComfyCompatibilityNodes.comfy_compat import load_compat_folders

from support import PACKAGE, ROOT, write_pack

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
