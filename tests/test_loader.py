import pytest

from ComfyCompatibilityNodes.comfy_compat.loader import installed_pack_ids, load_pack, load_registration

from support import PACKAGE, ROOT, forget_package, pack_source, write_package


KEPT = "good-pack"


@pytest.fixture
def scratch_package(tmp_path):
    yield lambda folders: write_package(tmp_path, "ScratchCompatPack", folders)
    forget_package("ScratchCompatPack")


def make_dirs(root, *names):
    for name in names:
        (root / name).mkdir(parents=True)
    return root


def test_installed_packs_are_lowercased_enabled_folders(tmp_path):
    first = make_dirs(tmp_path / "a", "ComfyUI-mxToolkit", "Old-Pack.disabled", ".git", "__pycache__")
    (first / "loose_node.py").write_text("")
    second = make_dirs(tmp_path / "b", "Other_Pack")
    assert installed_pack_ids([first, second, tmp_path / "missing"]) == {"comfyui-mxtoolkit", "other_pack"}


def test_only_packs_whose_original_is_installed_are_registered(tmp_path, scratch_package):
    compat = scratch_package({KEPT: pack_source(KEPT, "Kept"),
                              "absent-pack": pack_source("absent-pack", "Dropped")})
    custom_nodes = make_dirs(tmp_path / "custom_nodes", "Good-Pack")
    registration = load_registration("ScratchCompatPack", compat, [custom_nodes], lambda: {})
    assert [pack.cnr_id for pack in registration.packs] == [KEPT]
    assert list(registration.node_class_mappings) == ["Kept (Compat)"]


def test_a_broken_folder_is_logged_and_skipped(tmp_path, scratch_package, caplog):
    compat = scratch_package({"broken-pack": "raise RuntimeError('boom')\n",
                              KEPT: pack_source(KEPT, "Kept")})
    custom_nodes = make_dirs(tmp_path / "custom_nodes", "broken-pack", "good-pack")
    registration = load_registration("ScratchCompatPack", compat, [custom_nodes], lambda: {})
    assert [pack.cnr_id for pack in registration.packs] == [KEPT]
    assert "Skipping compat/broken-pack" in caplog.text


@pytest.mark.parametrize("source", [
    pytest.param("PACK = None\n", id="not-a-CompatPack"),
    pytest.param(pack_source("another-pack", "Node"), id="cnr_id-differs-from-folder"),
])
def test_a_folder_must_declare_its_own_pack(scratch_package, source):
    compat = scratch_package({"example-pack": source})
    with pytest.raises(ValueError, match="must define PACK"):
        load_pack("ScratchCompatPack", compat / "example-pack")


def test_the_shipped_compat_folders_load(tmp_path):
    custom_nodes = make_dirs(tmp_path / "custom_nodes", "ComfyUI-mxToolkit")
    registration = load_registration(PACKAGE, ROOT / "compat", [custom_nodes], lambda: {})
    assert "mxSlider (Compat)" in registration.node_class_mappings
    assert "comfyui-mxtoolkit" in [pack.cnr_id for pack in registration.packs]
