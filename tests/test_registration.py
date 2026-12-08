import pytest

from ComfyCompatibilityNodes.comfy_compat import (
    CompatPack,
    Replacement,
    Upstream,
    build_registration,
    compat_extension,
    compat_node,
    frontend_compat_node,
    signature,
)

from support import Original, write_pack

BROKEN = signature(("web/node.js", r"onDrawForeground", r"Original"))
PACK = CompatPack(
    cnr_id="Example-Pack",
    upstream=Upstream(repo="https://example.invalid/example-pack", base_commit="0" * 40),
    fixed_in="2.0",
    nodes=[
        compat_node("Original", "Original (Compat)", display_name="Original (compatible)", issue="NC-01",
                    broken_signature=BROKEN),
        frontend_compat_node("Frontend Only", "Frontend Only (Compat)", issue="NC-13", broken_signature=None),
    ],
)
FORWARD = [
    Replacement("Original", "Original (Compat)", "example-pack", "compatibility"),
    Replacement("Frontend Only", "Frontend Only (Compat)", "example-pack", "compatibility"),
]
SWAP_BACK = Replacement("Original (Compat)", "Original", "comfycompatibilitynodes", "deprecated")


def install(custom_nodes, version="1.9", source="node.onDrawForeground = draw // Original", marker=None):
    path = write_pack(custom_nodes, "example-pack", "example-pack", version)
    if marker is not None:
        with (path / "pyproject.toml").open("a") as file:
            file.write(f"[tool.comfy]\nnodes2_compatible = {marker!r}\n".replace("'", '"'))
    (path / "web").mkdir()
    (path / "web" / "node.js").write_text(source)
    return path


def build(custom_nodes):
    return build_registration(PACK, [custom_nodes], lambda: {"Original": Original})


def test_registers_nothing_without_the_original_pack(custom_nodes):
    registration = build(custom_nodes)
    assert registration.node_class_mappings == {}
    assert registration.replacements == []


def test_offers_the_replacement_while_the_original_is_broken(custom_nodes):
    install(custom_nodes)
    registration = build(custom_nodes)
    assert list(registration.node_class_mappings) == ["Original (Compat)"]
    assert registration.node_display_name_mappings == {"Original (Compat)": "Original (compatible)"}
    assert not getattr(registration.node_class_mappings["Original (Compat)"], "DEPRECATED", False)
    assert registration.replacements == FORWARD


@pytest.mark.parametrize("signal", [
    pytest.param({"version": "2.0"}, id="version-reaches-fixed_in"),
    pytest.param({"marker": ["Original"]}, id="pyproject-marker"),
    pytest.param({"source": "node.draw = () => {} // Original"}, id="broken-code-gone"),
])
def test_offers_the_swap_back_once_any_signal_says_fixed(custom_nodes, signal):
    install(custom_nodes, **signal)
    registration = build(custom_nodes)
    assert registration.node_class_mappings["Original (Compat)"].DEPRECATED is True
    assert SWAP_BACK in registration.replacements
    assert FORWARD[0] not in registration.replacements


def test_each_node_is_gated_on_its_own(custom_nodes):
    install(custom_nodes, marker=["Frontend Only"])
    assert build(custom_nodes).replacements == [FORWARD[0]]


def test_a_node_without_signature_retires_by_version_only(custom_nodes):
    install(custom_nodes, source="")
    assert FORWARD[1] in build(custom_nodes).replacements


def test_upstream_state_is_one_of_the_patch_states():
    with pytest.raises(ValueError):
        Upstream(repo="r", base_commit="c", state="PR open")


def test_entries_are_valid_node_replace_arguments(custom_nodes):
    io = pytest.importorskip("comfy_api.latest._io")
    install(custom_nodes)
    for replacement in build(custom_nodes).replacements:
        io.NodeReplace(**replacement.as_kwargs())


def test_status_reports_each_item_for_the_frontend(custom_nodes):
    pack = CompatPack(
        cnr_id="example-pack",
        upstream=PACK.upstream,
        nodes=PACK.nodes,
        extensions=[compat_extension("Double-click guard", issue="NC-18", broken_signature=BROKEN)],
    )
    assert build_registration(pack, [custom_nodes]).status == {
        "example-pack": {
            "installed": False,
            "version": None,
            "items": {key: {"fixed": False, "active": False}
                      for key in ("Original", "Frontend Only", "Double-click guard")},
        }
    }
    install(custom_nodes, marker=["Double-click guard"])
    status = build_registration(pack, [custom_nodes], lambda: {"Original": Original}).status["example-pack"]
    assert status["installed"] is True and status["version"] == "1.9"
    assert status["items"]["Original"] == {"fixed": False, "active": True}
    assert status["items"]["Double-click guard"] == {"fixed": True, "active": False}
