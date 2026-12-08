import pytest

from ComfyCompatibilityNodes.comfy_compat import PATCH_AUTHOR
from ComfyCompatibilityNodes.comfy_compat.catalog import (
    MANIFEST,
    PATCHES,
    load_packs,
    read_upstream_status,
    render_manifest,
    render_patches,
)

from support import PACKAGE, ROOT

PACKS = load_packs(PACKAGE, ROOT / "compat")


def test_manifest_is_up_to_date():
    assert (ROOT / MANIFEST).read_text() == render_manifest(PACKS), "run python scripts/generate.py"


def test_patches_index_is_up_to_date():
    assert (ROOT / PATCHES).read_text() == render_patches(PACKS, read_upstream_status(ROOT)), \
        "run python scripts/generate.py"


@pytest.mark.parametrize("pack", PACKS, ids=lambda pack: pack.cnr_id)
def test_prepared_patches_exist_and_name_the_compat_author(pack):
    patch = ROOT / "compat" / pack.cnr_id / pack.upstream.patch
    has_patch = patch.is_file() and patch.read_text().strip() != ""
    assert has_patch == (pack.upstream.state is not None), "set Upstream.state once upstream.patch is written"
    if has_patch:
        assert f"From: {PATCH_AUTHOR}" in patch.read_text()


@pytest.mark.parametrize("pack", PACKS, ids=lambda pack: pack.cnr_id)
def test_folder_documents_its_upstream_fix(pack):
    assert (ROOT / "compat" / pack.cnr_id / "UPSTREAM.md").is_file()
