# Copy this folder to compat/<cnr_id>/ (the original pack's registry id, lowercase).
from ...comfy_compat import CompatPack, compat_node, frontend_compat_node

PACK = CompatPack(
    cnr_id="<cnr_id>",
    # The original pack's first release with the author's fix; None until it ships.
    fixed_in=None,
    nodes=[
        # A Python node: schema and execution come from the original class.
        compat_node("<OriginalType>", "<OriginalType> (Compat)", display_name="<Display name> (compatible)"),
        # A frontend-only node: web/ registers "<OriginalType> (Compat)" with LiteGraph.
        # frontend_compat_node("<OriginalType>", "<OriginalType> (Compat)"),
    ],
)
