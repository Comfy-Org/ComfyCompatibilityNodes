/* Derived from filliptm/ComfyUI_Fill-Nodes, Apache License 2.0 (see LICENSE). Modified by Comfy Compatibility to use canvas widgets. */
import { app } from "../../../../scripts/app.js";
import { chain } from "./chain.js";

app.registerExtension({
    name: "ComfyCompatibilityNodes.comfyui_fill-nodes.FL_GradGenerator",
    nodeCreated(node) {
        if (node.comfyClass === "FL_GradGenerator (Compat)") {
            addGradientImageGenerator(node);
        }
    }
});

const PADDING = 10;
const EDITOR_HEIGHT = 180;
const GRADIENT_HEIGHT = 40;
const MARKER_HEIGHT = 10;
const MARGIN = 7;
const COLOR_PREVIEW_SIZE = 30;
const COLOR_EDITOR_Y = GRADIENT_HEIGHT + MARGIN;
const COLOR_EDITOR_HEIGHT = EDITOR_HEIGHT - GRADIENT_HEIGHT - MARGIN * 3;
const SLIDER_X = COLOR_PREVIEW_SIZE + 20;
const SLIDERS_TOP = COLOR_PREVIEW_SIZE + 20;
const SLIDER_HEIGHT = 20;
const SLIDER_SPACING = (COLOR_EDITOR_HEIGHT - SLIDERS_TOP) / 3;
const CHANNELS = [
    { label: "Red", color: "#FF0000" },
    { label: "Green", color: "#00FF00" },
    { label: "Blue", color: "#0000FF" }
];

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const byPos = (a, b) => a.pos - b.pos;
const sliderWidth = (width) => width - SLIDER_X - 10;

function defaultGradientColors() {
    return [
        { pos: 0, color: [255, 0, 0] },
        { pos: 0.5, color: [0, 255, 0] },
        { pos: 1, color: [0, 0, 255] }
    ];
}

function isUsableStop(stop) {
    return Number.isFinite(stop?.pos) && Array.isArray(stop.color) &&
        stop.color.length >= 3 && stop.color.slice(0, 3).every(Number.isFinite);
}

function parseGradientColors(value) {
    let saved;
    try {
        saved = JSON.parse(value);
    } catch {
        return null;
    }
    if (!Array.isArray(saved)) return null;
    const stops = saved.filter(isUsableStop)
        .map(stop => ({
            pos: clamp(stop.pos, 0, 1),
            color: stop.color.slice(0, 3).map(c => clamp(c, 0, 255))
        }))
        .sort(byPos);
    return stops.length >= 2 ? stops : null;
}

function rgbToHex(r, g, b) {
    return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

function addGradientImageGenerator(node) {
    const gradientColorsWidget = node.widgets.find(w => w.name === "gradient_colors");
    if (!gradientColorsWidget) return;

    let gradientColors;
    let selectedStop;
    let drag = null;
    let editorArea = null;

    function updateColorOutput() {
        gradientColorsWidget.value = JSON.stringify(gradientColors);
        node.setDirtyCanvas(true);
    }

    function loadFromWidget() {
        gradientColors = parseGradientColors(gradientColorsWidget.value) ?? defaultGradientColors();
        selectedStop = gradientColors[0];
        updateColorOutput();
    }

    loadFromWidget();
    gradientColorsWidget.callback = chain(gradientColorsWidget.callback, loadFromWidget);
    node.onConfigure = chain(node.onConfigure, loadFromWidget);

    node.addWidget("button", "+", null, () => {
        gradientColors.push({ pos: (gradientColors.at(-1).pos + 1) / 2, color: [255, 255, 255] });
        updateColorOutput();
    });

    node.addWidget("button", "-", null, () => {
        if (gradientColors.length > 2) {
            gradientColors = gradientColors.filter(stop => stop !== selectedStop);
            selectedStop = gradientColors[0];
            updateColorOutput();
        }
    });

    function drawGradient(ctx, width) {
        const gradient = ctx.createLinearGradient(0, 0, width, 0);
        gradientColors.forEach(stop => {
            gradient.addColorStop(stop.pos, rgbToHex(...stop.color));
        });
        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, GRADIENT_HEIGHT);
        ctx.strokeStyle = "#666";
        ctx.strokeRect(0, 0, width, GRADIENT_HEIGHT);
    }

    function drawMarkers(ctx, width) {
        gradientColors.forEach(stop => {
            const x = stop.pos * width;
            ctx.fillStyle = rgbToHex(...stop.color);
            ctx.beginPath();
            ctx.moveTo(x, GRADIENT_HEIGHT);
            ctx.lineTo(x - 5, GRADIENT_HEIGHT + MARKER_HEIGHT);
            ctx.lineTo(x + 5, GRADIENT_HEIGHT + MARKER_HEIGHT);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = stop === selectedStop ? "white" : "#666";
            ctx.lineWidth = drag?.kind === "marker" && stop === selectedStop ? 3 : 1;
            ctx.stroke();
        });
    }

    function drawColorEditor(ctx, width) {
        ctx.fillStyle = "rgba(30,30,30,0.8)";
        ctx.fillRect(0, COLOR_EDITOR_Y, width, COLOR_EDITOR_HEIGHT);

        ctx.fillStyle = rgbToHex(...selectedStop.color);
        ctx.fillRect(10, COLOR_EDITOR_Y + 10, COLOR_PREVIEW_SIZE, COLOR_PREVIEW_SIZE);

        const barWidth = sliderWidth(width);
        CHANNELS.forEach(({ label, color }, channel) => {
            const sliderY = COLOR_EDITOR_Y + SLIDERS_TOP + channel * SLIDER_SPACING;
            ctx.fillStyle = "#5e5e5e";
            ctx.fillRect(SLIDER_X, sliderY, barWidth, SLIDER_HEIGHT);
            ctx.fillStyle = color;
            ctx.fillRect(SLIDER_X, sliderY, (barWidth * selectedStop.color[channel]) / 255, SLIDER_HEIGHT);
            ctx.fillStyle = "white";
            ctx.fillText(`${label}: ${selectedStop.color[channel]}`, SLIDER_X, sliderY - 5);

            if (drag?.kind === "slider" && drag.channel === channel) {
                ctx.strokeStyle = "yellow";
                ctx.lineWidth = 2;
                ctx.strokeRect(SLIDER_X - 1, sliderY - 1, barWidth + 2, SLIDER_HEIGHT + 2);
            }
        });
    }

    node.addCustomWidget({
        name: "gradient_editor",
        type: "fl_gradient_editor",
        serialize: false,
        computeSize: (width) => [width, EDITOR_HEIGHT],
        draw(ctx, _node, widgetWidth, y) {
            const width = widgetWidth - PADDING * 2;
            editorArea = { y, width };

            ctx.save();
            ctx.translate(PADDING, y);
            drawGradient(ctx, width);
            drawMarkers(ctx, width);
            drawColorEditor(ctx, width);
            ctx.restore();
        },
        mouse(event, pos) {
            if (!editorArea) return false;
            const localX = pos[0] - PADDING;
            const localY = pos[1] - editorArea.y;
            if (event.type === "pointerdown") press(localX, localY);
            else if (event.type === "pointermove") dragTo(localX);
            else if (event.type === "pointerup") release();
            return true;
        }
    });

    function setChannel(channel, x) {
        const value = Math.floor(((x - SLIDER_X) / sliderWidth(editorArea.width)) * 255);
        selectedStop.color[channel] = clamp(value, 0, 255);
    }

    function press(localX, localY) {
        drag = null;
        const { width } = editorArea;

        if (localY >= 0 && localY <= GRADIENT_HEIGHT + MARKER_HEIGHT) {
            const clickedPos = clamp(localX / width, 0, 1);
            const clickedStop = gradientColors.find(stop => Math.abs(stop.pos - clickedPos) < 0.05);
            if (clickedStop) {
                selectedStop = clickedStop;
                drag = { kind: "marker" };
            } else {
                selectedStop = { pos: clickedPos, color: [255, 255, 255] };
                gradientColors.push(selectedStop);
                gradientColors.sort(byPos);
            }
            updateColorOutput();
            return;
        }

        const sliderY = localY - COLOR_EDITOR_Y - SLIDERS_TOP;
        if (sliderY >= 0 && sliderY < 3 * SLIDER_SPACING &&
            localX >= SLIDER_X && localX <= SLIDER_X + sliderWidth(width)) {
            drag = { kind: "slider", channel: Math.floor(sliderY / SLIDER_SPACING) };
            setChannel(drag.channel, localX);
            updateColorOutput();
        }
    }

    function dragTo(localX) {
        if (!drag) return;
        if (drag.kind === "marker") {
            selectedStop.pos = clamp(localX / editorArea.width, 0, 1);
            gradientColors.sort(byPos);
        } else {
            setChannel(drag.channel, localX);
        }
        updateColorOutput();
    }

    function release() {
        if (!drag) return;
        drag = null;
        node.setDirtyCanvas(true);
    }

    node.setSize([280, Math.max(400, node.computeSize()[1])]);
}
