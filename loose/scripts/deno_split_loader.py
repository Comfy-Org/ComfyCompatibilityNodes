import sys
from pathlib import Path

web = Path(sys.argv[1])
src = (web / "multi_image_loader.js").read_text(encoding="utf-8")


def cut(text, old, new, count=1):
    assert text.count(old) == count, (old[:80], text.count(old))
    return text.replace(old, new)


header_end = src.index("\n") + 1
body = src[header_end:]

registration_start = body.index("app.registerExtension(scopedExtension({")
registration_end = body.index("}));\n", registration_start) + len("}));\n")
body = body[:registration_start] + body[registration_end:]

body = cut(body, 'import { scopedExtension } from "../compatExtension.js";\n',
           'import { installNodeImagePaste } from "./image_paste.js";\n')

body = cut(body, """function patchMultiImageLoader(nodeType, options = {}) {
    const onNodeCreated""", """export function patchMultiImageLoader(nodeType, options = {}) {
    const layoutVersionProperty = String(options.layoutVersionProperty || "").trim();
    if (layoutVersionProperty) {
        const configure = nodeType.prototype.configure;
        nodeType.prototype.configure = function (info) {
            const result = configure?.apply(this, arguments);
            const layoutVersion = Number(options.layoutVersion) || 0;
            const savedLayoutVersion = Number(info?.properties?.[layoutVersionProperty] || 0);
            this.__denoApplyLoaderSize?.({
                migrateLegacyDefault: savedLayoutVersion < layoutVersion,
            });
            return result;
        };
    }

    const onNodeCreated""")

body = cut(body, """    const pasteHandler = (event) => {
        if (!app.canvas.selected_nodes?.[node.id]) {
            return;
        }
        const files = Array.from(event.clipboardData?.items || [])
            .filter((item) => item.kind === "file" && item.type.startsWith("image/"))
            .map((item) => item.getAsFile())
            .filter(Boolean);
        if (!files.length) {
            return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        uploadFiles(files);
    };

    container.addEventListener("paste", pasteHandler);
    const originalRemoved""", """    installNodeImagePaste(node, {
        target: document,
        selectedNodes: () => app.canvas?.selected_nodes,
        onImages: uploadFiles,
    });
    const originalRemoved""")
body = cut(body, '        container.removeEventListener("paste", pasteHandler);\n', "")

body = cut(body, """    node._denoUpdateLoaderVisibility?.();
    render();
    refreshOutputSizeHint();
}
""", """    node._denoUpdateLoaderVisibility?.();
    render();
    refreshOutputSizeHint();
    const audioWidget = getWidget(node, "audio_sources");
    if (options.setupReferenceAudio && audioWidget) {
        hideSerializedWidget(audioWidget);
        grid.style.minHeight = "64px";
        options.setupReferenceAudio(node, container, { app, api, createActionButton, gallery: grid });
    }
}
""")

body = cut(body, "const inputPreviewVersions = new Map();\n", "let inputPreviewVersions = null;\n")
body = cut(body, "    inputPreviewVersions.set(key,", "    inputPreviewVersions ??= new Map();\n    inputPreviewVersions.set(key,")
body = cut(body, "    const version = inputPreviewVersions.get(", "    const version = inputPreviewVersions?.get(")
body = cut(body, "function syncLoaderStateWhenSet(widget, sync) {", "export function syncLoaderStateWhenSet(widget, sync) {")

header = (
    "/* Derived from Deno2026/comfyui-deno-custom-nodes web/js/deno_extra_nodes.js at e5b4fe12, GNU General Public "
    "License v3.0 (see LICENSE). Modified by Comfy Compatibility: the loader shared by the Multi Image Loader and "
    "H3 Reference Image Loader stand-ins (the pack's setupMultiImageLoader). It registers nothing; each stand-in "
    "module registers its own type and passes the pack's options. It carries the upstream patch's widget sync "
    "(onConfigure and the image_paths/disabled_image_paths value accessors) so cards and count follow undo, paste and "
    "programmatic changes without drawing; it pushes its count to both the original and the stand-in LTX Sequencer; "
    "middle-button pan uses pointer capture on the panel and the folder browser re-lays out on a ResizeObserver; image "
    "paste follows image_paste.js; the H3 audio panel is passed in as options.setupReferenceAudio. */\n"
)
(web / "loader_core.js").write_text(header + body, encoding="utf-8")

(web / "multi_image_loader.js").write_text(
    "/* Derived from Deno2026/comfyui-deno-custom-nodes web/js/deno_extra_nodes.js at e5b4fe12, GNU General Public "
    "License v3.0 (see LICENSE). Modified by Comfy Compatibility: registers the Multi Image Loader's options for its "
    "stand-in; the loader itself is in loader_core.js. */\n"
    'import { app } from "../../../scripts/app.js";\n'
    'import { scopedExtension } from "../compatExtension.js";\n'
    'import { patchMultiImageLoader } from "./loader_core.js";\n'
    "\n"
    "app.registerExtension(scopedExtension({\n"
    '    pack: "comfyui-deno-custom-nodes",\n'
    '    name: "DenoMultiImageLoader",\n'
    '    types: ["DenoMultiImageLoader (Compat)"],\n'
    "    beforeRegisterNodeDef(nodeType) {\n"
    "        patchMultiImageLoader(nodeType, {\n"
    "            inputFolderBrowser: true,\n"
    "            outputSizeHint: true,\n"
    "            notifySequencers: true,\n"
    "        });\n"
    "    },\n"
    "}));\n",
    encoding="utf-8",
)
