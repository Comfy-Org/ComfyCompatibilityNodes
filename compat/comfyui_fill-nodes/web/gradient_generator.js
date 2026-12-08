// Nodes 2.0-safe frontend for FL_GradGenerator (Compat). Same code as upstream.patch, keyed on the compatibility type.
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
    const GRADIENT_HEIGHT = 40;
    const MARGIN = 7;
    const COLOR_PREVIEW_SIZE = 30;
    const SLIDER_HEIGHT = 20;

    let gradientColors = [
        { pos: 0, color: [255, 0, 0] },
        { pos: 0.5, color: [0, 255, 0] },
        { pos: 1, color: [0, 0, 255] }
    ];

    let selectedStop = gradientColors[0];
    let isMoving = false;
    let movingType = null; // 'marker' or 'slider'
    let activeSliderIndex = -1;

    // Find existing widgets
    const gradientColorsWidget = node.widgets.find(w => w.name === "gradient_colors");

    function parseGradientColors(value) {
        try {
            const stops = JSON.parse(value);
            if (Array.isArray(stops) && stops.length >= 2) return stops;
        } catch {}
        return null;
    }

    // Initialize gradient_colors widget; a loaded workflow restores its own
    // value in onConfigure below.
    if (gradientColorsWidget && !parseGradientColors(gradientColorsWidget.value)) {
        gradientColorsWidget.value = JSON.stringify(gradientColors);
    }

    function loadFromWidget() {
        const stops = gradientColorsWidget && parseGradientColors(gradientColorsWidget.value);
        if (!stops) return;
        gradientColors = stops;
        selectedStop = gradientColors[0];
        redraw();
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

    // Add custom widgets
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

    // The editor is a DOM widget with its own canvas and pointer events, so it
    // works on the classic canvas and on Nodes 2.0 alike.
    const canvas = document.createElement("canvas");
    canvas.className = "fl-gradient-editor";
    canvas.style.cssText = "width:100%;height:100%;display:block;touch-action:none;";
    const editorWidget = node.addDOMWidget("gradient_editor", "canvas", canvas, {
        serialize: false,
        hideOnZoom: false,
        getMinHeight: () => 200
    });
    editorWidget.serialize = false;

    function canvasWidth() {
        return canvas.clientWidth;
    }

    function canvasHeight() {
        return canvas.clientHeight;
    }

    function redraw() {
        const ratio = window.devicePixelRatio || 1;
        const width = canvasWidth();
        const height = canvasHeight();
        if (!width || !height) return;
        if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
            canvas.width = Math.round(width * ratio);
            canvas.height = Math.round(height * ratio);
        }
        const ctx = canvas.getContext("2d");
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
        ctx.clearRect(0, 0, width, height);
        ctx.font = "12px Arial";

        // Draw gradient preview
        drawGradient(ctx, 0, 0, width, GRADIENT_HEIGHT);
        ctx.strokeStyle = "#666";
        ctx.lineWidth = 1;
        ctx.strokeRect(0, 0, width, GRADIENT_HEIGHT);

        // Draw color stops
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

        // Draw color editor
        drawColorEditor(ctx, 0, GRADIENT_HEIGHT + MARGIN, width, editorHeight());
    }

    new ResizeObserver(redraw).observe(canvas);

    function editorHeight() {
        return canvasHeight() - GRADIENT_HEIGHT - MARGIN;
    }

    function updateColorOutput() {
        if (gradientColorsWidget) {
            gradientColorsWidget.value = JSON.stringify(gradientColors);
        }
        redraw();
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

        // Draw color preview
        ctx.fillStyle = rgbToHex(...selectedStop.color);
        ctx.fillRect(x + 10, y + 10, COLOR_PREVIEW_SIZE, COLOR_PREVIEW_SIZE);

        // Draw RGB sliders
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

            // Highlight active slider
            if (isMoving && movingType === 'slider' && activeSliderIndex === index) {
                ctx.strokeStyle = "yellow";
                ctx.lineWidth = 2;
                ctx.strokeRect(x + COLOR_PREVIEW_SIZE + 19, sliderY - 1, sliderWidth + 2, SLIDER_HEIGHT + 2);
            }
        });
    }

    function localPoint(event) {
        const rect = canvas.getBoundingClientRect();
        return [
            (event.clientX - rect.left) * canvasWidth() / rect.width,
            (event.clientY - rect.top) * canvasHeight() / rect.height
        ];
    }

    canvas.addEventListener("pointerdown", (event) => {
        if (event.button !== 0) return;
        event.stopPropagation();
        event.preventDefault();
        canvas.setPointerCapture(event.pointerId);
        const width = canvasWidth();
        const [localX, localY] = localPoint(event);

        if (localY >= 0 && localY <= GRADIENT_HEIGHT + 10) {
            const clickedPos = Math.max(0, Math.min(1, localX / width));
            const clickedStop = gradientColors.find(stop =>
                Math.abs(stop.pos - clickedPos) < 0.05
            );

            if (clickedStop) {
                selectedStop = clickedStop;
                isMoving = true;
                movingType = 'marker';
            } else {
                // Add new color stop
                const newStop = { pos: clickedPos, color: [255, 255, 255] };
                gradientColors.push(newStop);
                gradientColors.sort((a, b) => a.pos - b.pos);
                selectedStop = newStop;
            }
            updateColorOutput();
        } else if (localY >= GRADIENT_HEIGHT + MARGIN) {
            const sliderSpacing = (editorHeight() - COLOR_PREVIEW_SIZE - 20) / 3;
            const sliderY = localY - (GRADIENT_HEIGHT + MARGIN + COLOR_PREVIEW_SIZE + 20);
            if (sliderY >= 0 && sliderY <= 3 * sliderSpacing && localX >= COLOR_PREVIEW_SIZE + 20 && localX <= width - 10) {
                isMoving = true;
                movingType = 'slider';
                activeSliderIndex = Math.min(2, Math.floor(sliderY / sliderSpacing));
                updateSliderValue(localX);
            }
        }
        redraw();
    });

    canvas.addEventListener("pointermove", (event) => {
        if (!isMoving) return;
        event.stopPropagation();
        const [localX] = localPoint(event);
        if (movingType === 'marker') {
            selectedStop.pos = Math.max(0, Math.min(1, localX / canvasWidth()));
            gradientColors.sort((a, b) => a.pos - b.pos);
        } else if (movingType === 'slider') {
            updateSliderValue(localX);
        }
        updateColorOutput();
    });

    function endMove(event) {
        if (canvas.hasPointerCapture(event.pointerId)) {
            canvas.releasePointerCapture(event.pointerId);
        }
        if (isMoving) {
            isMoving = false;
            movingType = null;
            activeSliderIndex = -1;
            updateColorOutput();
        }
    }

    canvas.addEventListener("pointerup", endMove);
    canvas.addEventListener("pointercancel", endMove);

    function updateSliderValue(x) {
        const width = canvasWidth();
        const sliderWidth = width - COLOR_PREVIEW_SIZE - 30;
        const sliderValue = Math.max(0, Math.min(255, Math.floor(((x - COLOR_PREVIEW_SIZE - 20) / sliderWidth) * 255)));
        selectedStop.color[activeSliderIndex] = sliderValue;
        updateColorOutput();
    }

    node.setSize([280, 400]); // Adjusted initial size
}