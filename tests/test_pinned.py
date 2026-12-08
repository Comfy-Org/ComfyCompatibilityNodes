"""Checks against the real original packs at their pinned commits (scripts/fetch_pinned.py).

Set COMFY_COMPAT_PACKS_DIR to a custom_nodes-style directory holding them. CI sets
COMFY_COMPAT_REQUIRE_PINNED so a missing original fails instead of skipping.
"""
import importlib.util
import os
import shutil
import subprocess
import sys
import types
from pathlib import Path

import pytest

from ComfyCompatibilityNodes.comfy_compat import find_installed_pack, is_signature_fixed, load_compat_folders
from ComfyCompatibilityNodes.comfy_compat.catalog import load_packs

from support import PACKAGE, ROOT

PINNED = os.environ.get("COMFY_COMPAT_PACKS_DIR")
REQUIRED = os.environ.get("COMFY_COMPAT_REQUIRE_PINNED") == "1"
pytestmark = pytest.mark.skipif(not PINNED and not REQUIRED, reason="set COMFY_COMPAT_PACKS_DIR to the pinned originals")

PACKS = load_packs(PACKAGE, ROOT / "compat")
NODES = [(pack, node) for pack in PACKS for node in pack.nodes]


def pinned_original(pack):
    installed = find_installed_pack(pack.cnr_id, [PINNED or ""])
    if installed is None:
        pytest.fail(f"{pack.cnr_id} is not in COMFY_COMPAT_PACKS_DIR={PINNED}")
    return installed.path


@pytest.mark.parametrize("pack, node", NODES, ids=lambda value: getattr(value, "original_type", ""))
def test_signature_reads_broken_on_the_pinned_original(pack, node):
    if node.broken_signature is None:
        pytest.skip("no broken_signature: retires by version or marker only")
    assert is_signature_fixed(node.broken_signature, pinned_original(pack)) is False


@pytest.mark.parametrize("pack, node", NODES, ids=lambda value: getattr(value, "original_type", ""))
def test_signature_reads_fixed_with_the_upstream_patch(pack, node, tmp_path):
    if node.broken_signature is None:
        pytest.skip("no broken_signature: retires by version or marker only")
    if pack.upstream.state is None:
        pytest.skip("upstream.patch not prepared yet")
    patched = tmp_path / "pack"
    shutil.copytree(pinned_original(pack), patched, ignore=shutil.ignore_patterns(".git"))
    patch = ROOT / "compat" / pack.cnr_id / pack.upstream.patch
    subprocess.run(["git", "apply", str(patch)], cwd=patched, check=True)
    assert is_signature_fixed(node.broken_signature, patched) is True


def test_every_compat_node_matches_its_original_schema(monkeypatch):
    fake_nodes = types.ModuleType("nodes")
    fake_nodes.NODE_CLASS_MAPPINGS = {}
    monkeypatch.setitem(sys.modules, "nodes", fake_nodes)
    for pack in PACKS:
        if not any(node.python for node in pack.nodes):
            continue
        path = pinned_original(pack)
        spec = importlib.util.spec_from_file_location(
            f"pinned_{pack.cnr_id.replace('-', '_')}", path / "__init__.py", submodule_search_locations=[str(path)]
        )
        module = importlib.util.module_from_spec(spec)
        monkeypatch.setitem(sys.modules, spec.name, module)
        spec.loader.exec_module(module)
        fake_nodes.NODE_CLASS_MAPPINGS.update(module.NODE_CLASS_MAPPINGS)
    registration = load_compat_folders(PACKAGE, ROOT / "compat", [PINNED], lambda: fake_nodes.NODE_CLASS_MAPPINGS)
    for compat_type, compat in registration.node_class_mappings.items():
        original = fake_nodes.NODE_CLASS_MAPPINGS[compat.COMPAT_ORIGINAL_TYPE]
        for name in ("RETURN_TYPES", "RETURN_NAMES", "OUTPUT_IS_LIST", "INPUT_IS_LIST", "FUNCTION", "OUTPUT_NODE"):
            assert getattr(compat, name, None) == getattr(original, name, None), (compat_type, name)
        assert compat.INPUT_TYPES() == original.INPUT_TYPES(), compat_type
