from ...comfy_compat.declarations import CompatNode, CompatPack, Upstream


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
            execute="plot_unless_nested",
        ),
    ],
)
