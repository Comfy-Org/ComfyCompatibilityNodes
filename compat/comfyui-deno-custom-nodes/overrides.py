"""Derived from Deno2026/comfyui-deno-custom-nodes deno_minimax_h3_reference.py at e5b4fe12, GNU General Public
License v3.0 (see web/comfyui-deno-custom-nodes/LICENSE). Modified by Comfy Compatibility: the execute of
DenoMiniMaxH3ReferenceToVideo (Compat). execute_recognising_loader_by_interface and ordered_audio_links are the
pin's execute and _ordered_audio_links, with the pack's helpers read from original_module. The one change to
their logic, on the marked line, recognises the reference loader by its interface (is_deno_reference_loader,
the upstream patch's _is_deno_reference_loader), so the H3 loader stand-in's audio is numbered like the
original's.
"""
from comfy_api.latest import io

MINIMAX_H3_REFERENCE_IMAGES_TYPE = "DENO_MINIMAX_H3_REFERENCE_IMAGES"


def is_deno_reference_loader(origin):
    """Recognise the DENO reference loader by its interface, not only its class name.

    Its first output is the reference-image bundle type that only this loader emits,
    and its saved audio_sources number the audio outputs. A renamed or compatible
    replacement with the same interface is treated like the loader itself.
    """
    class_type = origin.get("class_type")
    if class_type == "DenoMiniMaxH3ReferenceImageLoader":
        return True
    if "audio_sources" not in (origin.get("inputs") or {}):
        return False
    try:
        import nodes
    except ImportError:
        return False
    node_class = getattr(nodes, "NODE_CLASS_MAPPINGS", {}).get(class_type)
    return_types = tuple(getattr(node_class, "RETURN_TYPES", None) or ())
    return return_types[:1] == (MINIMAX_H3_REFERENCE_IMAGES_TYPE,)


def ordered_audio_links(original_module, ref_audios, dynprompt, ref_video_audios):
    """Resolve DENO card state before the executor reads any blocked outputs."""
    values = list((ref_audios or {}).values())
    deno_links = []
    others = []
    for value in values:
        if value is None:
            continue
        if not original_module._is_audio_link(value):
            others.append(value)
            continue
        if dynprompt is None:
            raise ValueError("[DenoMiniMaxH3ReferenceToVideo] Audio links require ComfyUI graph execution.")
        origin = dynprompt.get_node(value[0])
        if not is_deno_reference_loader(origin):  # Comfy Compatibility: recognise the loader by its interface
            others.append(value)
            continue
        if value[1] not in (2, 3, 4):
            raise ValueError("[DenoMiniMaxH3ReferenceToVideo] Connect an AUDIO output from the DENO reference loader.")
        deno_links.append((value, origin))

    if not deno_links:
        return others
    loader_ids = {link[0] for link, _ in deno_links}
    if len(loader_ids) != 1 or others:
        raise ValueError(
            "[DenoMiniMaxH3ReferenceToVideo] Audio numbers would conflict. Use the AUDIO outputs "
            "of one DENO reference loader without other standalone audio inputs."
        )
    if any(audio is not None for audio in (ref_video_audios or {}).values()):
        raise ValueError(
            "[DenoMiniMaxH3ReferenceToVideo] DENO audio badges start at <Audio 1>. "
            "Disconnect reference-video soundtracks to keep the displayed and actual audio numbers identical."
        )
    loader_id = next(iter(loader_ids))
    origin = deno_links[0][1]
    rows = original_module.parse_audio_sources(origin.get("inputs", {}).get("audio_sources", "[]"))
    connected_slots = [link[1] for link, _ in deno_links]
    if len(connected_slots) != len(set(connected_slots)):
        raise ValueError("[DenoMiniMaxH3ReferenceToVideo] The same DENO audio output is connected more than once.")
    expected_slots = [index + 2 for index, row in enumerate(rows) if row["enabled"]]
    if any(slot >= len(rows) + 2 for slot in connected_slots):
        raise ValueError(
            "[DenoMiniMaxH3ReferenceToVideo] An audio output has no saved file. Reconnect the loader's audio outputs."
        )
    if not set(expected_slots).issubset(connected_slots):
        raise ValueError(
            "[DenoMiniMaxH3ReferenceToVideo] Connect every enabled audio output from the DENO reference "
            "loader, or turn unused files off, so each displayed <Audio j> matches the generated reference."
        )
    # Disabled cards may remain connected but are not dependencies of the child.
    return [[loader_id, slot] for slot in expected_slots]


def execute_recognising_loader_by_interface(
    original_module,
    cls,
    clip,
    prompt,
    width,
    height,
    length,
    ref_image_size="match",
    vae=None,
    audio_vae=None,
    ref_images=None,
    ref_videos=None,
    ref_video_audios=None,
    ref_audios=None,
):
    arguments = dict(
        clip=clip,
        vae=vae,
        audio_vae=audio_vae,
        prompt=prompt,
        width=width,
        height=height,
        length=length,
        ref_image_size=ref_image_size,
        ref_images=original_module._bundle_to_stock_ref_images(ref_images),
        ref_videos=ref_videos,
        ref_video_audios=ref_video_audios,
        ref_audios=ref_audios,
    )
    if not any(original_module._is_audio_link(value) for value in (ref_audios or {}).values()):
        # Direct Python calls and image-only legacy workflows keep their
        # established execution path without generating a child graph.
        return original_module.MiniMaxH3ReferenceToVideo.execute(**arguments)

    from comfy_execution.graph_utils import GraphBuilder

    hidden = getattr(cls, "hidden", None)
    ordered = ordered_audio_links(original_module, ref_audios, getattr(hidden, "dynprompt", None), ref_video_audios)
    arguments["ref_audios"] = {f"ref_audio_{index}": value for index, value in enumerate(ordered)}
    graph = GraphBuilder()
    child = graph.node("MiniMaxH3ReferenceToVideo", **original_module._stock_expansion_inputs(arguments))
    unique_id = getattr(hidden, "unique_id", None)
    if unique_id is not None:
        child.set_override_display_id(unique_id)
    return io.NodeOutput(child.out(0), child.out(1), expand=graph.finalize())
