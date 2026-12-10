from ...comfy_compat.declarations import CompatNode, CompatPack, Upstream

PACK = CompatPack(
    cnr_id="comfyui-deno-custom-nodes",
    upstream=Upstream(
        repo="https://github.com/Deno2026/comfyui-deno-custom-nodes",
        base_commit="e5b4fe12eddd114164b74e1898f6d7150ee34762",
        state="prepared",
    ),
    nodes=[
        CompatNode(
            original_type="DenoResolutionSetup",
            compat_type="DenoResolutionSetup (Compat)",
            display_name="(Deno) Resize Box (compatible)",
            issue=(
                "Resize Box hides its width and height widgets by type and computeSize alone, without hidden, "
                "so Nodes 2.0 still gives each a row and the node is about 50 px taller than on the classic canvas"
            ),
        ),
        CompatNode(
            original_type="DenoLTXSequencer",
            compat_type="DenoLTXSequencer (Compat)",
            display_name="(Deno) LTX Sequencer (compatible)",
            issue=(
                "LTX Sequencer skips its own fit on Nodes 2.0, so it keeps the height of all 200 dynamic widgets; "
                "and the Multi Image Loader updates the count it reports only when it is drawn, which Nodes 2.0 "
                "never does, so a programmatic change to its paths leaves the Sequencer's image count stale"
            ),
        ),
        CompatNode(
            original_type="DenoMultiImageLoader",
            compat_type="DenoMultiImageLoader (Compat)",
            display_name="(Deno) Multi Image Loader (compatible)",
            issue=(
                "The Multi Image Loader renders its cards and updates its image count from its widgets only in "
                "onDrawBackground, which Nodes 2.0 never calls, so after a programmatic change to its paths the "
                "cards stay empty and connected Sequencers keep a stale count"
            ),
        ),
        CompatNode(
            original_type="DenoMiniMaxH3ReferenceImageLoader",
            compat_type="DenoMiniMaxH3ReferenceImageLoader (Compat)",
            display_name="(Deno) H3 Reference Image Loader (compatible)",
            issue=(
                "The H3 Reference Image Loader renders its image cards and its audio panel from its widgets only in "
                "onDrawBackground, which Nodes 2.0 never calls, so after a programmatic change to its images or "
                "audio sources the cards and audio rows stay stale, and its connection note does not follow link "
                "changes"
            ),
        ),
        CompatNode(
            original_type="DenoMiniMaxH3ReferenceToVideo",
            compat_type="DenoMiniMaxH3ReferenceToVideo (Compat)",
            display_name="(Deno) MiniMax H3 Reference to Video (compatible)",
            issue=(
                "MiniMax H3 Reference to Video numbers reference audio only from a node whose class is exactly the "
                "H3 Reference Image Loader, so it treats the loader stand-in's audio as standalone audio: it skips "
                "the reference checks, and a disabled row that is still connected blocks the node without an error"
            ),
            v3=True,
            execute="execute_recognising_loader_by_interface",
        ),
        CompatNode(
            original_type="DenoVideoCompare",
            compat_type="DenoVideoCompare (Compat)",
            display_name="(Deno) Video Compare (compatible)",
            issue=(
                "Video Compare stops its playback loop when its panel leaves the page and restarts it only from "
                "onDrawBackground, which Nodes 2.0 never calls, so after the panel is re-attached the comparison "
                "stays frozen and playback does not resume"
            ),
        ),
    ],
)
