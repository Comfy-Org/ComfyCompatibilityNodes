import html
import json
import re
import sys

STATUSES = ('PASS', 'FAIL', 'NO RESULT', 'SKIP')
SECTION = 'Popular node packs should not break on Nodes 2.0'


def flat(fragment):
    return html.unescape(re.sub(r'<[^>]+>', '', fragment)).strip()


def from_text(path):
    lines = open(path).read().splitlines()
    start = next(i for i, l in enumerate(lines) if l.startswith(f'## {SECTION}'))
    rows, pack = {}, None
    for line in lines[start + 2:]:
        if line.startswith('## '):
            break
        if 'LitegraphNodes 2.0' in line:
            continue
        cells = [c.strip() for c in line.split(' | ')]
        if len(cells) >= 2 and cells[-1] in ('', '|') and len(cells) <= 2:
            pack = cells[0]
            continue
        if len(cells) >= 4 and cells[2] in STATUSES:
            rows[(pack, cells[0])] = {'priority': cells[1], 'status': cells[2], 'measured': cells[4] if len(cells) > 4 else ''}
    return rows


def from_html(path):
    s = open(path).read()
    start = s.find(f'<h2>{SECTION}')
    end = s.find('<h2>', start + 10)
    section = s[start:end if end > 0 else len(s)]
    rows, pack = {}, None
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', section, re.S):
        group = re.search(r'<th colspan="6" class="group">(.*?)</th>', tr, re.S)
        if group:
            pack = flat(group.group(1))
            continue
        cells = [flat(c) for c in re.findall(r'<td[^>]*>(.*?)</td>', tr, re.S)]
        if len(cells) >= 5 and cells[2] in STATUSES:
            rows[(pack, cells[0])] = {'priority': cells[1], 'status': cells[2], 'measured': cells[4]}
    return rows


def load(path):
    return from_html(path) if path.endswith('.html') else from_text(path)


if __name__ == '__main__':
    before, after = load(sys.argv[1]), load(sys.argv[2])
    keys = list(before) + [k for k in after if k not in before]
    json.dump(
        [
            {
                'pack': k[0],
                'row': k[1],
                'before': before.get(k, {}).get('status', 'absent'),
                'after': after.get(k, {}).get('status', 'absent'),
                'afterMeasured': after.get(k, {}).get('measured', ''),
                'priority': (after.get(k) or before.get(k))['priority'],
            }
            for k in keys
        ],
        sys.stdout,
        indent=1,
    )
