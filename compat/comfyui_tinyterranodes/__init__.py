from ...comfy_compat.declarations import CompatNode, CompatPack, Upstream


def plot_unless_nested(original, **inputs):
    """ttN's plotting executor runs "ttN advanced xyPlot" as a fake class that returns (None,), from inside the
    sampler's own execution. When another node is the one executing, the stand-in returns the same."""
    from comfy_execution.utils import get_executing_context

    context = get_executing_context()
    if context is not None and context.node_id != str(inputs.get("my_unique_id")):
        return (None,)
    return getattr(original, original.FUNCTION)(**inputs)


PACK = CompatPack(
    cnr_id="comfyui_tinyterranodes",
    upstream=Upstream(
        repo="https://github.com/TinyTerra/ComfyUI_tinyterraNodes",
        base_commit="15411635b1d49794372e730091654521e3155dce",
        state="prepared",
    ),
    nodes=[
        CompatNode(
            original_type="ttN advanced xyPlot",
            compat_type="ttN advanced xyPlot (Compat)",
            display_name="advanced xyPlot (compatible)",
            issue=(
                "FRONT-5123: the plot boxes' completion menu listens on widget.inputEl, which is not the textarea "
                "Nodes 2.0 shows, so clicking or typing in a plot box opens nothing"
            ),
            run=plot_unless_nested,
        ),
    ],
)
