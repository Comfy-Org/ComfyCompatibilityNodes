import pytest

from ComfyCompatibilityNodes.comfy_compat import (
    CompatPack,
    Replacement,
    build_registration,
    compat_node,
    frontend_compat_node,
)

from support import Original, write_pack



MAPPINGS = {"Original": Original}
PACK = CompatPack(
    cnr_id="Example-Pack",
    fixed_in="2.0",
    nodes=[
        compat_node("Original", "Original (Compat)", display_name="Original (compatible)"),
        frontend_compat_node("Frontend Only", "Frontend Only (Compat)"),
    ],
)


def build(custom_nodes):
    return build_registration(PACK, [custom_nodes], lambda: MAPPINGS)


def test_registers_nothing_without_the_original_pack(custom_nodes):
    registration = build(custom_nodes)
    assert registration.node_class_mappings == {}
    assert registration.replacements == []


def test_offers_the_replacement_until_the_fix_ships(custom_nodes):
    write_pack(custom_nodes, "example-pack", "example-pack", "1.9")
    registration = build(custom_nodes)
    assert list(registration.node_class_mappings) == ["Original (Compat)"]
    assert registration.node_display_name_mappings == {"Original (Compat)": "Original (compatible)"}
    assert not getattr(registration.node_class_mappings["Original (Compat)"], "DEPRECATED", False)
    assert registration.replacements == [
        Replacement("Original", "Original (Compat)", "example-pack", "compatibility"),
        Replacement("Frontend Only", "Frontend Only (Compat)", "example-pack", "compatibility"),
    ]


def test_offers_the_swap_back_once_the_fix_ships(custom_nodes):
    write_pack(custom_nodes, "example-pack", "example-pack", "2.0")
    registration = build(custom_nodes)
    compat = registration.node_class_mappings["Original (Compat)"]
    assert compat.DEPRECATED is True
    assert registration.replacements == [
        Replacement("Original (Compat)", "Original", "comfycompatibilitynodes", "deprecated"),
    ]


def test_entries_are_valid_node_replace_arguments(custom_nodes):
    io = pytest.importorskip("comfy_api.latest._io")
    write_pack(custom_nodes, "example-pack", "example-pack", "1.0")
    for replacement in build(custom_nodes).replacements:
        io.NodeReplace(**replacement.as_kwargs())
