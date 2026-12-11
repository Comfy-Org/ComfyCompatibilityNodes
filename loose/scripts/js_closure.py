"""Transitive closure of top-level JS functions/consts reachable from a root.

Usage: python3 -I js_closure.py FILE ROOT
Prints each reachable top-level name with its line span, then the total lines.
Text-based (regex), so it over-approximates; good enough for sizing.
"""
import re
import sys

path, root = sys.argv[1], sys.argv[2]
lines = open(path, encoding="utf-8").read().split("\n")

decl = re.compile(r"^(?:export\s+)?(?:async\s+)?(?:function\s*\*?\s*([A-Za-z_$][\w$]*)|(?:const|let|var|class)\s+([A-Za-z_$][\w$]*))")
starts = []
for i, line in enumerate(lines):
    m = decl.match(line)
    if m:
        starts.append((i, m.group(1) or m.group(2)))

spans = {}
for k, (i, name) in enumerate(starts):
    end = starts[k + 1][0] if k + 1 < len(starts) else len(lines)
    while end > i + 1 and not lines[end - 1].strip():
        end -= 1
    spans[name] = (i, end)

ident = re.compile(r"[A-Za-z_$][\w$]*")
seen, todo = set(), [root]
while todo:
    name = todo.pop()
    if name in seen or name not in spans:
        continue
    seen.add(name)
    a, b = spans[name]
    for tok in set(ident.findall("\n".join(lines[a:b]))):
        if tok in spans and tok not in seen:
            todo.append(tok)

total = 0
globals_hit = []
for name in sorted(seen, key=lambda n: spans[n][0]):
    a, b = spans[name]
    total += b - a
    body = "\n".join(lines[a:b])
    if re.search(r"window\.addEventListener|document\.addEventListener|\.prototype\.|app\.graph\._nodes|api\.addEventListener", body):
        globals_hit.append(name)
    print(f"{name}\t{a + 1}-{b}")
print(f"TOTAL {len(seen)} names, {total} lines")
print("global-touching:", ", ".join(globals_hit) or "none")
