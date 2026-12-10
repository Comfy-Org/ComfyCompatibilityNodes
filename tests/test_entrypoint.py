import importlib.util
import sys
import types

import pytest

from ComfyCompatibilityNodes.comfy_compat.patch_index import load_packs

from _package import PACKAGE, ROOT
from support import Original, forget_package, install_fake_comfy_api

ENTRY = "/opt/ComfyUI_x_v2/custom_nodes/ComfyCompatibilityNodes"


class MxSlider(Original):
    RELATIVE_PYTHON_MODULE = "custom_nodes.ComfyUI-mxToolkit"


@pytest.fixture
def load_entrypoint(tmp_path, monkeypatch):
    registered = []
    install_fake_comfy_api(
        monkeypatch,
        lambda new, old, *, old_pack, kind: types.SimpleNamespace(
            new_node_id=new, old_node_id=old, old_pack=old_pack, kind=kind),
        lambda entry: registered.append((entry.old_node_id, entry.new_node_id, entry.old_pack, entry.kind)),
    )
    custom_nodes = tmp_path / "custom_nodes"
    custom_nodes.mkdir()
    monkeypatch.chdir(tmp_path)
    monkeypatch.setitem(sys.modules, "folder_paths",
                        types.SimpleNamespace(get_folder_paths={"custom_nodes": [str(custom_nodes)]}.__getitem__))
    monkeypatch.setitem(sys.modules, "nodes", types.SimpleNamespace(NODE_CLASS_MAPPINGS={"mxSlider": MxSlider}))

    def load(*installed):
        for name in installed:
            (custom_nodes / name).mkdir()
        spec = importlib.util.spec_from_file_location(
            ENTRY, ROOT / "__init__.py", submodule_search_locations=[str(ROOT)]
        )
        module = importlib.util.module_from_spec(spec)
        sys.modules[ENTRY] = module
        spec.loader.exec_module(module)
        return module, registered

    yield load
    forget_package(ENTRY)


def test_comfyui_gets_the_compat_nodes_and_their_offers_for_installed_packs(load_entrypoint):
    module, registered = load_entrypoint("ComfyUI-mxToolkit")
    assert module.NODE_CLASS_MAPPINGS["mxSlider (Compat)"].RETURN_TYPES == MxSlider.RETURN_TYPES
    assert module.NODE_DISPLAY_NAME_MAPPINGS["mxSlider (Compat)"] == "Slider (mxToolkit, compatible)"
    assert ("mxSlider", "mxSlider (Compat)", "comfyui-mxtoolkit", "compatibility") in registered


def test_nothing_is_registered_when_no_original_pack_is_installed(load_entrypoint):
    module, registered = load_entrypoint()
    assert module.NODE_CLASS_MAPPINGS == {}
    assert registered == []


def test_every_compat_folder_loads_under_comfyuis_module_name(load_entrypoint):
    packs = load_packs(PACKAGE, ROOT / "compat")
    module, _ = load_entrypoint(*(pack.cnr_id for pack in packs))
    assert sorted(module.NODE_CLASS_MAPPINGS) == sorted(node.compat_type for pack in packs for node in pack.nodes)


def test_the_web_folder_is_declared_even_when_no_original_pack_is_installed(load_entrypoint):
    module, _ = load_entrypoint()
    assert (ROOT / module.WEB_DIRECTORY / "compatExtension.js").is_file()
