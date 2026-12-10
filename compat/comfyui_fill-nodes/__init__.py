from ...comfy_compat.declarations import CompatNode, CompatPack, Upstream

PACK = CompatPack(
    cnr_id="comfyui_fill-nodes",
    upstream=Upstream(
        repo="https://github.com/filliptm/ComfyUI_Fill-Nodes",
        base_commit="a32f9b6a5a55528731d9e6c38a2fd2ce89cb2819",
        state="prepared",
    ),
    nodes=[
        CompatNode(
            original_type="FL_GradGenerator",
            compat_type="FL_GradGenerator (Compat)",
            display_name="FL Grad Generator (compatible)",
            issue=(
                "NC-01/NC-02 (FRONT-4441, FRONT-4442): the gradient editor is painted in onDrawBackground and edited "
                "through node mouse callbacks, which Nodes 2.0 never calls"
            ),
        ),
        CompatNode(
            original_type="FL_SaveImages",
            compat_type="FL_SaveImages (Compat)",
            display_name="FL Save Images (compatible)",
            issue=(
                "NC-01 (FRONT-4441): the folder tree is painted in onDrawBackground and picked through onMouseDown, "
                "which Nodes 2.0 never calls"
            ),
        ),
        CompatNode(
            original_type="FL_ImageAdjuster",
            compat_type="FL_ImageAdjuster (Compat)",
            display_name="FL Image Adjuster (compatible)",
            issue=(
                "NC-01 (FRONT-4441): the adjusted image is painted in onDrawBackground below lastWidget.last_y, "
                "which Nodes 2.0 never calls"
            ),
        ),
    ],
)
