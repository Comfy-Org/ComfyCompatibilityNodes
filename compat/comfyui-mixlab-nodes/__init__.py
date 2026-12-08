from ...comfy_compat import CompatPack, Upstream, compat_node

PACK = CompatPack(
    cnr_id="comfyui-mixlab-nodes",
    upstream=Upstream(
        repo="https://github.com/shadowcz007/comfyui-mixlab-nodes",
        base_commit="e8c9ff55c78da92ed8dc06c3943d7a149f7111a3",
        state="prepared",
    ),
    nodes=[
        compat_node(
            "GridInput",
            "GridInput (Compat)",
            display_name="Grid Input ♾️Mixlab (compatible)",
            issue="NC-11 (FRONT-5117): the Add Box, Set Box and Upload JSON buttons are a page overlay placed from the canvas transform in widget.draw, which Nodes 2.0 never calls",
            broken_signature=None,
        ),
        compat_node(
            "SvgImage",
            "SvgImage (Compat)",
            display_name="Svg Image ♾️Mixlab (compatible)",
            issue="NC-11 (FRONT-5117): the SVG upload field and preview are a page overlay placed from the canvas transform in widget.draw, which Nodes 2.0 never calls",
            broken_signature=None,
        ),
    ],
)
