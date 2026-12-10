/* Derived from Deno2026/comfyui-deno-custom-nodes web/js/deno_extra_nodes.js at e5b4fe12, GNU General Public License v3.0 (see LICENSE). Modified by Comfy Compatibility: registers the H3 Reference Image Loader's options for its stand-in; the loader is in loader_core.js and the audio panel in h3_audio_panel.js. */
import { app } from "../../../scripts/app.js";
import { scopedExtension } from "../compatExtension.js";
import { setupH3AudioPanel } from "./h3_audio_panel.js";
import { patchMultiImageLoader } from "./loader_core.js";

const LOADER_DEFAULT_HEIGHT = 520;

app.registerExtension(scopedExtension({
    pack: "comfyui-deno-custom-nodes",
    name: "DenoMiniMaxH3ReferenceImageLoader",
    types: ["DenoMiniMaxH3ReferenceImageLoader (Compat)"],
    beforeRegisterNodeDef(nodeType) {
        patchMultiImageLoader(nodeType, {
            inputFolderBrowser: true,
            outputSizeHint: false,
            notifySequencers: false,
            setupReferenceAudio: setupH3AudioPanel,
            maxImages: 9,
            minSize: [360, 370],
            preserveCardAspectRatio: true,
            cardPreviewHeight: 96,
            legacyDefaultHeight: LOADER_DEFAULT_HEIGHT,
            layoutVersion: 1,
            layoutVersionProperty: "denoH3ReferenceLoaderLayoutVersion",
            hint: "Click thumbnails to enable/disable; drag cards to reorder. Enabled numbers map to <Picture 1>, <Picture 2>, and so on. Original size and aspect ratio are preserved.",
        });
    },
}));
