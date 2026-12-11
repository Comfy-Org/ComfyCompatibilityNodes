from ...comfy_compat.declarations import CompatPack, Upstream

PACK = CompatPack(
    cnr_id="comfyui-inspire-pack",
    upstream=Upstream(
        repo="https://github.com/ltdrdata/ComfyUI-Inspire-Pack",
        base_commit="2f36f941076d29155b3b73b1b4f2b97a1aae61b1",
        state="fixed upstream",
    ),
    issue=(
        "LoadImage //Inspire's imgs setter throws when the frontend clears node.imgs; the patch stores an empty "
        "value as it is. Upstream fixed it in 7700f10."
    ),
)
