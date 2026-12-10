/* Derived from Deno2026/comfyui-deno-custom-nodes web/js/deno_extra_nodes.js at e5b4fe12, GNU General Public License v3.0 (see LICENSE). Modified by Comfy Compatibility: registers the Multi Image Loader's options for its stand-in; the loader itself is in loader_core.js. */
import { app } from "../../../scripts/app.js";
import { scopedExtension } from "../compatExtension.js";
import { patchMultiImageLoader } from "./loader_core.js";

app.registerExtension(scopedExtension({
    pack: "comfyui-deno-custom-nodes",
    name: "DenoMultiImageLoader",
    types: ["DenoMultiImageLoader (Compat)"],
    beforeRegisterNodeDef(nodeType) {
        patchMultiImageLoader(nodeType, {
            inputFolderBrowser: true,
            outputSizeHint: true,
            notifySequencers: true,
        });
    },
}));
