from ...comfy_compat import CompatPack, Upstream, compat_node

PACK = CompatPack(
    cnr_id="comfyui_ttp_toolset",
    upstream=Upstream(
        repo="https://github.com/TTPlanetPig/Comfyui_TTP_Toolset",
        base_commit="c8889e40e90e293226cc6810c7d27b9c17300da6",
        state="prepared",
    ),
    nodes=[
        compat_node(
            "TTP_Smart_Tile_Interactive_Crop_Experimental",
            "TTP_Smart_Tile_Interactive_Crop_Experimental (Compat)",
            display_name="TTP Smart Tile Interactive Crop (compatible)",
            issue="NC-14 (FRONT-5122): the tile editor's row height comes from widget.computeSize overrides, which Nodes 2.0 ignores, so the editor is drawn too high, covers the auto-detect widgets and runs past the node",
            broken_signature=None,
        ),
    ],
)
