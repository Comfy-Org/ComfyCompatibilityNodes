def plot_unless_nested(original_module, original, **inputs):
    """ttN's plotting executor runs "ttN advanced xyPlot" as a fake class that returns (None,), from inside the
    sampler's own execution. When another node is the one executing, the stand-in returns the same."""
    from comfy_execution.utils import get_executing_context

    context = get_executing_context()
    if context is not None and context.node_id != str(inputs.get("my_unique_id")):
        return (None,)
    return getattr(original, original.FUNCTION)(**inputs)
