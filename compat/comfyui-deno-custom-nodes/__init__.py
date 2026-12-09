from ...comfy_compat.declarations import CompatPack, Upstream

PACK = CompatPack(
    cnr_id="comfyui-deno-custom-nodes",
    upstream=Upstream(
        repo="https://github.com/Deno2026/comfyui-deno-custom-nodes",
        base_commit="e5b4fe12eddd114164b74e1898f6d7150ee34762",
        state="prepared",
    ),
    issue="Resize Box hides its size widgets by type and computeSize alone, so Nodes 2.0 still gives each a row. LTX Sequencer skips its own fit on Nodes 2.0, so it keeps the height of all 200 dynamic widgets.",
)
