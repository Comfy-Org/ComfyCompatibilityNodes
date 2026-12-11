# Copy this folder into compat/, named for the original pack's registry id (cnr_id), lowercase.
from ...comfy_compat.declarations import CompatNode, CompatPack, Upstream

PACK = CompatPack(
    cnr_id="<pack id>",
    upstream=Upstream(
        repo="https://github.com/<owner>/<repo>",
        # The upstream commit upstream.patch applies to.
        base_commit="<40-char sha>",
        # None until upstream.patch is written; then "prepared", "sent", "merged upstream" or "fixed upstream".
        state=None,
    ),
    nodes=[
        # Schema and execution come from the original class; set v3=True for a V3 original.
        CompatNode(
            original_type="<OriginalType>",
            compat_type="<OriginalType> (Compat)",
            display_name="<Display name> (compatible)",
            issue="<What the user sees on Nodes 2.0, and why>",
        ),
    ],
    # A folder with only an upstream patch: drop nodes and set issue to what the patch fixes.
    # A folder with a global module in web/global/: set global_module to what that module fixes.
    # Other custom_nodes folder names the original installs under, lowercase, such as its repo name when it
    # differs from cnr_id once lowercased (comfy-mtb is cloned as comfy_mtb).
    other_folders=[],
)
