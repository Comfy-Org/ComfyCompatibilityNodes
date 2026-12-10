import logging
import sys
import types

import pytest

from ComfyCompatibilityNodes.comfy_compat.declarations import CompatNode, CompatPack, Upstream
from ComfyCompatibilityNodes.comfy_compat.registration import (
    InstalledPack,
    Registration,
    add_pack,
    register_replacements,
)

from support import Original, install_fake_comfy_api

UPSTREAM = Upstream(repo="https://example.invalid/example-pack", base_commit="0" * 40)
PACK = CompatPack(
    cnr_id="example-pack",
    upstream=UPSTREAM,
    nodes=[
        CompatNode(original_type="Original", compat_type="Original (Compat)",
                   display_name="Original (compatible)", issue="broken"),
        CompatNode(original_type="Second", compat_type="Second (Compat)", issue="broken"),
    ],
)
OVERRIDES = "example_pack_overrides"
INSTALLED = InstalledPack(PACK, ("example-pack",), OVERRIDES)


def test_each_compat_node_gets_a_delegate_and_its_display_name():
    registration = Registration()
    add_pack(registration, INSTALLED, lambda: {"Original": Original})
    assert list(registration.node_class_mappings) == ["Original (Compat)", "Second (Compat)"]
    assert registration.node_class_mappings["Original (Compat)"].RETURN_TYPES == ("INT",)
    assert registration.node_display_name_mappings == {"Original (Compat)": "Original (compatible)"}
    assert registration.packs == [INSTALLED]


def test_a_compat_type_declared_twice_is_refused_and_nothing_is_added():
    registration = Registration()
    add_pack(registration, INSTALLED, lambda: {})
    other = CompatPack(cnr_id="other-pack", upstream=UPSTREAM, nodes=[
        CompatNode(original_type="Fresh", compat_type="Fresh (Compat)", issue="broken"),
        CompatNode(original_type="Original", compat_type="Original (Compat)", issue="broken"),
    ])
    with pytest.raises(ValueError, match="already declared"):
        add_pack(registration, InstalledPack(other, ("other-pack",), OVERRIDES), lambda: {})
    assert "Fresh (Compat)" not in registration.node_class_mappings
    assert registration.packs == [INSTALLED]


class FakeNodeReplace:
    kinds = {"deprecated", "equivalent", "compatibility"}

    def __init__(self, new_node_id, old_node_id, *, old_pack, kind):
        if kind not in self.kinds:
            raise ValueError(kind)
        self.new_node_id, self.old_node_id, self.old_pack, self.kind = new_node_id, old_node_id, old_pack, kind


@pytest.fixture
def host(monkeypatch):
    registered = []
    refused = set()

    def register(entry):
        if entry.old_node_id in refused:
            raise RuntimeError("refused")
        registered.append((entry.old_node_id, entry.new_node_id, entry.old_pack, entry.kind))

    install_fake_comfy_api(monkeypatch, FakeNodeReplace, register)
    return types.SimpleNamespace(registered=registered, refused=refused)


def test_every_entry_of_every_pack_is_registered_before_the_call_returns(host):
    other = CompatPack(cnr_id="other-pack", upstream=UPSTREAM, nodes=[
        CompatNode(original_type="Third", compat_type="Third (Compat)", issue="broken"),
    ])
    register_replacements([INSTALLED, InstalledPack(other, ("other-pack",), OVERRIDES)])
    assert host.registered == [
        ("Original", "Original (Compat)", "example-pack", "compatibility"),
        ("Second", "Second (Compat)", "example-pack", "compatibility"),
        ("Third", "Third (Compat)", "other-pack", "compatibility"),
    ]


def test_an_original_installed_under_two_folder_names_gets_an_entry_for_each(host):
    register_replacements([InstalledPack(PACK, ("example-pack", "example_pack"), OVERRIDES)])
    assert host.registered == [
        ("Original", "Original (Compat)", "example-pack", "compatibility"),
        ("Second", "Second (Compat)", "example-pack", "compatibility"),
        ("Original", "Original (Compat)", "example_pack", "compatibility"),
        ("Second", "Second (Compat)", "example_pack", "compatibility"),
    ]


def test_a_comfyui_without_the_kind_registers_nothing_and_logs_once(host, monkeypatch, caplog):
    monkeypatch.setattr(FakeNodeReplace, "kinds", {"deprecated", "equivalent"})
    with caplog.at_level(logging.ERROR):
        register_replacements([INSTALLED])
    assert host.registered == []
    assert [record.message for record in caplog.records] == [
        "[ComfyCompatibilityNodes] This ComfyUI cannot register compatibility replacements: ValueError('compatibility')"
    ]
    assert caplog.records[0].exc_info is None


def test_a_comfyui_that_turns_the_kind_into_unknown_registers_nothing_and_logs_once(host, monkeypatch, caplog):
    def falls_back_to_unknown(new_node_id, old_node_id, *, old_pack, kind):
        return types.SimpleNamespace(old_node_id=old_node_id, kind="unknown")

    monkeypatch.setattr(sys.modules["comfy_api.latest"].io, "NodeReplace", falls_back_to_unknown)
    with caplog.at_level(logging.ERROR):
        register_replacements([INSTALLED])
    assert host.registered == []
    assert [record.message for record in caplog.records] == [
        "[ComfyCompatibilityNodes] This ComfyUI cannot register compatibility replacements: "
        "ValueError('it registers the compatibility kind as unknown')"
    ]


def test_a_comfyui_whose_node_replace_has_no_pack_or_kind_registers_nothing_and_logs_once(host, monkeypatch, caplog):
    def node_replace_without_pack_or_kind(new_node_id, old_node_id, old_widget_ids=None, input_mapping=None,
                                          output_mapping=None):
        raise AssertionError("not reached")

    monkeypatch.setattr(sys.modules["comfy_api.latest"].io, "NodeReplace", node_replace_without_pack_or_kind)
    with caplog.at_level(logging.ERROR):
        register_replacements([INSTALLED])
    assert host.registered == []
    assert len(caplog.records) == 1


@pytest.mark.parametrize("missing", [
    pytest.param(("comfy_api.latest", "io"), id="no-io"),
    pytest.param(("comfy_api.latest", "io", "NodeReplace"), id="no-NodeReplace"),
    pytest.param(("comfy_api.latest", "ComfyAPISync"), id="no-ComfyAPISync"),
])
def test_a_comfyui_without_the_replacement_api_registers_nothing_and_logs_once(host, monkeypatch, caplog, missing):
    module, *path, name = missing
    owner = sys.modules[module]
    for attribute in path:
        owner = getattr(owner, attribute)
    monkeypatch.delattr(owner, name)
    with caplog.at_level(logging.ERROR):
        register_replacements([INSTALLED])
    assert host.registered == []
    assert len(caplog.records) == 1


def test_a_failing_replacement_api_registers_nothing_and_logs_once(host, monkeypatch, caplog):
    def unavailable():
        raise RuntimeError("no event loop")

    monkeypatch.setattr(sys.modules["comfy_api.latest"], "ComfyAPISync", unavailable)
    with caplog.at_level(logging.ERROR):
        register_replacements([INSTALLED])
    assert host.registered == []
    assert len(caplog.records) == 1


def test_a_comfyui_without_the_api_logs_nothing_when_no_stand_in_is_installed(monkeypatch, caplog):
    monkeypatch.setitem(sys.modules, "comfy_api.latest", None)
    patch_only = CompatPack(cnr_id="patch-only", upstream=UPSTREAM, issue="broken")
    with caplog.at_level(logging.ERROR):
        register_replacements([InstalledPack(patch_only, ("patch-only",), OVERRIDES)])
    assert caplog.records == []


def test_a_refused_entry_is_logged_and_the_rest_are_registered(host, caplog):
    host.refused.add("Original")
    with caplog.at_level(logging.ERROR):
        register_replacements([INSTALLED])
    assert host.registered == [("Second", "Second (Compat)", "example-pack", "compatibility")]
    assert [record.message for record in caplog.records] == [
        "[ComfyCompatibilityNodes] Could not register the replacement for Original"
    ]
    assert "RuntimeError: refused" in caplog.text
