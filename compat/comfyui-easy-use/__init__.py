from ...comfy_compat import CompatPack, compat_node

PACK = CompatPack(
    cnr_id="comfyui-easy-use",
    fixed_in=None,
    nodes=[
        compat_node("easy imageChooser", "easy imageChooser (Compat)", display_name="Image Chooser (Easy-Use, compatible)"),
    ],
)
