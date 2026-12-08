from ...comfy_compat import CompatPack, Upstream, compat_node

PACK = CompatPack(
    cnr_id="comfyui-custom-scripts",
    upstream=Upstream(
        repo="https://github.com/pythongosssss/ComfyUI-Custom-Scripts",
        base_commit="609f3afaa74b2f88ef9ce8d939626065e3247469",
        state="prepared",
    ),
    nodes=[
        compat_node(
            "MathExpression|pysssss",
            "MathExpression|pysssss (Compat)",
            display_name="Math Expression 🐍 (compatible)",
            issue="NC-01 (FRONT-5113): the result is painted in onDrawForeground, which Nodes 2.0 never calls",
            broken_signature=None,
        ),
    ],
)
