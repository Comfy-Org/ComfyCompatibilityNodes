from ...comfy_compat.declarations import CompatNode, CompatPack, Upstream

PACK = CompatPack(
    cnr_id="comfyui-mxtoolkit",
    upstream=Upstream(
        repo="https://github.com/Smirnov75/ComfyUI-mxToolkit",
        base_commit="7f7a0e584f12078a1c589645d866ae96bad0cc35",
    ),
    nodes=[
        CompatNode(
            original_type="mxSlider",
            compat_type="mxSlider (Compat)",
            display_name="Slider (mxToolkit, compatible)",
            issue="The slider is painted in onDrawForeground, which Nodes 2.0 never calls, so no slider is shown.",
        ),
    ],
)
