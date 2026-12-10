from ...comfy_compat.declarations import CompatPack, Upstream

PACK = CompatPack(
    cnr_id="efficiency-nodes-comfyui",
    upstream=Upstream(
        repo="https://github.com/jags111/efficiency-nodes-comfyui",
        base_commit="4579b7d6076b2870998a08f5d37883fbc8261ff2",
        state="prepared",
    ),
    issue=(
        "The animated sampler preview is a page element placed from a widget draw callback, which Nodes 2.0 never "
        "calls, so it does not follow the node; the patch returns it through the standard animated output."
    ),
)
