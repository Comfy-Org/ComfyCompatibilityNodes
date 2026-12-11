import sys
from pathlib import Path

source = Path(sys.argv[1]).read_text(encoding="utf-8")
out = Path(sys.argv[2])


def cut(text, old, new, count=1):
    assert text.count(old) == count, (old[:80], text.count(old))
    return text.replace(old, new)


t = source
for name in ("createH3AudioId", "parseH3AudioSources", "reconcileH3AudioOutputs"):
    t = cut(t, f"export function {name}(", f"function {name}(")

t = cut(t, """            reconcileH3AudioOutputs(node, next, tr("Audio · off", "Audio · 꺼짐"));
            widget.value = JSON.stringify(next);
""", """            reconcileH3AudioOutputs(node, next, tr("Audio · off", "Audio · 꺼짐"));
            committing = true;
            try {
                widget.value = JSON.stringify(next);
            } finally {
                committing = false;
            }
""")
t = cut(t, "    let modalCleanup = null;\n", "    let modalCleanup = null;\n    let committing = false;\n")
t = cut(t, "export function setupH3AudioPanel(node, container, { app, api, createActionButton, gallery }) {", "export function setupH3AudioPanel(node, container, { app, api, createActionButton, gallery, syncWhenSet }) {")

t = cut(t, """    const originalConfigure = node.onConfigure;
    node.onConfigure = function () {
        const result = originalConfigure?.apply(this, arguments);
        resetLayout = true;""", """    let configuring = false;
    const configureNode = node.configure;
    node.configure = function () {
        configuring = true;
        try {
            return configureNode.apply(this, arguments);
        } finally {
            configuring = false;
        }
    };
    syncWhenSet?.(widget, () => {
        if (!committing && !configuring) sync();
    });
    const originalConnectionsChange = node.onConnectionsChange;
    node.onConnectionsChange = function () {
        const result = originalConnectionsChange?.apply(this, arguments);
        if (!disposed) updateConnectionNote();
        return result;
    };
    section.addEventListener("pointerenter", () => updateConnectionNote(), listeners);
    const originalConfigure = node.onConfigure;
    node.onConfigure = function () {
        const result = originalConfigure?.apply(this, arguments);
        resetLayout = true;""")

header = (
    "/* Derived from Deno2026/comfyui-deno-custom-nodes web/js/deno_minimax_h3_audio.js at e5b4fe12, GNU General "
    "Public License v3.0 (see LICENSE). Modified by Comfy Compatibility: the H3 Reference Image Loader stand-in's "
    "audio panel. It registers nothing and exports only setupH3AudioPanel. It no longer depends on drawing: "
    "audio_sources gets a value accessor that re-renders the panel after a programmatic set (the panel's own commits "
    "and configure skip it; configure keeps the pack's re-render after onConfigure), and the connection note refreshes on the node's connection changes and when the pointer enters the "
    "panel, besides on every draw as before. */\n"
)
lines = t.split("\n")
assert not lines[0].startswith("import"), lines[0]
out.write_text(header + t, encoding="utf-8")
