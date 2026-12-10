import copy

import pytest

from ComfyCompatibilityNodes.comfy_compat.delegate import V1_NODE_ATTRIBUTES, make_delegate_class
from ComfyCompatibilityNodes.comfy_compat.loader import load_registration
from ComfyCompatibilityNodes.comfy_compat.patch_index import load_packs

from _package import PACKAGE, ROOT

PACK = next(pack for pack in load_packs(PACKAGE, ROOT / "compat") if pack.cnr_id == "comfy-mtb")
STAND_INS = [node.compat_type for node in PACK.nodes]

MTB_INPUT_TYPES = {
    "Text To Image (mtb)": {
        "required": {
            "text": ("STRING", {"default": "Hello world!"}),
            "font": (["Arial.ttf"],),
            "color": ("COLOR", {"default": "black", "widgetType": "MTB_COLOR"}),
            "background": ("COLOR", {"default": "white", "widgetType": "MTB_COLOR"}),
            "h_align": (("left", "center", "right"), {"default": "left"}),
        },
        "optional": {"whisper_chunks": ("WHISPER_CHUNKS",)},
    },
    "Batch Shape (mtb)": {
        "required": {
            "count": ("INT", {"default": 1}),
            "shape": (["Box", "Circle", "Diamond", "Tube"], {"default": "Circle"}),
            "color": ("COLOR", {"default": "#ffffff", "widgetType": "MTB_COLOR"}),
            "bg_color": ("COLOR", {"default": "#000000", "widgetType": "MTB_COLOR"}),
            "shade_color": ("COLOR", {"default": "#000000", "widgetType": "MTB_COLOR"}),
            "thickness": ("INT", {"default": 5}),
        },
    },
    "Mask To Image (mtb)": {
        "required": {
            "mask": ("MASK",),
            "color": ("COLOR", {"widgetType": "MTB_COLOR"}),
            "background": ("COLOR", {"default": "#000000", "widgetType": "MTB_COLOR"}),
        },
        "optional": {"invert": ("BOOLEAN", {"default": False})},
    },
}


def original_class(type_name):
    schema = MTB_INPUT_TYPES[type_name]

    class Original:
        RELATIVE_PYTHON_MODULE = "custom_nodes.comfy_mtb"
        RETURN_TYPES = ("IMAGE",)
        RETURN_NAMES = ("image",)
        FUNCTION = "render"
        CATEGORY = "mtb/generate"
        DESCRIPTION = type_name

        @classmethod
        def INPUT_TYPES(cls):
            return schema

        def render(self, **kwargs):
            return (sorted(kwargs),)

    return Original


def without_colour_widget_type(input_types):
    expected = copy.deepcopy(input_types)
    for inputs in expected.values():
        for spec in inputs.values():
            if spec[0] == "COLOR":
                del spec[1]["widgetType"]
    return expected


@pytest.mark.parametrize("node", PACK.nodes, ids=lambda node: node.original_type)
def test_a_stand_in_has_the_original_inputs_without_mtb_colour_widget_type_and_nothing_else_differs(node):
    original = original_class(node.original_type)
    before = copy.deepcopy(original.INPUT_TYPES())
    overrides = f"{PACKAGE}.compat.comfy-mtb.overrides"
    compat = make_delegate_class(PACK.folders, node, lambda: {node.original_type: original}, overrides)

    assert node.core_widgets
    assert compat.INPUT_TYPES() == without_colour_widget_type(before)
    assert compat().INPUT_TYPES() == without_colour_widget_type(before)
    assert original.INPUT_TYPES() == before
    for name in V1_NODE_ATTRIBUTES:
        if name != "INPUT_TYPES":
            assert getattr(compat, name, None) == getattr(original, name, None), name
    assert getattr(compat(), compat.FUNCTION)(color="#ffffff") == (["color"],)


def test_every_declared_original_has_a_test_schema():
    assert sorted(node.original_type for node in PACK.nodes) == sorted(MTB_INPUT_TYPES)


def test_the_stand_ins_load_when_mtb_is_cloned_as_comfy_mtb(tmp_path):
    (tmp_path / "custom_nodes" / "comfy_mtb").mkdir(parents=True)
    registration = load_registration(PACKAGE, ROOT / "compat", [tmp_path / "custom_nodes"])
    [installed] = [installed for installed in registration.packs if installed.pack.cnr_id == "comfy-mtb"]
    assert installed.folders == ("comfy_mtb",)
    assert [name for name in registration.node_class_mappings if name in STAND_INS] == STAND_INS
