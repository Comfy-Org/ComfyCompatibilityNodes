/* Derived from filliptm/ComfyUI_Fill-Nodes, Apache License 2.0 (see LICENSE). Modified by Comfy Compatibility to use canvas widgets. */
import { app } from "../../../../scripts/app.js";

app.registerExtension({
    name: "ComfyCompatibilityNodes.comfyui_fill-nodes.FL_GradGenerator",
    async nodeCreated(node) {
        if (node.comfyClass === "FL_GradGenerator (Compat)") {
            addGradientImageGenerator(node);
        }
    }
});

function addGradientImageGenerator(node) {
    const UI_OFFSET_X = 0;
    const UI_SCALE = 1;

    const PADDING = 10 * UI_SCALE;
    const EDITOR_HEIGHT = 180 * UI_SCALE;
    const GRADIENT_HEIGHT = 40 * UI_SCALE;
    const MARGIN = 7 * UI_SCALE;
    const COLOR_PREVIEW_SIZE = 30 * UI_SCALE;
    const SLIDER_HEIGHT = 20 * UI_SCALE;
    const COLOR_EDITOR_HEIGHT = (EDITOR_HEIGHT - GRADIENT_HEIGHT - MARGIN * 3) / UI_SCALE;

    let gradientColors = [
        { pos: 0, color: [255, 0, 0] },
        { pos: 0.5, color: [0, 255, 0] },
        { pos: 1, color: [0, 0, 255] }
    ];

    let selectedStop = gradientColors[0];
    let isMoving = false;
    let movingType = null;
    let activeSliderIndex = -1;
    let editorWidth = 0;

    const widthWidget = node.widgets.find(w => w.name === "width");
    const heightWidget = node.widgets.find(w => w.name === "height");
    const colorModeWidget = node.widgets.find(w => w.name === "color_mode");
    const interpolationWidget = node.widgets.find(w => w.name === "interpolation");
    const gradientColorsWidget = node.widgets.find(w => w.name === "gradient_colors");

    function parseGradientColors(value) {
        try {
            const stops = JSON.parse(value);
            if (Array.isArray(stops) && stops.length >= 2) return stops;
        } catch {}
        return null;
    }

    if (gradientColorsWidget && !parseGradientColors(gradientColorsWidget.value)) {
        gradientColorsWidget.value = JSON.stringify(gradientColors);
    }

    function loadFromWidget() {
        const stops = gradientColorsWidget && parseGradientColors(gradientColorsWidget.value);
        if (!stops) return;
        gradientColors = stops;
        selectedStop = gradientColors[0];
        node.setDirtyCanvas(true);
    }

    if (gradientColorsWidget) {
        const callback = gradientColorsWidget.callback;
        gradientColorsWidget.callback = function () {
            const result = callback?.apply(this, arguments);
            loadFromWidget();
            return result;
        };
    }

    const onConfigure = node.onConfigure;
    node.onConfigure = function () {
        const result = onConfigure?.apply(this, arguments);
        loadFromWidget();
        return result;
    };

    const addColorWidget = node.addWidget("button", "+", null, () => {
        const newPos = gradientColors.length > 0 ?
            (gradientColors[gradientColors.length - 1].pos + 1) / 2 : 0.5;
        gradientColors.push({ pos: newPos, color: [255, 255, 255] });
        updateColorOutput();
    });

    const removeColorWidget = node.addWidget("button", "-", null, () => {
        if (gradientColors.length > 2) {
            gradientColors = gradientColors.filter(stop => stop !== selectedStop);
            selectedStop = gradientColors[0];
            updateColorOutput();
        }
    });

    function updateColorOutput() {
        if (gradientColorsWidget) {
            gradientColorsWidget.value = JSON.stringify(gradientColors);
        }
        node.setDirtyCanvas(true);
    }

    function rgbToHex(r, g, b) {
        return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
    }

    function drawGradient(ctx, x, y, width, height) {
        const gradient = ctx.createLinearGradient(x, y, x + width, y);
        gradientColors.forEach(stop => {
            gradient.addColorStop(stop.pos, rgbToHex(...stop.color));
        });
        ctx.fillStyle = gradient;
        ctx.fillRect(x, y, width, height);
    }

    function drawColorEditor(ctx, x, y, width, height) {
        ctx.fillStyle = "rgba(30,30,30,0.8)";
        ctx.fillRect(x, y, width, height);

        ctx.fillStyle = rgbToHex(...selectedStop.color);
        ctx.fillRect(x + 10, y + 10, COLOR_PREVIEW_SIZE, COLOR_PREVIEW_SIZE);

        const sliderWidth = width - COLOR_PREVIEW_SIZE - 30;
        const sliderSpacing = (height - COLOR_PREVIEW_SIZE - 20) / 3;
        ["Red", "Green", "Blue"].forEach((label, index) => {
            const sliderY = y + COLOR_PREVIEW_SIZE + 20 + index * sliderSpacing;
            ctx.fillStyle = "#5e5e5e";
            ctx.fillRect(x + COLOR_PREVIEW_SIZE + 20, sliderY, sliderWidth, SLIDER_HEIGHT);
            ctx.fillStyle = "#" + "FF0000,00FF00,0000FF".split(",")[index];
            ctx.fillRect(x + COLOR_PREVIEW_SIZE + 20, sliderY, (sliderWidth * selectedStop.color[index]) / 255, SLIDER_HEIGHT);
            ctx.fillStyle = "white";
            ctx.fillText(`${label}: ${selectedStop.color[index]}`, x + COLOR_PREVIEW_SIZE + 20, sliderY - 5);

            if (isMoving && movingType === 'slider' && activeSliderIndex === index) {
                ctx.strokeStyle = "yellow";
                ctx.lineWidth = 2;
                ctx.strokeRect(x + COLOR_PREVIEW_SIZE + 19, sliderY - 1, sliderWidth + 2, SLIDER_HEIGHT + 2);
            }
        });
    }

    node.addCustomWidget({
        name: "gradient_editor",
        type: "fl_gradient_editor",
        serialize: false,
        computeSize: (width) => [width, EDITOR_HEIGHT],
        draw(ctx, node, widgetWidth, y) {
            const width = (widgetWidth - PADDING * 2) * UI_SCALE;
            editorWidth = width;

            ctx.save();
            ctx.translate(PADDING * UI_SCALE + UI_OFFSET_X, y);
            ctx.scale(UI_SCALE, UI_SCALE);

            drawGradient(ctx, 0, 0, width, GRADIENT_HEIGHT);
            ctx.strokeStyle = "#666";
            ctx.strokeRect(0, 0, width, GRADIENT_HEIGHT);

            gradientColors.forEach((stop) => {
                const x = stop.pos * width;
                ctx.fillStyle = rgbToHex(...stop.color);
                ctx.beginPath();
                ctx.moveTo(x, GRADIENT_HEIGHT);
                ctx.lineTo(x - 5, GRADIENT_HEIGHT + 10);
                ctx.lineTo(x + 5, GRADIENT_HEIGHT + 10);
                ctx.closePath();
                ctx.fill();
                ctx.strokeStyle = stop === selectedStop ? "white" : "#666";
                ctx.lineWidth = (isMoving && movingType === 'marker' && stop === selectedStop) ? 3 : 1;
                ctx.stroke();
            });

            drawColorEditor(ctx, 0, GRADIENT_HEIGHT + MARGIN, width, COLOR_EDITOR_HEIGHT);

            ctx.restore();
        },
        mouse(event, pos) {
            const localX = (pos[0] - PADDING * UI_SCALE - UI_OFFSET_X) / UI_SCALE;
            const localY = (pos[1] - this.y) / UI_SCALE;
            if (event.type === "pointerdown") onMouseDown(localX, localY);
            else if (event.type === "pointermove") onMouseMove(localX);
            else if (event.type === "pointerup") onMouseUp();
            return true;
        }
    });

    function onMouseDown(localX, localY) {
        const width = editorWidth;

        if (localY >= 0 && localY <= GRADIENT_HEIGHT + 10) {
            const clickedPos = localX / width;
            const clickedStop = gradientColors.find(stop =>
                Math.abs(stop.pos - clickedPos) < 0.05
            );

            if (clickedStop) {
                selectedStop = clickedStop;
                if (isMoving && movingType === 'marker') {
                    isMoving = false;
                    movingType = null;
                } else {
                    isMoving = true;
                    movingType = 'marker';
                }
            } else if (!isMoving) {
                const newStop = { pos: clickedPos, color: [255, 255, 255] };
                gradientColors.push(newStop);
                gradientColors.sort((a, b) => a.pos - b.pos);
                selectedStop = newStop;
            }
            updateColorOutput();
        } else if (localY >= GRADIENT_HEIGHT + MARGIN) {
            const sliderSpacing = (COLOR_EDITOR_HEIGHT - COLOR_PREVIEW_SIZE - 20) / 3;
            const sliderY = localY - (GRADIENT_HEIGHT + MARGIN + COLOR_PREVIEW_SIZE + 20);
            if (sliderY >= 0 && sliderY <= 3 * sliderSpacing && localX >= COLOR_PREVIEW_SIZE + 20 && localX <= width - 10) {
                const clickedSliderIndex = Math.floor(sliderY / sliderSpacing);
                if (isMoving && movingType === 'slider' && activeSliderIndex === clickedSliderIndex) {
                    isMoving = false;
                    movingType = null;
                    activeSliderIndex = -1;
                } else {
                    isMoving = true;
                    movingType = 'slider';
                    activeSliderIndex = clickedSliderIndex;
                    updateSliderValue(localX);
                }
            }
        }

        node.setDirtyCanvas(true);
    }

    function onMouseMove(localX) {
        if (isMoving) {
            const width = editorWidth;
            if (movingType === 'marker') {
                selectedStop.pos = Math.max(0, Math.min(1, localX / width));
                gradientColors.sort((a, b) => a.pos - b.pos);
            } else if (movingType === 'slider') {
                updateSliderValue(localX);
            }
            updateColorOutput();
        }
    }

    function onMouseUp() {
        if (isMoving) {
            isMoving = false;
            movingType = null;
            activeSliderIndex = -1;
            updateColorOutput();
        }
    }

    function updateSliderValue(x) {
        const width = editorWidth;
        const sliderWidth = width - COLOR_PREVIEW_SIZE - 30;
        const sliderValue = Math.max(0, Math.min(255, Math.floor(((x - COLOR_PREVIEW_SIZE - 20) / sliderWidth) * 255)));
        selectedStop.color[activeSliderIndex] = sliderValue;
        updateColorOutput();
    }

    node.onResize = function() {
        this.setDirtyCanvas(true);
    };

    node.setSize([280, 400]);
}
