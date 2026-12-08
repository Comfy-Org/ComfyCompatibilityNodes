from ...comfy_compat.declarations import CompatPack, Upstream

PACK = CompatPack(
    cnr_id="comfy-mtb",
    upstream=Upstream(
        repo="https://github.com/melMass/comfy_mtb",
        base_commit="b35b5d8a17c0d59e80a8b3627b679c2c1003d04f",
        state="prepared",
    ),
    issue="Curve handles are clipped and its clicks land offset on Nodes 2.0.",
)
