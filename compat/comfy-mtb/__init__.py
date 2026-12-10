from ...comfy_compat.declarations import CompatNode, CompatPack, Upstream

DOUBLE_PICKER = (
    "Nodes 2.0 leaves every canvas-drawn widget's last_y at 0, and mtb's colour widget opens a picker for every colour "
    "widget whose last_y range contains the click, so one click on {name} opens {count} pickers"
)

PACK = CompatPack(
    cnr_id="comfy-mtb",
    other_folders=["comfy_mtb"],
    upstream=Upstream(
        repo="https://github.com/melMass/comfy_mtb",
        base_commit="b35b5d8a17c0d59e80a8b3627b679c2c1003d04f",
        state="prepared",
    ),
    nodes=[
        CompatNode(
            original_type="Text To Image (mtb)",
            compat_type="Text To Image (mtb) (Compat)",
            display_name="Text To Image (mtb) (compatible)",
            core_widgets=True,
            issue=DOUBLE_PICKER.format(name="Text To Image", count=2),
        ),
        CompatNode(
            original_type="Batch Shape (mtb)",
            compat_type="Batch Shape (mtb) (Compat)",
            display_name="Batch Shape (mtb) (compatible)",
            core_widgets=True,
            issue=DOUBLE_PICKER.format(name="Batch Shape", count=3),
        ),
        CompatNode(
            original_type="Mask To Image (mtb)",
            compat_type="Mask To Image (mtb) (Compat)",
            display_name="Mask To Image (mtb) (compatible)",
            core_widgets=True,
            issue=DOUBLE_PICKER.format(name="Mask To Image", count=2),
        ),
    ],
)
