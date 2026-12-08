from ...comfy_compat import CompatPack, compat_node

PACK = CompatPack(
    cnr_id="comfyui-mxtoolkit",
    fixed_in=None,
    nodes=[
        compat_node("mxSlider", "mxSlider (Compat)", display_name="Slider (mxToolkit, compatible)"),
    ],
)
