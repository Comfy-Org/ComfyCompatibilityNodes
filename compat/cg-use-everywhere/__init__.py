from ...comfy_compat import CompatPack, Upstream, compat_extension

PACK = CompatPack(
    cnr_id="cg-use-everywhere",
    upstream=Upstream(
        repo="https://github.com/chrisgoringe/cg-use-everywhere",
        base_commit="c598ea8287d605b7798e2aa1f5e7ed5c3116f8c8",
        state="prepared",
    ),
    nodes=[],
    extensions=[
        compat_extension(
            "slot-double-click",
            issue="NC-18 (FRONT-4481): double-clicking an input slot or widget on a Use Everywhere node opens the restrictions editor instead of renaming the slot",
            broken_signature=None,
        ),
    ],
)
