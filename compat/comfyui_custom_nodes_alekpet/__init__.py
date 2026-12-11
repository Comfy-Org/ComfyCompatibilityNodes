from ...comfy_compat.declarations import CompatPack, Upstream

PACK = CompatPack(
    cnr_id="comfyui_custom_nodes_alekpet",
    upstream=Upstream(
        repo="https://github.com/AlekPet/ComfyUI_Custom_Nodes_AlekPet",
        base_commit="7bc4c10f2407ee63d5900b0e69c13cee41a11a1a",
        state="prepared",
    ),
    issue=(
        "Speak text and Recognize speech are a button row placed over the classic prompt textarea, which Nodes 2.0 "
        "doesn't show, so a Nodes 2.0 prompt has no speech buttons."
    ),
)
