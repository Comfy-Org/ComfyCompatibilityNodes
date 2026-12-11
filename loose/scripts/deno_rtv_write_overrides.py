"""Write compat/comfyui-deno-custom-nodes/overrides.py from the pin's source. argv: pinned module, patched module, output."""
import ast
import sys
import textwrap

MARK = "# Comfy Compatibility: recognise the loader by its interface"
ORDERED_REWRITES = [
    ("def _ordered_audio_links(ref_audios, dynprompt, ref_video_audios):",
     "def ordered_audio_links(original_module, ref_audios, dynprompt, ref_video_audios):"),
    ("        if not _is_audio_link(value):", "        if not original_module._is_audio_link(value):"),
    ('        if origin.get("class_type") != "DenoMiniMaxH3ReferenceImageLoader":',
     f"        if not is_deno_reference_loader(origin):  {MARK}"),
    ("    rows = parse_audio_sources(", "    rows = original_module.parse_audio_sources("),
]
EXECUTE_REWRITES = [
    ("@classmethod\ndef execute(\n    cls,\n", "def execute_recognising_loader_by_interface(\n    original_module,\n    cls,\n"),
    ("ref_images=_bundle_to_stock_ref_images(", "ref_images=original_module._bundle_to_stock_ref_images("),
    ("if not any(_is_audio_link(value)", "if not any(original_module._is_audio_link(value)"),
    ("return MiniMaxH3ReferenceToVideo.execute(", "return original_module.MiniMaxH3ReferenceToVideo.execute("),
    ("ordered = _ordered_audio_links(ref_audios,", "ordered = ordered_audio_links(original_module, ref_audios,"),
    ("**_stock_expansion_inputs(arguments)", "**original_module._stock_expansion_inputs(arguments)"),
]


def sources(path):
    source = open(path).read()
    lines = source.splitlines(True)
    tree = ast.parse(source)

    def segment(node):
        start = (node.decorator_list[0].lineno if node.decorator_list else node.lineno) - 1
        return textwrap.dedent("".join(lines[start:node.end_lineno]))

    found = {node.name: segment(node) for node in tree.body if isinstance(node, ast.FunctionDef)}
    wrapper = next(n for n in tree.body if isinstance(n, ast.ClassDef) and n.name == "DenoMiniMaxH3ReferenceToVideo")
    found["execute"] = segment(next(n for n in wrapper.body if isinstance(n, ast.FunctionDef) and n.name == "execute"))
    return found


def rewrite(text, rewrites):
    for old, new in rewrites:
        assert text.count(old) == 1, old
        text = text.replace(old, new)
    return text


pin, patched, output = sys.argv[1:]
pinned = sources(pin)
recognition = sources(patched)["_is_deno_reference_loader"].replace(
    "def _is_deno_reference_loader(", "def is_deno_reference_loader(")
header = '''"""Derived from Deno2026/comfyui-deno-custom-nodes deno_minimax_h3_reference.py at e5b4fe12, GNU General Public
License v3.0 (see web/comfyui-deno-custom-nodes/LICENSE). Modified by Comfy Compatibility: the execute of
DenoMiniMaxH3ReferenceToVideo (Compat). execute_recognising_loader_by_interface and ordered_audio_links are the
pin's execute and _ordered_audio_links, with the pack's helpers read from original_module. The one change to
their logic, on the marked line, recognises the reference loader by its interface (is_deno_reference_loader, the upstream patch's
_is_deno_reference_loader), so the H3 loader stand-in's audio is numbered like the original's.
"""
from comfy_api.latest import io

MINIMAX_H3_REFERENCE_IMAGES_TYPE = "DENO_MINIMAX_H3_REFERENCE_IMAGES"


'''
body = "\n\n".join([
    recognition.rstrip("\n") + "\n",
    rewrite(pinned["_ordered_audio_links"], ORDERED_REWRITES).rstrip("\n") + "\n",
    rewrite(pinned["execute"], EXECUTE_REWRITES).rstrip("\n") + "\n",
])
open(output, "w").write(header + body)
