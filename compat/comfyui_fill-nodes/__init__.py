from ...comfy_compat import CompatPack, compat_node

PACK = CompatPack(
    cnr_id="comfyui_fill-nodes",
    fixed_in=None,
    nodes=[
        compat_node("FL_GradGenerator", "FL_GradGenerator (Compat)", display_name="FL Grad Generator (compatible)"),
        compat_node("FL_SaveImages", "FL_SaveImages (Compat)", display_name="FL Save Images (compatible)"),
        compat_node("FL_ImageAdjuster", "FL_ImageAdjuster (Compat)", display_name="FL Image Adjuster (compatible)"),
    ],
)
