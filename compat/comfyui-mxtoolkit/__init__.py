from ...comfy_compat import CompatPack, Upstream, compat_node, signature

PACK = CompatPack(
    cnr_id="comfyui-mxtoolkit",
    upstream=Upstream(
        repo="https://github.com/Smirnov75/ComfyUI-mxToolkit",
        base_commit="7f7a0e584f12078a1c589645d866ae96bad0cc35",
    ),
    fixed_in=None,
    nodes=[
        compat_node(
            "mxSlider",
            "mxSlider (Compat)",
            display_name="Slider (mxToolkit, compatible)",
            issue="NC-01 (FRONT-4441): the slider is painted in onDrawForeground, which Nodes 2.0 never calls",
            broken_signature=signature(
                ("js/Slider.js", r"\bonDrawForeground\s*=", r"""nodeData\.name\s*===\s*["']mxSlider["']"""),
            ),
        ),
    ],
)
