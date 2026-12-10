import pytest

from ComfyCompatibilityNodes.comfy_compat.loader import compat_folders, load_pack, load_registration
from ComfyCompatibilityNodes.comfy_compat.patch_index import load_packs

from support import forget_package, pack_source, write_package


KEPT = "good-pack"


@pytest.fixture
def scratch_package(tmp_path):
    yield lambda folders: write_package(tmp_path, "ScratchCompatPack", folders)
    forget_package("ScratchCompatPack")


def make_dirs(root, *names):
    for name in names:
        (root / name).mkdir(parents=True)
    return root


def test_only_packs_whose_original_is_installed_are_registered(tmp_path, scratch_package):
    compat = scratch_package({KEPT: pack_source(KEPT, "Kept"),
                              "absent-pack": pack_source("absent-pack", "Dropped")})
    custom_nodes = make_dirs(tmp_path / "custom_nodes", "Good-Pack")
    registration = load_registration("ScratchCompatPack", compat, [tmp_path / "missing", custom_nodes])
    assert [installed.pack.cnr_id for installed in registration.packs] == [KEPT]
    assert list(registration.node_class_mappings) == ["Kept (Compat)"]


def test_a_disabled_or_single_file_original_is_not_installed(tmp_path, scratch_package):
    compat = scratch_package({KEPT: pack_source(KEPT, "Kept")})
    custom_nodes = make_dirs(tmp_path / "custom_nodes", "Good-Pack.disabled", ".disabled/good-pack")
    (custom_nodes / "good-pack.py").write_text("")
    assert load_registration("ScratchCompatPack", compat, [custom_nodes]).packs == []


def test_a_broken_folder_is_logged_and_skipped_whether_or_not_its_original_is_installed(
    tmp_path, scratch_package, caplog
):
    compat = scratch_package({"broken-pack": "raise RuntimeError('boom')\n",
                              "absent-pack": "raise RuntimeError('imported')\n",
                              KEPT: pack_source(KEPT, "Kept")})
    custom_nodes = make_dirs(tmp_path / "custom_nodes", "broken-pack", "good-pack")
    registration = load_registration("ScratchCompatPack", compat, [custom_nodes])
    assert [installed.pack.cnr_id for installed in registration.packs] == [KEPT]
    assert "Skipping compat/broken-pack" in caplog.text and "RuntimeError: boom" in caplog.text
    assert "Skipping compat/absent-pack" in caplog.text and "RuntimeError: imported" in caplog.text


@pytest.mark.parametrize("installed, found", [
    pytest.param(["Comfy_MTB"], ("comfy_mtb",), id="cloned-under-its-repo-name"),
    pytest.param(["comfy-mtb"], ("comfy-mtb",), id="installed-under-its-registry-id"),
    pytest.param(["comfy_mtb", "comfy-mtb"], ("comfy-mtb", "comfy_mtb"), id="installed-under-both"),
])
def test_an_original_is_found_under_any_of_its_folder_names(tmp_path, scratch_package, installed, found):
    compat = scratch_package({"comfy-mtb": pack_source("comfy-mtb", "Color", other_folders=("comfy_mtb",))})
    custom_nodes = make_dirs(tmp_path / "custom_nodes", *installed)
    registration = load_registration("ScratchCompatPack", compat, [custom_nodes])
    assert [installed.folders for installed in registration.packs] == [found]
    assert list(registration.node_class_mappings) == ["Color (Compat)"]


def test_a_pack_installed_under_none_of_its_folder_names_registers_nothing(tmp_path, scratch_package):
    compat = scratch_package({"comfy-mtb": pack_source("comfy-mtb", "Color", other_folders=("comfy_mtb",))})
    custom_nodes = make_dirs(tmp_path / "custom_nodes", "comfy-mtb-fork", "comfy_mtb.disabled")
    assert load_registration("ScratchCompatPack", compat, [custom_nodes]).packs == []


@pytest.mark.parametrize("folder, source", [
    pytest.param("example-pack", "PACK = None\n", id="not-a-CompatPack"),
    pytest.param("example-pack", pack_source("another-pack", "Node"), id="cnr_id-differs-from-folder"),
    pytest.param("Example-Pack", pack_source("example-pack", "Node"), id="folder-not-lowercase"),
])
def test_a_folder_must_declare_its_own_pack(scratch_package, folder, source):
    compat = scratch_package({folder: source})
    with pytest.raises(ValueError, match="must be named for"):
        load_pack("ScratchCompatPack", compat / folder)


def test_only_folders_with_an_init_are_compat_folders(tmp_path, scratch_package):
    compat = scratch_package({KEPT: pack_source(KEPT, "Kept")})
    make_dirs(compat, "__pycache__", "notes")
    (compat / "README.md").write_text("")
    assert [folder.name for folder in compat_folders(compat)] == [KEPT]


def test_the_patch_index_raises_on_a_broken_folder(scratch_package):
    compat = scratch_package({"broken-pack": "raise RuntimeError('boom')\n", KEPT: pack_source(KEPT, "Kept")})
    with pytest.raises(RuntimeError, match="boom"):
        load_packs("ScratchCompatPack", compat)
