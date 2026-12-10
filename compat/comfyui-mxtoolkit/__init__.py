from ...comfy_compat.declarations import CompatNode, CompatPack, Upstream

PACK = CompatPack(
    cnr_id="comfyui-mxtoolkit",
    upstream=Upstream(
        repo="https://github.com/Smirnov75/ComfyUI-mxToolkit",
        base_commit="7f7a0e584f12078a1c589645d866ae96bad0cc35",
        state="prepared",
    ),
    nodes=[
        CompatNode(
            original_type="mxSeed",
            compat_type="mxSeed (Compat)",
            display_name="Seed (mxToolkit, compatible)",
            issue=(
                "The new-seed button is drawn in the title bar in onDrawForeground, so Nodes 2.0, which renders the "
                "header in DOM, never shows it."
            ),
        ),
        CompatNode(
            original_type="mxStop",
            compat_type="mxStop (Compat)",
            display_name="Stop (mxToolkit, compatible)",
            issue=(
                "The queue button is drawn in the title bar in onDrawForeground, so Nodes 2.0, which renders the "
                "header in DOM, never shows it."
            ),
        ),
    ],
)
