from ...comfy_compat.declarations import CompatPack, Upstream

PACK = CompatPack(
    cnr_id="crt-nodes",
    upstream=Upstream(
        repo="https://github.com/PGCRT/CRT-Nodes",
        base_commit="6b8c97f59c30b0d04b49f40e1b666ae93c72a458",
        state="prepared",
    ),
    issue=(
        "YuEMusicGenerator applies its run output in onDrawForeground, so it depends on the renderer drawing the node."
    ),
)
