import re, html, sys
def rows(path):
    s = open(path).read()
    t = html.unescape(re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', s)))
    out = {}
    for m in re.finditer(r'(\S+)(?: \(Nodes 2\.0: [^)]*\))? Layout survey(?: · [^—]*)? — (PASS|FAIL|NO RESULT|SKIP)( Yes| No)? (.{0,90})', t):
        out[m.group(1)] = (m.group(2), m.group(4).strip())
    return out
a, b = rows(sys.argv[1]), rows(sys.argv[2])
for k in sorted(set(a) | set(b)):
    if a.get(k, ('-',))[0] != b.get(k, ('-',))[0]:
        print(f"{k}: {a.get(k, ('absent',''))[0]} -> {b.get(k, ('absent',''))[0]} | {b.get(k, a.get(k))[1][:90]}")
