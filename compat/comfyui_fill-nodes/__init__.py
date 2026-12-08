from ...comfy_compat import CompatPack, Upstream, compat_node, signature

PACK = CompatPack(
    cnr_id="comfyui_fill-nodes",
    upstream=Upstream(
        repo="https://github.com/filliptm/ComfyUI_Fill-Nodes",
        base_commit="a32f9b6a5a55528731d9e6c38a2fd2ce89cb2819",
        state="prepared",
    ),
    fixed_in=None,
    nodes=[
        compat_node(
            "FL_GradGenerator",
            "FL_GradGenerator (Compat)",
            display_name="FL Grad Generator (compatible)",
            issue="NC-01/NC-02 (FRONT-4441, FRONT-4442): the gradient editor is painted in onDrawBackground and edited through node mouse callbacks, which Nodes 2.0 never calls",
            broken_signature=signature(
                (
                    "web/nodes/experiments/GradientImageGenerator.js",
                    r"\bnode\.onDrawBackground\s*=",
                    r"""comfyClass\s*===\s*["']FL_GradGenerator["']""",
                ),
            ),
        ),
        compat_node(
            "FL_SaveImages",
            "FL_SaveImages (Compat)",
            display_name="FL Save Images (compatible)",
            issue="NC-01 (FRONT-4441): the folder tree is painted in onDrawBackground and picked through onMouseDown, which Nodes 2.0 never calls",
            broken_signature=signature(
                (
                    "web/nodes/image/FL_SaveImages.js",
                    r"\bnode\.onDrawBackground\s*=",
                    r"""comfyClass\s*===\s*["']FL_SaveImages["']""",
                ),
            ),
        ),
        compat_node(
            "FL_ImageAdjuster",
            "FL_ImageAdjuster (Compat)",
            display_name="FL Image Adjuster (compatible)",
            issue="NC-01/NC-08 (FRONT-4441, FRONT-4471): the preview is painted in onDrawBackground below widget.last_y, neither of which Nodes 2.0 provides",
            broken_signature=signature(
                (
                    "web/nodes/image/FL_ImageAdjuster.js",
                    r"\bnode\.onDrawBackground\s*=|\.last_y\b",
                    r"""comfyClass\s*===\s*["']FL_ImageAdjuster["']""",
                ),
            ),
        ),
    ],
)
