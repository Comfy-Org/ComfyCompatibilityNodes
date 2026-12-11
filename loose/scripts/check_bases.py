import json, re, sys, pathlib
ccn = pathlib.Path(sys.argv[1]); packs = json.load(open(sys.argv[2]))['packs']
pins = {p['repo'].rstrip('/').removesuffix('.git').lower(): (p['directory'], p['commit']) for p in packs}
for init in sorted(ccn.glob('compat/*/__init__.py')):
    if not (init.parent / 'upstream.patch').exists(): continue
    s = init.read_text()
    repo = re.search(r'repo="([^"]+)"', s); base = re.search(r'base_commit="([0-9a-f]+)"', s)
    if not repo or not base: print(init.parent.name, 'no repo/base'); continue
    key = repo.group(1).rstrip('/').removesuffix('.git').lower()
    d, pin = pins.get(key, (None, None))
    print(('OK  ' if pin == base.group(1) else 'DIFF'), init.parent.name, d, 'base', base.group(1)[:10], 'pin', (pin or '-')[:10])
