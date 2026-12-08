import pytest

from ComfyCompatibilityNodes.comfy_compat.versions import find_installed_pack, is_fixed

from support import write_pack


def test_finds_pack_by_pyproject_name_before_folder_name(custom_nodes):
    write_pack(custom_nodes, "comfyui-mxtoolkit", "something-else", "1.0")
    cloned = write_pack(custom_nodes, "ComfyUI-mxToolkit-fork", "ComfyUI-mxToolkit", "0.9.92")
    found = find_installed_pack("comfyui-mxtoolkit", [custom_nodes])
    assert (found.path, found.version) == (cloned, "0.9.92")


def test_finds_pack_by_folder_name_without_pyproject(custom_nodes):
    path = write_pack(custom_nodes, "RGThree-Comfy")
    found = find_installed_pack("rgthree-comfy", [custom_nodes])
    assert (found.path, found.version) == (path, None)


def test_ignores_disabled_and_missing_packs(custom_nodes):
    write_pack(custom_nodes, "comfyui-mxtoolkit.disabled", "comfyui-mxtoolkit", "1.0")
    assert find_installed_pack("comfyui-mxtoolkit", [custom_nodes, custom_nodes / "absent"]) is None


@pytest.mark.parametrize("installed, fixed_in, expected", [
    ("0.9.92", None, False),
    (None, "1.0", False),
    ("0.9.92", "0.9.93", False),
    ("0.9.93", "0.9.93", True),
    ("1.0", "1.0.0", True),
    ("v1.2.0", "1.1", True),
    ("1.10", "1.9", True),
    ("nightly", "1.0", False),
])
def test_is_fixed(installed, fixed_in, expected):
    assert is_fixed(installed, fixed_in) is expected
