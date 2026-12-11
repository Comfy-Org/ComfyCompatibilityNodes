"""Print the deno ReferenceToVideo override copies, rewritten from the pin's source (argv[1]: pinned module path)."""
import ast
import sys
import textwrap

source = open(sys.argv[1]).read()
tree = ast.parse(source)
lines = source.splitlines(True)


def segment(node):
    start = (node.decorator_list[0].lineno if getattr(node, "decorator_list", None) else node.lineno) - 1
    return "".join(lines[start:node.end_lineno])


functions = {node.name: node for node in tree.body if isinstance(node, ast.FunctionDef)}
wrapper = next(node for node in tree.body if isinstance(node, ast.ClassDef) and node.name == "DenoMiniMaxH3ReferenceToVideo")
execute = next(node for node in wrapper.body if isinstance(node, ast.FunctionDef) and node.name == "execute")
print(segment(functions["_ordered_audio_links"]))
print("=====")
print(textwrap.dedent(segment(execute)))
