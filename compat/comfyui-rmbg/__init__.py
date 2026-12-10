from ...comfy_compat.declarations import CompatNode, CompatPack, Upstream

PACK = CompatPack(
    cnr_id="comfyui-rmbg",
    upstream=Upstream(
        repo="https://github.com/1038lab/ComfyUI-RMBG",
        base_commit="4d738d23aef4dbdd2951fa0fc1d454dcef19ca61",
        state="prepared",
    ),
    nodes=[
        CompatNode(
            original_type="AILab_Canvas",
            compat_type="AILab_Canvas (Compat)",
            display_name="Canvas (RMBG) (compatible)",
            issue=(
                "Canvas sizes itself from the panel's y position recorded while the classic canvas draws it, "
                "which Nodes 2.0 never does; its fallback estimate counts the hidden widgets' input slots, "
                "so the node is about 136 px taller than its rows on Nodes 2.0"
            ),
        ),
    ],
)
