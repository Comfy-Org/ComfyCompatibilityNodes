from ...comfy_compat.declarations import CompatPack, Upstream

PACK = CompatPack(
    cnr_id="cg-use-everywhere",
    upstream=Upstream(
        repo="https://github.com/chrisgoringe/cg-use-everywhere",
        base_commit="c598ea8287d605b7798e2aa1f5e7ed5c3116f8c8",
        state="prepared",
    ),
    issue=(
        "Double-clicking an input slot to rename it opens the restrictions editor on Nodes 2.0; the patch opens the "
        "editor from node.onDblClick instead, which needs frontend #25156."
    ),
)
