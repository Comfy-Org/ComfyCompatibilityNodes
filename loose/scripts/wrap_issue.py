"""Wrap over-long `issue="..."` lines into implicitly concatenated strings, keeping the value unchanged."""
import ast
import sys

LIMIT = 120


def wrap(line):
    indent = line[: len(line) - len(line.lstrip())]
    value = ast.literal_eval(line.strip()[len("issue="):].rstrip(","))
    inner = indent + "    "
    room = LIMIT - len(inner) - 2
    parts, current = [], ""
    for word in value.split(" "):
        candidate = f"{current} {word}" if current else word
        if len(candidate) + 1 > room and current:
            parts.append(current + " ")
            current = word
        else:
            current = candidate
    parts.append(current)
    assert "".join(parts) == value
    return [f"{indent}issue=(\n"] + [f"{inner}{part!r}\n".replace("'", '"') for part in parts] + [f"{indent}),\n"]


for path in sys.argv[1:]:
    lines = open(path).readlines()
    out = []
    for line in lines:
        if line.strip().startswith('issue="') and len(line.rstrip("\n")) > LIMIT:
            out += wrap(line)
        else:
            out.append(line)
    open(path, "w").writelines(out)
