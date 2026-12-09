/* Derived from filliptm/ComfyUI_Fill-Nodes, Apache License 2.0 (see LICENSE). Modified by Comfy Compatibility to show the preview in a DOM widget. */
import { app } from "../../../scripts/app.js";
import { api } from "../../../scripts/api.js";
import { scopedExtension } from "../compatExtension.js";
import { chain } from "./chain.js";

const PREVIEW_EVENT = "fl_image_adjuster";
const MIN_WIDTH = 200;
const MIN_HEIGHT = 300;
const PREVIEW_MIN_HEIGHT = 150;
const SLIDERS = [
    { name: "Hue", input: "hue", min: -180, max: 180, reset: 0 },
    { name: "Saturation", input: "saturation", min: -100, max: 100, reset: 0 },
    { name: "Brightness", input: "brightness", min: -100, max: 100, reset: 0 },
    { name: "Contrast", input: "contrast", min: -100, max: 100, reset: 0 },
    { name: "Sharpness", input: "sharpness", min: 0, max: 100, reset: 0 }
];

app.registerExtension(scopedExtension({ pack: 'comfyui_fill-nodes',
    name: "FL_ImageAdjuster",
    types: ["FL_ImageAdjuster (Compat)"],
    nodeCreated(node) {
        addImageAdjusterUI(node);
    }
}));

function addImageAdjusterUI(node) {
    const sliders = SLIDERS.flatMap(({ name, input, min, max, reset }) => {
        const original = node.widgets.find(w => w.name === input);
        if (!original) return [];
        original.hidden = true;
        const slider = node.addWidget("slider", name, original.value, (value) => {
            original.value = value;
            node.setDirtyCanvas(true);
        }, { min, max, step: 1, serialize: false });
        slider.serialize = false;
        return [{ slider, original, reset }];
    });

    function showOriginalValues() {
        for (const { slider, original } of sliders) slider.value = original.value;
        node.setDirtyCanvas(true);
    }

    const reset = node.addWidget("button", "Reset", null, () => {
        for (const { slider, original, reset } of sliders) {
            slider.value = reset;
            original.value = reset;
        }
        node.setDirtyCanvas(true);
    }, { serialize: false });
    reset.serialize = false;

    const preview = document.createElement("img");
    preview.alt = "";
    preview.draggable = false;
    preview.style.cssText = "width:100%;height:100%;min-height:0;object-fit:contain";
    preview.hidden = true;
    const previewWidget = node.addDOMWidget("preview", "fl_image_adjuster_preview", preview, {
        serialize: false,
        hideOnZoom: false,
        getMinHeight: () => (preview.hidden ? 0 : PREVIEW_MIN_HEIGHT)
    });
    previewWidget.serialize = false;

    function showPreview(src) {
        preview.src = src;
        preview.hidden = false;
        node.setDirtyCanvas(true, true);
    }

    listenForPreviewsWhileInGraph(node, showPreview);
    node.onConfigure = chain(node.onConfigure, showOriginalValues);
    node.setSize([Math.max(MIN_WIDTH, node.size[0]), Math.max(MIN_HEIGHT, node.size[1])]);
}

/** The pack's event names no node, so it is shown by the node that is executing when it arrives. */
function listenForPreviewsWhileInGraph(node, showPreview) {
    const onPreview = ({ detail }) => {
        if (!detail?.image) return;
        if (app.graph?.getNodeById(app.runningNodeId) !== node) return;
        showPreview(detail.image);
    };
    const onAdded = node.onAdded;
    node.onAdded = function (...args) {
        api.addEventListener(PREVIEW_EVENT, onPreview);
        return onAdded?.apply(this, args);
    };
    const onRemoved = node.onRemoved;
    node.onRemoved = function (...args) {
        api.removeEventListener(PREVIEW_EVENT, onPreview);
        return onRemoved?.apply(this, args);
    };
}
