// Nodes 2.0-safe frontend for FL_ImageAdjuster (Compat). Same code as upstream.patch, keyed on the compatibility type.
import { app } from "../../../../scripts/app.js";
import { api } from "../../../../scripts/api.js";

function hideWidgetForGood(node, widget) {
    if (!widget) return;
    widget.hidden = true;
}

app.registerExtension({
    name: "ComfyCompatibilityNodes.comfyui_fill-nodes.FL_ImageAdjuster",
    async nodeCreated(node) {
        if (node.comfyClass === "FL_ImageAdjuster (Compat)") {
            addImageAdjusterUI(node);
        }
    }
});

function addImageAdjusterUI(node) {
    const MIN_WIDTH = 200;
    const MIN_HEIGHT = 300;
    const SLIDER_HEIGHT = 25;
    const PADDING = 0;

    // Default values for sliders
    const DEFAULT_VALUES = {
        hue: 0,
        saturation: 0,
        brightness: 0,
        contrast: 0,
        sharpness: 0
    };

    // Find and hide the original widgets
    const originalWidgets = {};
    ["hue", "saturation", "brightness", "contrast", "sharpness"].forEach(name => {
        const widget = node.widgets.find(w => w.name === name);
        if (widget) {
            originalWidgets[name] = widget;
            hideWidgetForGood(node, widget);
        }
    });

    // Create custom sliders
    const sliders = [
        createSlider("Hue", -180, 180, originalWidgets.hue),
        createSlider("Saturation", -100, 100, originalWidgets.saturation),
        createSlider("Brightness", -100, 100, originalWidgets.brightness),
        createSlider("Contrast", -100, 100, originalWidgets.contrast),
        createSlider("Sharpness", 0, 100, originalWidgets.sharpness)
    ];

    function createSlider(name, min, max, originalWidget) {
        const slider = node.addWidget("slider", name, originalWidget.value, (v) => {
            originalWidget.value = v;
            node.setDirtyCanvas(true);
        }, { min: min, max: max, step: 1 });
        return slider;
    }

    // Add reset button
    const resetButton = node.addWidget("button", "Reset", null, () => {
        resetSliders();
    });

    function resetSliders() {
        sliders.forEach(slider => {
            const defaultValue = DEFAULT_VALUES[slider.name.toLowerCase()];
            slider.value = defaultValue;
            slider.callback(defaultValue);
        });

        node.setDirtyCanvas(true);
        node.triggerSlot(0);
    }

    // Add image preview as a DOM widget so the frontend places it below the
    // widgets on both the classic canvas and Nodes 2.0.
    const img = document.createElement("img");
    img.style.cssText = "width:100%;height:100%;object-fit:contain;display:block;";
    const preview = node.addDOMWidget("preview", "img", img, {
        serialize: false,
        hideOnZoom: false,
        getMinHeight: () => 150
    });
    preview.serialize = false;

    // Listen for the image from the backend
    const onImage = (event) => {
        if (event.detail.image) {
            img.src = event.detail.image;
        }
    };
    api.addEventListener("fl_image_adjuster", onImage);
    const onRemoved = node.onRemoved;
    node.onRemoved = function () {
        api.removeEventListener("fl_image_adjuster", onImage);
        return onRemoved?.apply(this, arguments);
    };

    function updateNodeSize() {
        node.size[0] = Math.max(MIN_WIDTH, node.size[0]);
        node.size[1] = Math.max(MIN_HEIGHT, node.size[1]);
    }

    node.onResize = updateNodeSize;
    updateNodeSize();
}