import contextlib
import contextvars
import importlib
import os
import sys
import types

import pytest

from ComfyCompatibilityNodes.comfy_compat.registration import InstalledPack, Registration, add_pack

from _package import PACKAGE

FOLDER = f"{PACKAGE}.compat.comfyui_tinyterranodes"
PACK = importlib.import_module(FOLDER).PACK
STAND_IN = "ttN advanced xyPlot (Compat)"
PLOT = {"x_plot": {"1": {"label": "20"}}, "y_plot": None}


class AdvancedXYPlot:
    """The pinned ttN_advanced_XYPlot's V1 interface, without the pack's code."""

    RELATIVE_PYTHON_MODULE = "custom_nodes.ComfyUI_tinyterraNodes"

    @classmethod
    def INPUT_TYPES(cls):
        plot = {"default": "", "multiline": True, "pysssss.autocomplete": False}
        return {
            "required": {
                "grid_spacing": ("INT", {"min": 0, "max": 500, "step": 5, "default": 0}),
                "save_individuals": ("BOOLEAN", {"default": False}),
                "flip_xy": ("BOOLEAN", {"default": False}),
                "x_plot": ("STRING", plot),
                "y_plot": ("STRING", plot),
                "z_plot": ("STRING", plot),
                "invert_background": ("BOOLEAN", {"default": False}),
            },
            "hidden": {"my_unique_id": "UNIQUE_ID", "ttNnodeVersion": "1.2.1"},
        }

    RETURN_TYPES = ("ADV_XYPLOT",)
    RETURN_NAMES = ("adv_xyPlot",)
    FUNCTION = "plot"
    CATEGORY = "🌏 tinyterra/xyPlot"
    calls = []

    def plot(self, **inputs):
        AdvancedXYPlot.calls.append(inputs)
        return (PLOT,)


@pytest.fixture
def executing(monkeypatch):
    """ComfyUI's CurrentNodeContext: the real one under COMFYUI_PATH, else a module with the same contract."""
    comfyui = os.environ.get("COMFYUI_PATH")
    if comfyui:
        monkeypatch.syspath_prepend(comfyui)
        return importlib.import_module("comfy_execution.utils").CurrentNodeContext
    current = contextvars.ContextVar("current_executing_context", default=None)

    @contextlib.contextmanager
    def node_context(prompt_id, node_id, list_index=None):
        token = current.set(types.SimpleNamespace(prompt_id=prompt_id, node_id=node_id, list_index=list_index))
        try:
            yield
        finally:
            current.reset(token)

    utils = types.ModuleType("comfy_execution.utils")
    utils.get_executing_context = lambda: current.get(None)
    monkeypatch.setitem(sys.modules, "comfy_execution", types.ModuleType("comfy_execution"))
    monkeypatch.setitem(sys.modules, "comfy_execution.utils", utils)
    return node_context


@pytest.fixture
def stand_in():
    AdvancedXYPlot.calls = []
    registration = Registration()
    installed = InstalledPack(PACK, ("comfyui_tinyterranodes",), f"{FOLDER}.overrides")
    add_pack(registration, installed, lambda: {"ttN advanced xyPlot": AdvancedXYPlot})
    return registration


def inputs(unique_id):
    return {"grid_spacing": 0, "save_individuals": False, "flip_xy": False, "x_plot": "<1:v_label>\n[5:steps='20']",
            "y_plot": "", "z_plot": "", "invert_background": False, "my_unique_id": unique_id}


def run(registration, unique_id):
    node = registration.node_class_mappings[STAND_IN]()
    return getattr(node, node.FUNCTION)(**inputs(unique_id))


def test_the_stand_in_replaces_the_advanced_xy_plot(stand_in):
    assert [(node.original_type, node.compat_type) for node in PACK.nodes] == [("ttN advanced xyPlot", STAND_IN)]
    assert PACK.cnr_id == "comfyui_tinyterranodes"
    assert stand_in.node_display_name_mappings == {STAND_IN: "advanced xyPlot (compatible)"}


def test_inputs_and_outputs_are_the_originals(stand_in):
    compat = stand_in.node_class_mappings[STAND_IN]
    assert compat.INPUT_TYPES() == AdvancedXYPlot.INPUT_TYPES()
    assert (compat.RETURN_TYPES, compat.RETURN_NAMES, compat.CATEGORY) == (
        ("ADV_XYPLOT",), ("adv_xyPlot",), "🌏 tinyterra/xyPlot")


def test_executed_as_itself_it_runs_the_original(stand_in, executing):
    with executing("prompt", "7"):
        assert run(stand_in, "7") == (PLOT,)
    assert AdvancedXYPlot.calls == [inputs("7")]


def test_inside_a_samplers_plotting_run_it_returns_what_ttns_fake_class_returns(stand_in, executing):
    with executing("prompt", "12"):
        assert run(stand_in, "7") == (None,)
    assert AdvancedXYPlot.calls == []


def test_outside_any_execution_it_runs_the_original(stand_in, executing):
    assert run(stand_in, "7") == (PLOT,)
