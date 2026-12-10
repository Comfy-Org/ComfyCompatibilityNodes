from ...comfy_compat.declarations import CompatNode, CompatPack, Upstream

PACK = CompatPack(
    cnr_id="rgthree-comfy",
    upstream=Upstream(
        repo="https://github.com/rgthree/rgthree-comfy",
        base_commit="bc48c6aaeca87bedbc14245d89f9bc6be37a630e",
        state="prepared",
    ),
    nodes=[
        CompatNode(
            original_type="Power Lora Loader (rgthree)",
            compat_type="Power Lora Loader (rgthree) (Compat)",
            display_name="Power Lora Loader (rgthree, compatible)",
            issue=(
                "Each lora row's menu (show info, toggle, move up or down, remove) opens only from a right-click "
                "that the canvas hit-tests against the row, which Nodes 2.0 never does, so on Nodes 2.0 a row "
                "can't be moved or removed."
            ),
        ),
    ],
)
