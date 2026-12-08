# Copy this folder to compat/<cnr_id>/ (the original pack's [project].name, lowercase).
from ...comfy_compat import CompatPack, Upstream, compat_node, frontend_compat_node, signature

PACK = CompatPack(
    cnr_id="<cnr_id>",
    upstream=Upstream(
        repo="https://github.com/<owner>/<repo>",
        # The upstream commit upstream.patch applies to: the pinned acceptance commit.
        base_commit="<40-char sha>",
        # None until upstream.patch is written; then "prepared", "sent", "merged upstream" or "fixed upstream".
        state=None,
    ),
    # The original pack's first release with the fix; None until it ships.
    fixed_in=None,
    nodes=[
        # A Python node: schema and execution come from the original class.
        compat_node(
            "<OriginalType>",
            "<OriginalType> (Compat)",
            display_name="<Display name> (compatible)",
            issue="NC-xx (FRONT-nnnn): <what breaks on Nodes 2.0>",
            # Every check must read fixed: each glob matches a readable file, `defined` matches,
            # and `broken` matches nowhere. Use None for built or minified bundles.
            broken_signature=signature(
                ("web/js/<file>.js", r"<regex for the broken code>", r"<regex for the node's type string>"),
            ),
        ),
        # A frontend-only node: web/ registers "<OriginalType> (Compat)" with LiteGraph.
        # frontend_compat_node("<OriginalType>", "<OriginalType> (Compat)", issue=..., broken_signature=...),
    ],
)
