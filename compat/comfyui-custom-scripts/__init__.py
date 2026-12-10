from ...comfy_compat.declarations import CompatPack, Upstream

PACK = CompatPack(
    cnr_id="comfyui-custom-scripts",
    upstream=Upstream(
        repo="https://github.com/pythongosssss/ComfyUI-Custom-Scripts",
        base_commit="609f3afaa74b2f88ef9ce8d939626065e3247469",
        state="prepared",
    ),
    issue=(
        "Workflow Image export repaints the graph onto its own canvas, so on Nodes 2.0 the exported image has no nodes "
        "in it; autocomplete attaches to the classic textarea, so Nodes 2.0 prompts offer no words."
    ),
)
