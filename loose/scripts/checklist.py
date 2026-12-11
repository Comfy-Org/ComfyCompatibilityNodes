import re
import sys

from checklist_rows import load

CAUSE_FIX = {
    'NC-01': '#24558 (Alex: foreground hooks on the shared overlay)',
    'NC-05': '#24711 (converted widgets take no row)',
    'NC-06': 'NC-06 app fix `benjcooley/fix-dom-widget-drag-handle` (DIRK4, local)',
    'NC-12': '#25160 (replaced widget rebinds)',
    'NC-15': '#25161 (upload button without an image combo)',
}

PACK_FIX = {
    'comfyui_fill-nodes': 'Fill stand-ins `compat/comfyui_fill-nodes` (DIRK5) + FRONT-5156 / FRONT-5171',
    'comfyui-mixlab-nodes': 'Mixlab stand-ins `compat/comfyui-mixlab-nodes` (DIRK5)',
    'Comfyui_TTP_Toolset': 'TTP stand-in `compat/comfyui_ttp_toolset` (DIRK5)',
    'TTS-Audio-Suite': 'TTS stand-ins `compat/tts-audio-suite` (DIRK5)',
    'comfyui-easy-use': 'Easy-Use stand-in `compat/comfyui-easy-use` (DIRK4)',
}

ROW_FIX = [
    ('Seed and Stop title buttons', 'mx stand-ins `compat/comfyui-mxtoolkit` (DIRK4) + #24644 (Alex: title buttons)'),
    ('Mixlab badge', '#24558 (Alex: foreground hooks on the shared overlay), pack unchanged'),
    ('mxStop', 'mx stand-in `compat/comfyui-mxtoolkit` (DIRK4)'),
    ('Slider and Slider 2D', "WON'T FIX: mx pack (Alex, recorded by Ben, 10 Dec); NC-02 onMouseUp fix parked"),
    ('mxSlider', "WON'T FIX: mx pack (Alex, recorded by Ben, 10 Dec)"),
    ('Reroute dot shape', "WON'T FIX: mx pack (Alex, recorded by Ben, 10 Dec); core-equivalent work stopped"),
    ('mxReroute', "WON'T FIX: mx pack (Alex, recorded by Ben, 10 Dec)"),
    ('Autocomplete in prompt boxes', 'patch-only in Run A (proved in Run B); open, MUST FIX: #23413 completion provider + gap PR A, Run A route to propose (DIRK5)'),
    ('Preset Text missing-preset warning', 'open, MUST FIX: frontend node error on the hook error (FRONT-5176) + UE rethrow patch (DIRK5; red/green runs queued)'),
    ('Workflow Image export', "open, MUST FIX (Ben, 10 Dec): route that makes the pack's own export pass on Nodes 2.0 in Run A (DIRK3, shape to DIRK)"),
    ('Speech / recognition overlay', 'open, MUST FIX (Ben, 10 Dec): #23413 widget-augmentation action or a compat route (DIRK3, shape to DIRK)'),
    ('Bullet Hell and Tetris', 'open, MUST FIX (Ben, 10 Dec): compat nodes with a draw/mouse canvas widget + patch (DIRK5)'),
    ('BulletHell', 'open, MUST FIX (Ben, 10 Dec): compat node with a draw/mouse canvas widget + patch (DIRK5)'),
    ('Tetris', 'open, MUST FIX (Ben, 10 Dec): compat node with a draw/mouse canvas widget + patch (DIRK5)'),
    ('Image Adjuster preview', 'Fill Image Adjuster stand-in `3a25074` (DIRK5, pack 2bc8889) + FRONT-5171 (build 10); passes in Run A #7b'),
    ('Help "?" button', 'open, MUST FIX (Ben, 10 Dec): the kijai patch (passes on #24644); Run A needs kijai to ship it (DIRK4, kijai-list.md)'),
    ('"?" help button', "WON'T FIX: VHS help button, Austin's help plan (Ben, 10 Dec)"),
    ('Rename an input slot on a UE node', '#25156 (the pristine UE pack passes in Run A on build 9)'),
    ('GIF preview', 'the row tests the reachable static sampler preview (DIRK2 `ef6dfc7e80`, `824617e335`; job-end event `6443e923a4`); passes on both renderers in Run A #8'),
    ('Resize Box layout', 'deno patch + #24711; open in Run A: DenoResolutionSetup stand-in `5e26b8a` (DIRK4), staged in pack `086a40e`, not in Run A #8'),
    ('DenoLTXSequencer', 'deno patch (fit on Nodes 2.0); open in Run A: DenoLTXSequencer compat node (DIRK4)'),
    ('Curve (mtb)', 'open, MUST FIX (Ben, 10 Dec): FLOAT_CURVE is a global widget type, so app fix vs compat (DIRK4, shape to DIRK)'),
    ('Note Plus', '#24558'),
    ('RadianceCinematic', 'the node renders on both renderers in Run A #6 and the survey finds no difference'),
    ('RadianceViewer', 'open, MUST FIX (Ben, 10 Dec): the node renders in Run A #6 but stays punted (viewer click lands on a differently placed control); triage the click and fix (DIRK4)'),
    ('ttN advanced xyPlot', 'open, MUST FIX: stand-in on #23413 + gap PR A (DIRK5)'),
    ('UltralyticsDetector', '#24558'),
]


RENAMED = {
    ('efficiency-nodes-comfyui', 'KSampler (Efficient) GIF preview'): 'KSampler (Efficient) sampler preview image',
    ('deno-custom-nodes', 'Multi-LoRA, Image Compare, Resize Box layout'): 'Resize Box layout in Preset Ratio mode',
}


def fix_for(pack, row, measured):
    for needle, fix in ROW_FIX:
        if needle in row:
            return fix
    if pack in PACK_FIX:
        return PACK_FIX[pack]
    causes = [c for c in re.findall(r'NC-\d+', measured) if c in CAUSE_FIX]
    if causes:
        return ' + '.join(dict.fromkeys(CAUSE_FIX[c] for c in causes))
    return 'TODO'


HELP_PLAN = "help plan"


def is_open(status, fix):
    if any(flag in fix for flag in ('open', 'needs Ben', 'TODO')):
        return True
    return status not in ('PASS', 'not flagged', 'not surveyed') and not fix.startswith("WON'T FIX")


def survey_type(name):
    match = re.match(r'(.*?)Layout survey', name)
    return match.group(1) if match else None


def unlisted(node_type, entries, surveyed):
    status = 'not flagged' if node_type in surveyed else 'not surveyed'
    mine = [e for e in entries if e['type'] == node_type]
    punts = [e for e in mine if e['summary'].startswith('punted:')]
    if any(HELP_PLAN in e['summary'] for e in punts):
        return status, "WON'T FIX: VHS help button, Austin's help plan (Ben, 10 Dec)"
    if punts:
        return status, f"open: baseline punt, needs WON'T FIX or a fix ({punts[0]['summary'][8:140]})"
    if status == 'not surveyed':
        return status, 'TODO: not a survey candidate in this suite and no baseline entry'
    if mine:
        return status, f"surveyed; baseline by-design ({mine[0]['summary'][:120]})"
    return status, 'surveyed, no difference'


def main(baseline_path, run_path, out, layout_baseline=None, layout_data=None):
    import json
    import os

    before, after = load(baseline_path), load(run_path)
    entries = json.load(open(layout_baseline))['entries'] if layout_baseline else []
    surveyed = set()
    for name in os.listdir(layout_data) if layout_data else []:
        surveyed.update(n['type'] for n in json.load(open(os.path.join(layout_data, name)))['nodes'])
    lines = []
    for key, row in before.items():
        if row['status'] == 'PASS':
            continue
        pack, name = key
        now = after.get(key) or after.get((pack, RENAMED.get(key, name)))
        status = now['status'] if now else 'not listed'
        measured = re.sub(r'\s+', ' ', now['measured']) if now else ''
        fix = fix_for(pack, name, measured + ' ' + row.get('measured', ''))
        node_type = survey_type(name)
        if not now and node_type and layout_data:
            status, unlisted_fix = unlisted(node_type, entries, surveyed)
            if fix == 'TODO' or unlisted_fix.startswith('TODO') or (unlisted_fix.startswith("WON'T") and not fix.startswith('open')):
                fix = unlisted_fix
            else:
                fix = f'{fix}; {unlisted_fix}'
        lines.append((is_open(status, fix), pack, name, row['status'], status, measured, fix))
    lines.sort(key=lambda l: not l[0])
    with open(out, 'w') as f:
        for opened, pack, name, was, now, measured, fix in lines:
            mark = 'OPEN' if opened else 'done'
            detail = f' ({measured[:140]})' if now not in ('PASS', 'not flagged', 'not surveyed') and measured else ''
            causes = ', '.join(dict.fromkeys(re.findall(r'NC-\d+', measured + ' ' + before[(pack, name)].get('measured', ''))))
            cause = f' [{causes}]' if causes else ''
            f.write(f'- [{mark}] {pack} / {name}{cause}: {was} → {now}{detail}. Fix: {fix}\n')
    print(len(lines), 'rows,', sum(l[0] for l in lines), 'open')


if __name__ == '__main__':
    main(*sys.argv[1:6])
