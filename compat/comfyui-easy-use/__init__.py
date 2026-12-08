from ...comfy_compat.declarations import CompatNode, CompatPack, Upstream

PACK = CompatPack(
    cnr_id="comfyui-easy-use",
    upstream=Upstream(
        repo="https://github.com/yolain/ComfyUI-Easy-Use",
        base_commit="f141539dfea4e69ac742967d5380cf97d60c007d",
        state="prepared",
    ),
    nodes=[
        CompatNode(
            original_type="easy imageChooser",
            compat_type="easy imageChooser (Compat)",
            display_name="Image Chooser (Easy-Use, compatible)",
            issue="The images are drawn in onDrawBackground and hit-tested in onMouseDown, which Nodes 2.0 never calls, so a paused run shows nothing to pick.",
        ),
    ],
)
