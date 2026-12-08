from ...comfy_compat import CompatPack, Upstream, compat_node

PACK = CompatPack(
    cnr_id="crt-nodes",
    upstream=Upstream(
        repo="https://github.com/PGCRT/CRT-Nodes",
        base_commit="6b8c97f59c30b0d04b49f40e1b666ae93c72a458",
        state="prepared",
    ),
    nodes=[
        compat_node(
            "YuEMusicGenerator",
            "YuEMusicGenerator (Compat)",
            display_name="YuE Music Generator (CRT, compatible)",
            issue="NC-01 (FRONT-5116): the run output from the `executed` event is applied in onDrawForeground, which Nodes 2.0 never calls, so the player never loads the generated audio",
            broken_signature=None,
        ),
    ],
)
