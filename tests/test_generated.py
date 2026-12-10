import re

import pytest

from ComfyCompatibilityNodes.comfy_compat.generated import write_generated
from ComfyCompatibilityNodes.comfy_compat.pack_folders import PACK_FOLDERS_FILE, render_pack_folders
from ComfyCompatibilityNodes.comfy_compat.patch_index import PATCHES, load_packs, render_patches
from ComfyCompatibilityNodes.comfy_compat.declarations import PATCH_AUTHOR, PATCH_FILE, CompatNode, CompatPack, Upstream

from _package import PACKAGE, ROOT

PACKS = load_packs(PACKAGE, ROOT / "compat")


def test_patches_index_is_up_to_date():
    assert (ROOT / PATCHES).read_text(encoding="utf-8") == render_patches(PACKS), "run python scripts/generate.py"


def test_pack_folders_map_is_up_to_date():
    assert (ROOT / PACK_FOLDERS_FILE).read_text(encoding="utf-8") == render_pack_folders(PACKS), (
        "run python scripts/generate.py")


def test_generate_writes_the_patch_index_and_the_pack_folders_map(tmp_path):
    (tmp_path / "web").mkdir()
    write_generated(tmp_path, PACKS)
    assert (tmp_path / PATCHES).read_text(encoding="utf-8") == render_patches(PACKS)
    assert (tmp_path / PACK_FOLDERS_FILE).read_text(encoding="utf-8") == render_pack_folders(PACKS)


def test_pack_folders_map_lists_each_packs_folders_cnr_id_first():
    pack = CompatPack(
        cnr_id="comfy-mtb",
        other_folders=["comfy_mtb"],
        upstream=Upstream(repo="https://example.invalid/pack", base_commit="a" * 40),
        nodes=[CompatNode(original_type="A", compat_type="A (Compat)", issue="i")],
    )
    assert '  "comfy-mtb": ["comfy-mtb", "comfy_mtb"],' in render_pack_folders([pack]).splitlines()


def example(state):
    return CompatPack(
        cnr_id="example-pack",
        upstream=Upstream(repo="https://example.invalid/pack", base_commit="a" * 40, state=state),
        nodes=[CompatNode(original_type="A|B", compat_type="A|B (Compat)", issue="first line\nsecond | line")],
    )


def test_a_row_links_the_patch_only_once_it_is_prepared():
    assert render_patches([example(None)]).splitlines()[-1] == (
        "| example-pack | `A\\|B` | first line second \\| line | none "
        "| [`aaaaaaaaaa`](https://example.invalid/pack/commit/" + "a" * 40 + ") | not prepared yet |"
    )
    assert "| [`upstream.patch`](compat/example-pack/upstream.patch) |" in render_patches([example("sent")])
    assert render_patches([example("sent")]).splitlines()[-1].endswith("| sent |")


def test_a_patch_only_pack_gets_one_row():
    pack = CompatPack(
        cnr_id="patch-only",
        upstream=Upstream(repo="https://example.invalid/pack", base_commit="b" * 40, state="prepared"),
        issue="the slot editor opens on double-click",
    )
    assert render_patches([pack]).splitlines()[-1].startswith(
        "| patch-only | none | the slot editor opens on double-click | [`upstream.patch`]"
    )


@pytest.mark.parametrize("pack", PACKS, ids=lambda pack: pack.cnr_id)
def test_prepared_patches_exist_and_name_the_compat_author(pack):
    patch = ROOT / "compat" / pack.cnr_id / PATCH_FILE
    has_patch = patch.is_file() and patch.read_bytes().strip() != b""
    assert has_patch == (pack.upstream.state is not None), "set Upstream.state once upstream.patch is written"
    if has_patch:
        assert patch.read_bytes().splitlines()[1] == f"From: {PATCH_AUTHOR}".encode()


TEMPLATE_FILES = ("__init__.py", "UPSTREAM.md")
PLACEHOLDERS = {
    placeholder
    for name in TEMPLATE_FILES
    for placeholder in re.findall(r"<[^<>\n]+>", (ROOT / "template" / name).read_text(encoding="utf-8"))
}


@pytest.mark.parametrize("pack", PACKS, ids=lambda pack: pack.cnr_id)
def test_folder_documents_its_upstream_fix_with_the_template_filled_in(pack):
    assert PLACEHOLDERS
    texts = [(ROOT / "compat" / pack.cnr_id / name).read_text(encoding="utf-8") for name in TEMPLATE_FILES]
    assert [placeholder for placeholder in sorted(PLACEHOLDERS) if any(placeholder in text for text in texts)] == []

