/* Derived from Deno2026/comfyui-deno-custom-nodes web/js/deno_extra_nodes.js at e5b4fe12, GNU General Public License v3.0 (see LICENSE). Modified by Comfy Compatibility: the loader shared by the Multi Image Loader and H3 Reference Image Loader stand-ins (the pack's setupMultiImageLoader). It registers nothing; each stand-in module registers its own type and passes the pack's options. It carries the upstream patch's widget sync (onConfigure, and a sync after each programmatic set of image_paths/disabled_image_paths, chained onto the callback that the frontend's DOM widget setter calls) so cards and count follow undo, paste and programmatic changes without drawing; it pushes its count to both the original and the stand-in LTX Sequencer; middle-button pan uses pointer capture on the panel and the folder browser re-lays out on a ResizeObserver; image paste follows image_paste.js; every user edit of the paths (toggle, reorder, remove, clear, upload, paste, drop, input-folder pick) is one undo step (undo_step.js); the H3 audio panel is passed in as options.setupReferenceAudio. */
import { app } from "../../../scripts/app.js";
import { api } from "../../../scripts/api.js";
import { installNodeImagePaste } from "./image_paste.js";
import { asUndoStep } from "./undo_step.js";

const SEQUENCER_NODES = ["DenoLTXSequencer", "DenoLTXSequencer (Compat)"];

const LOADER_MIN_SIZE = [360, 520];

const H3_REFERENCE_CARD_PREVIEW_HEIGHT = 96;

const LOADER_PANEL_MIN_HEIGHT = 320;

const LOADER_PANEL_WIDGET_EXTRA_HEIGHT = 12;

const LOADER_PANEL_WRAPPER_COMPENSATION = 4;

const LOADER_KEEP_INPUT_RATIO_MODE = "Keep Input Ratio";

const LOADER_PRESET_MODE = "Preset Ratio";

const LOADER_MANUAL_MODE = "Manual Input";



export function patchMultiImageLoader(nodeType, options = {}) {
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

    const onNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
        const result = onNodeCreated?.apply(this, arguments);
        setupMultiImageLoader(this, options);
        return result;
    };
}

function normalizeLoaderMinSize(minSize) {
    const width = Number(minSize?.[0]);
    const height = Number(minSize?.[1]);
    return [
        Number.isFinite(width) && width > 0 ? width : LOADER_MIN_SIZE[0],
        Number.isFinite(height) && height > 0 ? height : LOADER_MIN_SIZE[1],
    ];
}

function resolveLoaderAspectCardLayout(width, height, previewHeight = H3_REFERENCE_CARD_PREVIEW_HEIGHT) {
    const sourceWidth = Number(width);
    const sourceHeight = Number(height);
    const requestedHeight = Number(previewHeight);
    const displayHeight = Number.isFinite(requestedHeight) && requestedHeight > 0
        ? requestedHeight
        : H3_REFERENCE_CARD_PREVIEW_HEIGHT;
    const validSourceSize = Number.isFinite(sourceWidth)
        && sourceWidth > 0
        && Number.isFinite(sourceHeight)
        && sourceHeight > 0;
    const aspectRatio = validSourceSize ? sourceWidth / sourceHeight : 1;
    return {
        validSourceSize,
        width: Math.round(displayHeight * aspectRatio * 1000) / 1000,
        height: displayHeight,
        aspectRatio: validSourceSize ? `${sourceWidth} / ${sourceHeight}` : "1 / 1",
    };
}

function resolveLoaderNodeSize(
    currentSize,
    minSize = LOADER_MIN_SIZE,
    { migrateLegacyDefault = false, legacyDefaultHeight = null } = {},
) {
    const [minWidth, minHeight] = normalizeLoaderMinSize(minSize);
    const currentWidth = Number(currentSize?.[0]);
    const currentHeight = Number(currentSize?.[1]);
    const width = Math.max(Number.isFinite(currentWidth) ? currentWidth : 0, minWidth);
    const legacyHeight = Number(legacyDefaultHeight);
    const shouldCompactLegacyDefault = Boolean(
        migrateLegacyDefault
        && Number.isFinite(currentHeight)
        && Number.isFinite(legacyHeight)
        && minHeight < legacyHeight
        && Math.abs(currentHeight - legacyHeight) <= 1
    );
    const height = shouldCompactLegacyDefault
        ? minHeight
        : Math.max(Number.isFinite(currentHeight) ? currentHeight : 0, minHeight);
    return [width, height];
}

function shouldApplyLoaderNodeSize(currentSize, nextSize, tolerance = 1) {
    if (!Array.isArray(currentSize)) {
        return true;
    }
    const allowedDelta = Math.max(0, Number(tolerance) || 0);
    return nextSize.some((value, index) => {
        const currentValue = Number(currentSize[index]);
        return !Number.isFinite(currentValue) || Math.abs(currentValue - value) > allowedDelta;
    });
}

function installLoaderCanvasNavigation(root) {
    // DOM widgets sit above LiteGraph's canvas. Keep ComfyUI's global canvas
    // gestures available over both image loaders; use the visible grid
    // scrollbar when local card-list scrolling is needed.
    root.addEventListener("wheel", (event) => {
        const canvasElement = app.canvas?.canvas;
        if (!canvasElement) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        canvasElement.dispatchEvent(new WheelEvent("wheel", {
            bubbles: true,
            cancelable: true,
            view: window,
            deltaX: event.deltaX,
            deltaY: event.deltaY,
            deltaZ: event.deltaZ,
            deltaMode: event.deltaMode,
            screenX: event.screenX,
            screenY: event.screenY,
            clientX: event.clientX,
            clientY: event.clientY,
            ctrlKey: event.ctrlKey,
            altKey: event.altKey,
            shiftKey: event.shiftKey,
            metaKey: event.metaKey,
        }));
    }, { passive: false });

    let activePanCleanup = null;
    root.addEventListener("pointerdown", (event) => {
        if (event.button !== 1 || event.target?.closest?.("input, textarea, [contenteditable='true']")) {
            return;
        }
        const canvas = app.canvas;
        if (!canvas?.ds?.offset) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
        activePanCleanup?.();
        let lastX = event.clientX;
        let lastY = event.clientY;
        const move = (moveEvent) => {
            const scale = canvas.ds.scale || 1;
            canvas.ds.offset[0] += (moveEvent.clientX - lastX) / scale;
            canvas.ds.offset[1] += (moveEvent.clientY - lastY) / scale;
            lastX = moveEvent.clientX;
            lastY = moveEvent.clientY;
            if (canvas.setDirty) {
                canvas.setDirty(true, true);
            } else {
                app.graph?.setDirtyCanvas?.(true, true);
            }
        };
        const pointerId = event.pointerId;
        const up = () => {
            root.removeEventListener("pointermove", move, true);
            root.removeEventListener("pointerup", up, true);
            root.removeEventListener("pointercancel", up, true);
            root.removeEventListener("lostpointercapture", up, true);
            if (root.hasPointerCapture?.(pointerId)) {
                root.releasePointerCapture(pointerId);
            }
            if (activePanCleanup === up) {
                activePanCleanup = null;
            }
        };
        activePanCleanup = up;
        try {
            root.setPointerCapture(pointerId);
        } catch (_err) {
            activePanCleanup = null;
            return;
        }
        root.addEventListener("pointermove", move, true);
        root.addEventListener("pointerup", up, true);
        root.addEventListener("pointercancel", up, true);
        root.addEventListener("lostpointercapture", up, true);
    }, true);

    root.addEventListener("auxclick", (event) => {
        if (event.button !== 1 || event.target?.closest?.("input, textarea, [contenteditable='true']")) {
            return;
        }
        event.preventDefault();
        event.stopPropagation();
    }, true);

    return () => {
        activePanCleanup?.();
        activePanCleanup = null;
    };
}

function setupMultiImageLoader(node, options = {}) {
    const pathsWidget = getWidget(node, "image_paths");
    const disabledWidget = getWidget(node, "disabled_image_paths");
    if (!pathsWidget || node.__denoLoaderReady) {
        return;
    }

    node.__denoLoaderReady = true;
    hideSerializedWidget(pathsWidget);
    if (disabledWidget) {
        hideSerializedWidget(disabledWidget);
    }
    const outputSizeHintEnabled = options.outputSizeHint !== false;
    const sequencerNotificationsEnabled = options.notifySequencers !== false;
    const maxImages = Number.isFinite(Number(options.maxImages))
        ? Math.max(1, Math.floor(Number(options.maxImages)))
        : null;
    const loaderMinSize = normalizeLoaderMinSize(options.minSize);
    const preserveCardAspectRatio = options.preserveCardAspectRatio === true;
    const cardPreviewHeight = resolveLoaderAspectCardLayout(1, 1, options.cardPreviewHeight).height;
    const legacyDefaultHeight = Number(options.legacyDefaultHeight);
    const layoutVersionProperty = String(options.layoutVersionProperty || "").trim();
    const layoutVersion = Number(options.layoutVersion) || 0;

    node._denoUpdateLoaderVisibility = function () {
        const mode = getWidget(this, "mode")?.value ?? LOADER_KEEP_INPUT_RATIO_MODE;
        toggleWidgetVisibility(getWidget(this, "ratio_preset"), mode === LOADER_PRESET_MODE);
        toggleWidgetVisibility(getWidget(this, "megapixels"), mode === LOADER_PRESET_MODE || mode === LOADER_KEEP_INPUT_RATIO_MODE);
        toggleWidgetVisibility(getWidget(this, "width"), mode === LOADER_MANUAL_MODE);
        toggleWidgetVisibility(getWidget(this, "height"), mode === LOADER_MANUAL_MODE);
        this.setDirtyCanvas?.(true, true);
    };

    const container = document.createElement("div");
    container.dataset.denoLoaderLayout = "fluid-v1";
    container.style.cssText = `
        width: 100%;
        height: calc(100% + ${LOADER_PANEL_WRAPPER_COMPENSATION}px);
        min-height: ${LOADER_PANEL_MIN_HEIGHT}px;
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 10px;
        box-sizing: border-box;
        background: rgba(4, 8, 7, 0.96);
        border: 1px solid rgba(72, 255, 132, 0.28);
        border-radius: 12px;
        pointer-events: auto;
        overflow: hidden;
    `;
    const cleanupLoaderCanvasNavigation = installLoaderCanvasNavigation(container);

    const topBar = document.createElement("div");
    topBar.style.cssText = "display:flex; gap:8px; align-items:center;";

    const uploadBtn = createActionButton("Upload");
    const inputFolderBtn = options.inputFolderBrowser ? createActionButton("Input Folder") : null;
    const clearBtn = createActionButton("Clear", true);
    topBar.append(uploadBtn);
    if (inputFolderBtn) {
        topBar.append(inputFolderBtn);
    }
    topBar.append(clearBtn);

    const countLabel = document.createElement("div");
    countLabel.style.cssText = "margin-left:auto; color:#94f7af; font:600 11px sans-serif;";
    topBar.appendChild(countLabel);

    const hint = document.createElement("div");
    hint.style.cssText = "color:#7dcf92; font:11px sans-serif; opacity:0.85;";
    hint.textContent = options.hint || (inputFolderBtn
        ? "Click thumbnails to enable/disable; drag cards to reorder. Add images with Upload, Ctrl+V, or Input Folder."
        : "Click thumbnails to enable/disable; drag cards to reorder. Add images with Upload, Ctrl+V, or file drop.");

    const grid = document.createElement("div");
    grid.dataset.denoLoaderGalleryLayout = preserveCardAspectRatio ? "source-aspect-v1" : "uniform-grid-v1";
    const galleryLayoutCss = preserveCardAspectRatio
        ? `
            display: flex;
            flex-wrap: wrap;
            align-items: flex-start;
        `
        : `
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(92px, 1fr));
        `;
    grid.style.cssText = `
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        ${galleryLayoutCss}
        gap: 10px;
        align-content: start;
        padding-right: 4px;
    `;

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";
    fileInput.multiple = true;
    fileInput.style.display = "none";

    container.append(topBar, hint, grid, fileInput);
    let audioExtraHeight = 0;
    let previousContentMinHeight = null;
    let pendingContentHeight = null;
    node.addDOMWidget("loader_panel", "deno_multi_image_loader", container, {
        serialize: false,
        getMinHeight: () => LOADER_PANEL_MIN_HEIGHT + LOADER_PANEL_WIDGET_EXTRA_HEIGHT + audioExtraHeight,
    });

    // Keep the gallery's existing space when the bounded audio list expands.
    // Native computeSize includes both the widget and its growing output stack.
    node.__denoBeginLoaderContentChange = function () {
        pendingContentHeight ??= Number(this.size?.[1]) || null;
    };
    node.__denoUpdateLoaderAudioHeight = function (height, { reset = false } = {}) {
        if (reset) {
            previousContentMinHeight = null;
            pendingContentHeight = null;
        }
        if (!Number.isFinite(height) || height <= 0) return;
        audioExtraHeight = Math.max(0, Math.ceil(height) - 33);
        const computedHeight = this.computeSize?.()[1];
        if (!Number.isFinite(computedHeight)) return;
        const minHeight = Math.max(loaderMinSize[1], computedHeight);
        // addOutput may already expand the native node before this frame.
        const currentHeight = pendingContentHeight ?? (Number(this.size?.[1]) || minHeight);
        pendingContentHeight = null;
        const delta = previousContentMinHeight == null ? 0 : minHeight - previousContentMinHeight;
        previousContentMinHeight = minHeight;
        const nextSize = [Math.max(Number(this.size?.[0]) || 0, loaderMinSize[0]),
            Math.max(minHeight, currentHeight + delta)];
        if (shouldApplyLoaderNodeSize(this.size, nextSize)) {
            this.setSize?.(nextSize);
            this.setDirtyCanvas?.(true, true);
        }
    };

    node.__denoApplyLoaderSize = function ({ migrateLegacyDefault = false } = {}) {
        const nextSize = resolveLoaderNodeSize(this.size, loaderMinSize, {
            migrateLegacyDefault,
            legacyDefaultHeight,
        });
        if (shouldApplyLoaderNodeSize(this.size, nextSize)) {
            if (typeof this.setSize === "function") {
                this.setSize(nextSize);
            } else {
                this.size = nextSize;
            }
        }
        if (layoutVersionProperty && layoutVersion > 0) {
            this.properties ||= {};
            this.properties[layoutVersionProperty] = layoutVersion;
        }
        this.setDirtyCanvas?.(true, true);
    };
    node.__denoApplyLoaderSize();

    let draggedCard = null;
    let placeholder = null;
    let isReordering = false;
    let suppressToggleUntil = 0;
    let renderedPathsValue = null;
    let renderedDisabledValue = null;
    let writingWidgets = false;

    for (const currentWidget of node.widgets || []) {
        if (currentWidget.__denoLoaderWrapped) {
            continue;
        }
        const originalCallback = currentWidget.callback;
        currentWidget.callback = function (value) {
            const result = originalCallback?.apply(this, arguments);
            node._denoUpdateLoaderVisibility?.();
            refreshOutputSizeHint();
            return result;
        };
        currentWidget.__denoLoaderWrapped = true;
    }

    function getPaths() {
        return (pathsWidget.value || "")
            .split("\n")
            .map((entry) => entry.trim())
            .filter(Boolean);
    }

    function getDisabledPaths() {
        return (disabledWidget?.value || "").split("\n").map((entry) => entry.trim()).filter(Boolean);
    }

    function getEnabledPaths() {
        const disabled = new Set(getDisabledPaths());
        return getPaths().filter((path) => !disabled.has(path));
    }

    function syncEnabledCardStates() {
        const paths = getPaths();
        const disabled = new Set(getDisabledPaths());
        let outputIndex = 0;
        for (const card of Array.from(grid.children).filter((child) => child.dataset?.path)) {
            const isDisabled = disabled.has(card.dataset.path);
            card.dataset.denoDisabled = String(isDisabled);
            card.setAttribute("aria-pressed", String(!isDisabled));
            card.title = `${card.dataset.path}\nClick to ${isDisabled ? "enable" : "disable"}`;
            card.querySelector("img").style.opacity = isDisabled ? "0.78" : "1";
            card.querySelector("[data-deno-disabled-pill]").style.display = isDisabled ? "block" : "none";
            const badge = card.querySelector("[data-deno-output-index]");
            badge.textContent = isDisabled ? "" : String(++outputIndex);
            badge.style.display = isDisabled ? "none" : "block";
        }
        const count = paths.filter((path) => !disabled.has(path)).length;
        countLabel.textContent = `${count}/${paths.length} enabled`;
        countLabel.title = maxImages === null ? "Enabled images / saved images" : `Up to ${maxImages} saved reference images`;
        if (node._denoImageCount !== count) {
            node._denoImageCount = count;
            if (sequencerNotificationsEnabled) {
                notifyConnectedSequencers(node, count);
            }
        }
        renderedPathsValue = pathsWidget.value;
        renderedDisabledValue = disabledWidget?.value;
    }

    const setDisabledPaths = asUndoStep(() => node.graph, writeDisabledPaths);
    const setPaths = asUndoStep(() => node.graph, writePaths);

    function writeWidgets(write) {
        writingWidgets = true;
        try {
            write();
        } finally {
            writingWidgets = false;
        }
    }

    function syncUnlessWriting() {
        if (!writingWidgets) {
            syncLoaderStateFromWidget();
        }
    }

    function writeDisabledPaths(paths) {
        if (!disabledWidget) {
            showLoaderToast("Restart ComfyUI and refresh this page to enable image toggles.");
            return;
        }
        const currentPaths = new Set(getPaths());
        writeWidgets(() => {
            disabledWidget.value = [...new Set(paths)].filter((path) => currentPaths.has(path)).join("\n");
            disabledWidget.callback?.(disabledWidget.value);
        });
        syncEnabledCardStates();
        node.setDirtyCanvas?.(true, true);
        app.graph?.setDirtyCanvas?.(true, true);
        refreshOutputSizeHint();
    }

    function writePaths(paths) {
        const deduped = paths.filter(Boolean);
        writeWidgets(() => {
            pathsWidget.value = deduped.join("\n");
            if (disabledWidget) {
                const currentPaths = new Set(deduped);
                disabledWidget.value = getDisabledPaths().filter((path) => currentPaths.has(path)).join("\n");
                disabledWidget.callback?.(disabledWidget.value);
            }
            pathsWidget.callback?.(pathsWidget.value);
        });
        node.setDirtyCanvas?.(true, true);
        app.graph?.setDirtyCanvas?.(true, true);
        render();
        refreshOutputSizeHint();
    }

    function setOutputSizeHint(size) {
        if (!size || !(size.width > 0) || !(size.height > 0)) {
            return;
        }
        const nextSize = {
            width: Math.round(size.width),
            height: Math.round(size.height),
        };
        const prevSize = node.__denoOutputImageSize ?? {};
        if (prevSize.width === nextSize.width && prevSize.height === nextSize.height) {
            return;
        }
        node.__denoOutputImageSize = nextSize;
        node.properties = node.properties || {};
        node.properties.__denoOutputImageSize = nextSize;
        node.setDirtyCanvas?.(true, true);
        app.graph?.setDirtyCanvas?.(true, true);
    }

    async function refreshOutputSizeHint() {
        if (!outputSizeHintEnabled) {
            return;
        }
        const requestId = (node.__denoOutputSizeRequestId || 0) + 1;
        node.__denoOutputSizeRequestId = requestId;

        const paths = getEnabledPaths();
        const size = await calculateLoaderOutputSize(node, paths);
        if (node.__denoOutputSizeRequestId !== requestId) {
            return;
        }
        setOutputSizeHint(size);
    }

    function createPlaceholder(referenceCard = null) {
        const el = document.createElement("div");
        const sourceAspectPlaceholderCss = preserveCardAspectRatio
            ? `
                width: ${referenceCard?.style?.width || `${cardPreviewHeight}px`};
                max-width: 100%;
                aspect-ratio: ${referenceCard?.style?.aspectRatio || "1 / 1"};
                flex: 0 0 auto;
                box-sizing: border-box;
            `
            : "min-height: 92px;";
        el.style.cssText = `
            border: 1px dashed rgba(72,255,132,0.55);
            border-radius: 10px;
            background: rgba(28,68,42,0.35);
            ${sourceAspectPlaceholderCss}
        `;
        return el;
    }

    function buildCard(path, index) {
        const card = document.createElement("div");
        card.draggable = true;
        card.tabIndex = 0;
        card.setAttribute("role", "button");
        card.dataset.path = path;
        card.dataset.denoLoaderCardLayout = preserveCardAspectRatio ? "source-aspect-v1" : "uniform-grid-v1";
        const initialCardLayout = resolveLoaderAspectCardLayout(1, 1, cardPreviewHeight);
        const sourceAspectCardCss = preserveCardAspectRatio
            ? `
                width: ${initialCardLayout.width}px;
                max-width: 100%;
                aspect-ratio: ${initialCardLayout.aspectRatio};
                flex: 0 0 auto;
                min-height: 0;
                box-sizing: border-box;
            `
            : "min-height: 92px;";
        card.style.cssText = `
            position: relative;
            ${sourceAspectCardCss}
            border-radius: 10px;
            overflow: hidden;
            background: #050707;
            border: 1px solid rgba(54, 110, 74, 0.9);
            cursor: grab;
            box-shadow: inset 0 0 0 1px rgba(0,0,0,0.35);
        `;

        const image = document.createElement("img");
        if (preserveCardAspectRatio) {
            const applySourceAspectRatio = () => {
                const layout = resolveLoaderAspectCardLayout(image.naturalWidth, image.naturalHeight, cardPreviewHeight);
                if (!layout.validSourceSize) {
                    return;
                }
                card.style.width = `${layout.width}px`;
                card.style.aspectRatio = layout.aspectRatio;
                card.dataset.denoSourceAspectRatio = layout.aspectRatio;
            };
            image.addEventListener("load", applySourceAspectRatio);
            image.decoding = "async";
            setInputImageSource(image, path);
            if (image.complete) {
                applySourceAspectRatio();
            }
        } else {
            setInputImageSource(image, path);
        }
        image.style.cssText = `display:block; width:100%; height:100%; object-fit:${preserveCardAspectRatio ? "contain" : "cover"}; pointer-events:none;`;

        const badge = document.createElement("div");
        badge.dataset.denoOutputIndex = "true";
        badge.style.cssText = `
            position:absolute; left:0; bottom:0;
            background:rgba(0,0,0,0.72); color:#d7ffe3;
            padding:2px 6px; font:700 11px sans-serif;
            border-top-right-radius:8px;
        `;

        const disabledPill = document.createElement("div");
        disabledPill.dataset.denoDisabledPill = "true";
        disabledPill.textContent = "Disabled";
        disabledPill.style.cssText = `
            position:absolute; left:50%; top:50%; transform:translate(-50%, -50%);
            padding:4px ${preserveCardAspectRatio ? "3px" : "9px"}; border:1px solid rgba(255,255,255,0.34); border-radius:999px;
            max-width:calc(100% - 4px); box-sizing:border-box;
            background:rgba(0,0,0,0.46); color:#dfffea; font:800 ${preserveCardAspectRatio ? "9px" : "11px"} sans-serif;
            pointer-events:none;
        `;

        const remove = document.createElement("button");
        remove.type = "button";
        remove.textContent = "x";
        remove.title = "Remove";
        remove.style.cssText = `
            position:absolute; top:6px; right:6px;
            width:22px; height:22px; border:none; border-radius:999px;
            background:rgba(0,0,0,0.72); color:#fff; cursor:pointer;
            font:700 14px/1 sans-serif;
        `;
        remove.onclick = (event) => {
            event.stopPropagation();
            const nextPaths = getPaths();
            nextPaths.splice(index, 1);
            setPaths(nextPaths);
        };

        card.onclick = (event) => {
            if (isReordering || Date.now() < suppressToggleUntil || event.defaultPrevented) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            const disabled = getDisabledPaths();
            setDisabledPaths(disabled.includes(path) ? disabled.filter((entry) => entry !== path) : [...disabled, path]);
        };
        card.addEventListener("keydown", (event) => {
            if (event.target === card && (event.key === "Enter" || event.key === " ")) {
                card.onclick(event);
            }
        });

        card.addEventListener("contextmenu", (event) => {
            event.preventDefault();
            event.stopPropagation();
            showImageCardMenu(event, path, image);
        });

        card.addEventListener("dragstart", () => {
            draggedCard = card;
            placeholder = createPlaceholder(card);
            isReordering = true;
            card.style.opacity = "0.35";
            setTimeout(() => {
                if (card.parentElement) {
                    card.parentElement.insertBefore(placeholder, card.nextSibling);
                }
            }, 0);
        });

        card.addEventListener("dragend", () => {
            suppressToggleUntil = Date.now() + 250;
            card.style.opacity = "1";
            if (placeholder?.parentElement && draggedCard) {
                placeholder.parentElement.insertBefore(draggedCard, placeholder);
            }
            placeholder?.remove();
            placeholder = null;
            draggedCard = null;
            isReordering = false;
            const newOrder = Array.from(grid.children)
                .filter((child) => child.dataset?.path)
                .map((child) => child.dataset.path);
            setPaths(newOrder);
        });

        card.addEventListener("dragover", (event) => {
            event.preventDefault();
            if (!draggedCard || draggedCard === card || !placeholder) {
                return;
            }
            const rect = card.getBoundingClientRect();
            const centerX = rect.left + rect.width / 2;
            const centerY = rect.top + rect.height / 2;
            const dx = event.clientX - centerX;
            const dy = event.clientY - centerY;
            const horizontalDominant = Math.abs(dx) >= Math.abs(dy);
            // Reorder a bit earlier than strict 50% to feel more responsive.
            const insertAfter = horizontalDominant
                ? event.clientX > rect.left + rect.width * 0.4
                : event.clientY > rect.top + rect.height * 0.4;
            grid.insertBefore(placeholder, insertAfter ? card.nextSibling : card);
        });

        card.append(image, remove, badge, disabledPill);
        return card;
    }

    async function uploadFiles(fileList) {
        const files = Array.from(fileList || []);
        const remaining = maxImages === null ? files.length : Math.max(0, maxImages - getPaths().length);
        const { uploaded, failedCount, skippedCount } = await collectUploadedPaths(files, async (file) => {
            const body = new FormData();
            body.append("image", file);
            const response = await api.fetchApi("/upload/image", { method: "POST", body });
            if (response.status !== 200) {
                return "";
            }
            const payload = await response.json();
            const name = String(payload?.name || "").trim();
            const uploadedPath = name ? (payload.subfolder ? `${payload.subfolder}/${name}` : name) : "";
            markInputPreviewChanged(uploadedPath);
            return uploadedPath;
        }, maxImages === null ? null : remaining);
        let limitSkippedCount = skippedCount;
        if (uploaded.length) {
            const appended = appendPathsWithinLimit(getPaths(), uploaded, maxImages);
            limitSkippedCount += appended.skippedCount;
            setPaths(appended.paths);
        }
        const notices = [];
        if (limitSkippedCount > 0) {
            notices.push(
                `MiniMax H3 accepts up to ${maxImages} reference images. ` +
                `${limitSkippedCount} image${limitSkippedCount === 1 ? " was" : "s were"} not added.`
            );
        }
        if (failedCount > 0) {
            notices.push(`${failedCount} image${failedCount === 1 ? "" : "s"} could not be uploaded.`);
        }
        if (notices.length) {
            showLoaderToast(notices.join(" "));
        }
    }

    function appendPaths(pathsToAdd) {
        const appended = appendPathsWithinLimit(getPaths(), pathsToAdd, maxImages);
        if (appended.addedCount > 0) {
            setPaths(appended.paths);
        }
        if (appended.skippedCount > 0) {
            showLoaderToast(
                `MiniMax H3 accepts up to ${maxImages} reference images. ` +
                `${appended.skippedCount} image${appended.skippedCount === 1 ? " was" : "s were"} not added.`
            );
        }
        return appended;
    }

    function render() {
        const paths = getPaths();
        grid.replaceChildren(...paths.map((path, index) => buildCard(path, index)));
        syncEnabledCardStates();
    }

    function syncLoaderStateFromWidget() {
        if (isReordering) {
            return;
        }
        if (renderedPathsValue !== pathsWidget.value || renderedDisabledValue !== disabledWidget?.value) {
            if (renderedPathsValue !== pathsWidget.value) {
                render();
            } else {
                syncEnabledCardStates();
            }
            refreshOutputSizeHint();
        }
    }

    function normalizeInputFolderPath(path) {
        const normalized = String(path || "")
            .replace(/\\/g, "/")
            .split("/")
            .map((part) => part.trim())
            .filter(Boolean)
            .join("/");
        return normalized.split("/").includes("..") ? "" : normalized;
    }

    function normalizeInputFolderFile(entry) {
        const rawName = typeof entry === "string" ? entry : (entry?.name ?? entry?.path ?? "");
        const name = normalizeInputFolderPath(rawName);
        return /\.(?:png|jpe?g|webp|bmp|gif|tiff?)$/i.test(name) ? name : "";
    }

    function normalizeInputFolderFolder(entry) {
        const path = normalizeInputFolderPath(typeof entry === "string" ? entry : (entry?.path ?? entry?.name ?? ""));
        if (!path) {
            return null;
        }
        const fallbackName = path.split("/").pop() || path;
        const name = String(entry?.display_name ?? entry?.name ?? fallbackName).trim() || fallbackName;
        return { name, path };
    }

    async function fetchInputFolderImages(inputPath = "", signal = undefined) {
        const browserPath = normalizeInputFolderPath(inputPath);
        const denoEndpoint = browserPath
            ? `/deno/input-folder-images?path=${encodeURIComponent(browserPath)}`
            : "/deno/input-folder-images";
        const denoResponse = await api.fetchApi(denoEndpoint, { cache: "no-store", signal });
        if (denoResponse.status === 200) {
            const payload = await denoResponse.json();
            return {
                path: normalizeInputFolderPath(payload?.path ?? browserPath),
                parent: normalizeInputFolderPath(payload?.parent ?? ""),
                folders: (payload?.folders ?? []).map(normalizeInputFolderFolder).filter(Boolean),
                files: (payload?.files ?? []).map(normalizeInputFolderFile).filter(Boolean),
                blocked_count: Math.max(0, Number(payload?.blocked_count) || 0),
                notice: String(payload?.notice || ""),
            };
        }

        if (browserPath) {
            throw new Error(`Input folder list failed (${denoResponse.status})`);
        }

        const response = await api.fetchApi("/object_info/LoadImage", { cache: "no-store", signal });
        if (response.status !== 200) {
            throw new Error(`Input folder list failed (${denoResponse.status}, fallback ${response.status})`);
        }

        const payload = await response.json();
        const imageOptions = payload?.LoadImage?.input?.required?.image?.[0] ?? [];
        const files = imageOptions
            .map((entry) => String(entry || "").trim())
            .filter((entry) => /\.(?:png|jpe?g|webp|bmp|gif|tiff?)$/i.test(entry))
            .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
        return { path: "", parent: "", folders: [], files, blocked_count: 0, notice: "" };
    }

    function showInputFolderBrowser() {
        node.__denoCloseInputFolderBrowser?.();
        const requestGate = createLatestRequestGate();
        let closed = false;
        const overlay = document.createElement("div");
        overlay.style.cssText = `
            position: fixed;
            inset: 0;
            z-index: 10000;
            display: flex;
            align-items: center;
            justify-content: center;
            background: rgba(0, 0, 0, 0.46);
            pointer-events: auto;
        `;

        const modal = document.createElement("div");
        modal.style.cssText = `
            width: min(760px, calc(100vw - 48px));
            max-height: min(720px, calc(100vh - 48px));
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 10px;
            padding: 16px;
            box-sizing: border-box;
            overflow: hidden;
            border: 1px solid rgba(72, 255, 132, 0.42);
            border-radius: 16px;
            background: rgba(3, 12, 8, 0.98);
            color: #dfffea;
            box-shadow: 0 18px 64px rgba(0, 0, 0, 0.55);
            font: 12px sans-serif;
        `;

        const header = document.createElement("div");
        header.style.cssText = "display:flex; gap:10px; align-items:center;";

        const title = document.createElement("div");
        title.textContent = "Add images from ComfyUI input folder";
        title.style.cssText = "flex:1; color:#9dffba; font:700 15px sans-serif;";

        const closeBtn = createActionButton("Close");
        closeBtn.onclick = () => closeInputFolderBrowser();
        header.append(title, closeBtn);

        const search = document.createElement("input");
        search.type = "search";
        search.placeholder = "Search folders or input images...";
        search.style.cssText = `
            width: 100%;
            border: 1px solid rgba(72, 255, 132, 0.28);
            border-radius: 10px;
            background: rgba(9, 18, 14, 0.96);
            color: #dfffea;
            padding: 8px 10px;
            box-sizing: border-box;
            outline: none;
            font: 12px sans-serif;
        `;

        const pathRow = document.createElement("div");
        pathRow.style.cssText = "display:flex; gap:8px; align-items:center; min-height:28px;";

        const upBtn = createActionButton("Up");
        upBtn.disabled = true;
        upBtn.style.opacity = "0.55";

        const pathLabel = document.createElement("div");
        pathLabel.style.cssText = `
            flex: 1;
            min-width: 0;
            color: #9dffba;
            font: 600 12px/1.35 sans-serif;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        `;
        pathRow.append(upBtn, pathLabel);

        const status = document.createElement("div");
        status.textContent = "Loading input folder list...";
        status.style.cssText = "color:#91dca4; min-height:16px;";

        const list = document.createElement("div");
        list.style.cssText = `
            flex: 1;
            width: 100%;
            min-width: 0;
            max-width: 100%;
            min-height: 220px;
            overflow-x: hidden;
            overflow-y: auto;
            scrollbar-gutter: stable;
            position: relative;
            padding: 4px;
            box-sizing: border-box;
            border-radius: 12px;
            background: rgba(0, 0, 0, 0.22);
        `;

        const footer = document.createElement("div");
        footer.style.cssText = "display:flex; gap:8px; align-items:center; justify-content:flex-end; width:100%; min-width:0; box-sizing:border-box; flex:0 0 auto;";
        const addBtn = createActionButton("Add Selected");
        addBtn.disabled = true;
        addBtn.style.opacity = "0.55";
        const selectedLabel = document.createElement("div");
        selectedLabel.style.cssText = "flex:1; color:#9dffba; font:600 12px sans-serif;";
        selectedLabel.textContent = "0 selected";
        footer.append(selectedLabel, addBtn);

        modal.append(header, pathRow, search, status, list, footer);
        overlay.appendChild(modal);
        document.body.appendChild(overlay);

        const stopCanvasEvent = (event) => event.stopPropagation();
        modal.addEventListener("pointerdown", stopCanvasEvent);
        modal.addEventListener("mousedown", stopCanvasEvent);
        modal.addEventListener("wheel", stopCanvasEvent, { passive: false });
        overlay.addEventListener("click", (event) => {
            if (event.target === overlay) {
                closeInputFolderBrowser();
            }
        });

        const selected = new Set();
        let currentPath = "";
        let currentParent = "";
        let allFolders = [];
        let allFiles = [];
        let listingNotice = "";
        let filteredEntries = [];
        let virtualRenderFrame = 0;
        let listResizeObserver = null;
        const virtualGrid = {
            gap: 10,
            padding: 4,
            scrollbarReserve: 18,
            minCardWidth: 132,
            cardHeight: 122,
            overscanRows: 3,
        };

        const cleanupInputFolderBrowser = () => {
            requestGate.dispose();
            listResizeObserver?.disconnect();
            listResizeObserver = null;
            if (virtualRenderFrame) {
                cancelAnimationFrame(virtualRenderFrame);
                virtualRenderFrame = 0;
            }
        };

        const closeInputFolderBrowser = () => {
            if (closed) {
                return;
            }
            closed = true;
            cleanupInputFolderBrowser();
            overlay.remove();
            if (node.__denoCloseInputFolderBrowser === closeInputFolderBrowser) {
                node.__denoCloseInputFolderBrowser = null;
            }
        };
        node.__denoCloseInputFolderBrowser = closeInputFolderBrowser;

        const refreshSelected = () => {
            selectedLabel.textContent = `${selected.size} selected`;
            addBtn.disabled = selected.size === 0;
            addBtn.style.opacity = selected.size === 0 ? "0.55" : "1";
        };

        const getVirtualMetrics = () => {
            const measuredScrollbar = Math.max(0, list.offsetWidth - list.clientWidth);
            const rightReserve = Math.max(virtualGrid.scrollbarReserve, measuredScrollbar);
            const availableWidth = Math.max(1, list.clientWidth - (virtualGrid.padding * 2) - rightReserve);
            const columns = Math.max(
                1,
                Math.floor((availableWidth + virtualGrid.gap) / (virtualGrid.minCardWidth + virtualGrid.gap))
            );
            const cardWidth = Math.floor((availableWidth - (virtualGrid.gap * (columns - 1))) / columns);
            const rowHeight = virtualGrid.cardHeight + virtualGrid.gap;
            const rowCount = Math.ceil(filteredEntries.length / columns);
            return {
                columns,
                cardWidth,
                rowHeight,
                rowCount,
                contentWidth: availableWidth + (virtualGrid.padding * 2),
                totalHeight: (rowCount * rowHeight) + virtualGrid.padding,
            };
        };

        const updateInputFolderCardSelection = (card, file) => {
            const isSelected = selected.has(file);
            card.style.borderColor = isSelected ? "rgba(72,255,132,0.9)" : "rgba(54,110,74,0.9)";
            card.style.background = isSelected ? "rgba(21, 75, 39, 0.72)" : "rgba(8, 16, 13, 0.95)";
            card.setAttribute("aria-pressed", String(isSelected));
        };

        const createInputFolderCard = (entry, index, metrics) => {
            const isFolder = entry.type === "folder";
            const file = entry.path;
            const column = index % metrics.columns;
            const row = Math.floor(index / metrics.columns);
            const card = document.createElement("button");
            card.type = "button";
            card.title = isFolder ? "Double-click to open folder" : file;
            card.style.cssText = `
                position: absolute;
                left: ${virtualGrid.padding + (column * (metrics.cardWidth + virtualGrid.gap))}px;
                top: ${virtualGrid.padding + (row * metrics.rowHeight)}px;
                width: ${metrics.cardWidth}px;
                height: ${virtualGrid.cardHeight}px;
                display: flex;
                flex-direction: column;
                gap: 6px;
                box-sizing: border-box;
                border: 1px solid rgba(54,110,74,0.9);
                border-radius: 10px;
                padding: 6px;
                background: rgba(8, 16, 13, 0.95);
                color: #dfffea;
                cursor: pointer;
                text-align: left;
                overflow: hidden;
            `;

            const preview = isFolder ? document.createElement("div") : document.createElement("img");
            if (isFolder) {
                preview.textContent = "Folder";
                preview.style.cssText = `
                    width: 100%;
                    height: 82px;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    border-radius: 7px;
                    border: 1px solid rgba(72, 255, 132, 0.24);
                    background: linear-gradient(180deg, rgba(35, 83, 50, 0.92), rgba(7, 22, 14, 0.96));
                    color: #9dffba;
                    font: 700 14px sans-serif;
                    pointer-events: none;
                `;
            } else {
                setInputImageSource(preview, file);
                preview.loading = "eager";
                preview.decoding = "async";
                if ("fetchPriority" in preview) {
                    preview.fetchPriority = "low";
                }
                preview.style.cssText = `
                    width: 100%;
                    height: 82px;
                    object-fit: cover;
                    border-radius: 7px;
                    background: #020403;
                    pointer-events: none;
                `;
            }

            const label = document.createElement("div");
            label.textContent = isFolder ? entry.name : file;
            label.title = isFolder ? entry.path : file;
            label.style.cssText = `
                color: #dfffea;
                font: 600 11px/1.25 sans-serif;
                overflow: hidden;
                text-overflow: ellipsis;
                white-space: nowrap;
            `;

            if (isFolder) {
                card.ondblclick = () => loadInputFolder(entry.path);
            }
            card.onclick = () => {
                if (isFolder) {
                    return;
                }
                if (selected.has(file)) {
                    selected.delete(file);
                } else {
                    selected.add(file);
                }
                refreshSelected();
                updateInputFolderCardSelection(card, file);
            };
            if (!isFolder) {
                updateInputFolderCardSelection(card, file);
            }
            card.append(preview, label);
            return card;
        };

        const renderEmptyMessage = (message) => {
            const empty = document.createElement("div");
            empty.textContent = message;
            empty.style.cssText = "color:#91dca4; padding:10px;";
            list.replaceChildren(empty);
        };

        const renderVirtualGrid = () => {
            if (!filteredEntries.length) {
                renderEmptyMessage((allFolders.length || allFiles.length) ? "No items match the search." : "No input images found.");
                return;
            }

            const metrics = getVirtualMetrics();
            const scrollTop = list.scrollTop;
            const viewportHeight = list.clientHeight || 220;
            const startRow = Math.max(0, Math.floor(scrollTop / metrics.rowHeight) - virtualGrid.overscanRows);
            const endRow = Math.min(
                metrics.rowCount,
                Math.ceil((scrollTop + viewportHeight) / metrics.rowHeight) + virtualGrid.overscanRows
            );
            const startIndex = startRow * metrics.columns;
            const endIndex = Math.min(filteredEntries.length, endRow * metrics.columns);

            const spacer = document.createElement("div");
            spacer.dataset.denoVirtualGrid = "true";
            spacer.style.cssText = `
                position: relative;
                width: ${metrics.contentWidth}px;
                max-width: 100%;
                box-sizing: border-box;
                overflow: hidden;
                height: ${Math.max(metrics.totalHeight, viewportHeight)}px;
                min-height: ${viewportHeight}px;
            `;

            const cards = [];
            for (let index = startIndex; index < endIndex; index += 1) {
                cards.push(createInputFolderCard(filteredEntries[index], index, metrics));
            }
            spacer.replaceChildren(...cards);
            list.replaceChildren(spacer);
            list.scrollTop = scrollTop;
        };

        const scheduleVirtualRender = () => {
            if (virtualRenderFrame) {
                return;
            }
            virtualRenderFrame = requestAnimationFrame(() => {
                virtualRenderFrame = 0;
                renderVirtualGrid();
            });
        };

        const updatePathLabel = () => {
            pathLabel.textContent = currentPath ? `input/${currentPath}` : "input";
            pathLabel.title = pathLabel.textContent;
            upBtn.disabled = !currentPath;
            upBtn.style.opacity = currentPath ? "1" : "0.55";
        };

        const applyInputFolderFilter = () => {
            const needle = search.value.trim().toLowerCase();
            const folderEntries = allFolders.map((folder) => ({ type: "folder", ...folder }));
            const fileEntries = allFiles.map((file) => ({ type: "file", name: file, path: file }));
            filteredEntries = folderEntries.concat(fileEntries).filter((entry) => {
                if (!needle) {
                    return true;
                }
                return `${entry.name || ""} ${entry.path || ""}`.toLowerCase().includes(needle);
            });
            const totalEntries = allFolders.length + allFiles.length;
            const countStatus = needle
                ? `${filteredEntries.length} of ${totalEntries} input item${totalEntries === 1 ? "" : "s"} shown`
                : `${allFolders.length} folder${allFolders.length === 1 ? "" : "s"}, ${allFiles.length} image${allFiles.length === 1 ? "" : "s"} found`;
            status.textContent = listingNotice ? `${countStatus}. ${listingNotice}` : countStatus;
            list.scrollTop = 0;
            renderVirtualGrid();
        };

        const loadInputFolder = (path = "") => {
            const nextPath = normalizeInputFolderPath(path);
            const request = requestGate.start();
            status.textContent = "Loading input folder list...";
            list.replaceChildren();
            return fetchInputFolderImages(nextPath, request.signal)
                .then((payload) => {
                    if (!request.isCurrent() || closed || !container.isConnected) {
                        if (!container.isConnected) {
                            closeInputFolderBrowser();
                        }
                        return;
                    }
                    currentPath = normalizeInputFolderPath(payload.path ?? nextPath);
                    currentParent = normalizeInputFolderPath(payload.parent ?? "");
                    allFolders = payload.folders ?? [];
                    allFiles = payload.files ?? [];
                    listingNotice = String(payload.notice || "");
                    updatePathLabel();
                    applyInputFolderFilter();
                    refreshSelected();
                    search.focus();
                })
                .catch((error) => {
                    if (!request.isCurrent() || closed || error?.name === "AbortError") {
                        return;
                    }
                    status.textContent = `Failed to read input folder list: ${error.message || error}`;
                    allFolders = [];
                    allFiles = [];
                    listingNotice = "";
                    filteredEntries = [];
                    updatePathLabel();
                    list.replaceChildren();
                });
        };

        search.oninput = applyInputFolderFilter;
        upBtn.onclick = () => {
            if (currentPath) {
                loadInputFolder(currentParent);
            }
        };
        list.addEventListener("scroll", scheduleVirtualRender, { passive: true });
        listResizeObserver = new ResizeObserver(scheduleVirtualRender);
        listResizeObserver.observe(list);
        addBtn.onclick = () => {
            if (!selected.size) {
                return;
            }
            // The file may have been replaced on disk under the same name.
            const chosen = Array.from(selected);
            chosen.forEach(markInputPreviewChanged);
            appendPaths(chosen);
            closeInputFolderBrowser();
        };

        updatePathLabel();
        loadInputFolder();
    }

    uploadBtn.onclick = () => fileInput.click();
    if (inputFolderBtn) {
        inputFolderBtn.onclick = showInputFolderBrowser;
    }
    clearBtn.onclick = () => setPaths([]);
    fileInput.onchange = (event) => uploadFiles(event.target.files);

    container.addEventListener("dragover", (event) => {
        event.preventDefault();
        container.style.borderColor = "rgba(72,255,132,0.9)";
    });
    container.addEventListener("dragleave", () => {
        container.style.borderColor = "rgba(72,255,132,0.28)";
    });
    container.addEventListener("drop", (event) => {
        event.preventDefault();
        event.stopPropagation();
        container.style.borderColor = "rgba(72,255,132,0.28)";
        if (isReordering) {
            return;
        }
        if (event.dataTransfer?.files?.length) {
            uploadFiles(event.dataTransfer.files);
        }
    });

    installNodeImagePaste(node, {
        target: document,
        selectedNodes: () => app.canvas?.selected_nodes,
        onImages: uploadFiles,
    });
    const originalRemoved = node.onRemoved;
    node.onRemoved = function () {
        cleanupLoaderCanvasNavigation();
        this.__denoCloseInputFolderBrowser?.();
        this.__denoCloseInputFolderBrowser = null;
        originalRemoved?.apply(this, arguments);
    };

    const originalDraw = node.onDrawBackground;
    node.onDrawBackground = function () {
        originalDraw?.apply(this, arguments);
        syncLoaderStateFromWidget();
    };

    const originalConfigure = node.onConfigure;
    node.onConfigure = function () {
        const result = originalConfigure?.apply(this, arguments);
        syncLoaderStateFromWidget();
        return result;
    };
    syncLoaderStateWhenSet(pathsWidget, syncUnlessWriting);
    syncLoaderStateWhenSet(disabledWidget, syncUnlessWriting);

    setTimeout(syncLoaderStateFromWidget, 50);
    setTimeout(syncLoaderStateFromWidget, 250);
    node._denoUpdateLoaderVisibility?.();
    render();
    refreshOutputSizeHint();
    const audioWidget = getWidget(node, "audio_sources");
    if (options.setupReferenceAudio && audioWidget) {
        hideSerializedWidget(audioWidget);
        grid.style.minHeight = "64px";
        options.setupReferenceAudio(node, container, {
            app,
            asUndoStep,
            api,
            createActionButton,
            gallery: grid,
            syncWhenSet: syncLoaderStateWhenSet,
        });
    }
}

function createLatestRequestGate() {
    let generation = 0;
    let controller = null;
    let disposed = false;

    const invalidate = () => {
        generation += 1;
        controller?.abort();
        controller = null;
    };

    return {
        start() {
            invalidate();
            const requestGeneration = generation;
            controller = new AbortController();
            if (disposed) {
                controller.abort();
            }
            const signal = controller.signal;
            return {
                signal,
                isCurrent: () => !disposed && !signal.aborted && requestGeneration === generation,
            };
        },
        dispose() {
            if (disposed) {
                return;
            }
            disposed = true;
            invalidate();
        },
    };
}

async function calculateLoaderOutputSize(node, paths) {
    const mode = getWidget(node, "mode")?.value ?? LOADER_KEEP_INPUT_RATIO_MODE;
    const width = getWidgetNumber(node, "width", 1024);
    const height = getWidgetNumber(node, "height", 1024);
    const megapixels = getWidgetNumber(node, "megapixels", 1.0);
    const divisibleBy = getWidgetNumber(node, "divisible_by", 32);

    if (mode === LOADER_PRESET_MODE) {
        const ratioPreset = getWidget(node, "ratio_preset")?.value ?? "16:9";
        const [ratioX, ratioY] = ratioPreset.split(":").map(Number);
        return dimensionsFromTuple(computeLoaderPresetDims(ratioX || 16, ratioY || 9, megapixels, divisibleBy));
    }

    if (mode === LOADER_KEEP_INPUT_RATIO_MODE) {
        const firstPath = paths?.[0];
        if (firstPath) {
            const sourceSize = await readInputImageSize(firstPath);
            if (sourceSize) {
                return dimensionsFromTuple(
                    computeLoaderKeepInputRatioDims(sourceSize.width, sourceSize.height, megapixels, divisibleBy)
                );
            }
        }
    }

    return {
        width: roundLoaderUp(width, divisibleBy),
        height: roundLoaderUp(height, divisibleBy),
    };
}

function getWidgetNumber(node, name, fallback) {
    const value = Number(getWidget(node, name)?.value ?? node.properties?.[name] ?? fallback);
    return Number.isFinite(value) ? value : fallback;
}

function dimensionsFromTuple(dims) {
    return { width: dims[0], height: dims[1] };
}

function readInputImageSize(path) {
    return new Promise((resolve) => {
        const image = new Image();
        const urls = createInputImageViewUrls(path);
        let urlIndex = 0;
        image.onload = () => {
            const width = Number(image.naturalWidth || image.width || 0);
            const height = Number(image.naturalHeight || image.height || 0);
            resolve(width > 0 && height > 0 ? { width, height } : null);
        };
        image.onerror = () => {
            urlIndex += 1;
            if (urlIndex < urls.length) {
                image.src = urls[urlIndex];
                return;
            }
            resolve(null);
        };
        image.src = urls[urlIndex] || "";
    });
}


// Thumbnails address an input image by its name. After a different picture was
// uploaded again under a name this page had already shown, the browser could
// reuse its earlier copy of that address: the card kept the old picture while
// execution read the new file. Uploads and input-folder picks give the path a
// per-page preview version. It changes only the preview request, never the
// saved path or what runs, and stays fixed between redraws so they reuse the
// image already shown.
let inputPreviewVersions = null;

let inputPreviewVersionCount = 0;

function inputPreviewKey(path) {
    return String(path || "").trim().replace(/\\/g, "/").replace(/^\/+/, "");
}

function markInputPreviewChanged(path) {
    const key = inputPreviewKey(path);
    if (!key) {
        return;
    }
    inputPreviewVersionCount += 1;
    inputPreviewVersions ??= new Map();
    inputPreviewVersions.set(key, `${Date.now().toString(36)}.${inputPreviewVersionCount.toString(36)}`);
}

function withInputPreviewVersion(url, path) {
    const version = inputPreviewVersions?.get(inputPreviewKey(path));
    return version ? `${url}&_deno_preview=${encodeURIComponent(version)}` : url;
}

function createInputImageViewUrls(path) {
    const rawPath = String(path || "").replace(/\\/g, "/").replace(/^\/+/, "");
    const parts = String(path || "")
        .replace(/\\/g, "/")
        .split("/")
        .filter((part) => part !== "");
    const filename = parts.pop() || "";
    const subfolder = parts.join("/");
    const urls = [];

    const encodedFilename = encodeURIComponent(filename);
    const encodedSubfolder = encodeURIComponent(subfolder);
    urls.push(`/api/view?filename=${encodedFilename}&type=input${subfolder ? `&subfolder=${encodedSubfolder}` : ""}`);

    const params = new URLSearchParams({ filename, type: "input" });
    if (parts.length) {
        params.set("subfolder", subfolder);
    }
    urls.push(`/api/view?${params.toString()}`);

    if (subfolder) {
        const viewParams = new URLSearchParams({ filename, type: "input", subfolder });
        urls.push(`/view?filename=${encodedFilename}&type=input&subfolder=${encodedSubfolder}`);
        urls.push(`/view?${viewParams.toString()}`);
        urls.push(`/api/view?filename=${encodeURIComponent(rawPath)}&type=input`);
    } else {
        urls.push(`/view?filename=${encodedFilename}&type=input`);
        urls.push(`/view?${params.toString()}`);
    }

    return Array.from(new Set(urls)).map((url) => withInputPreviewVersion(url, path));
}

function setInputImageSource(image, path) {
    const urls = createInputImageViewUrls(path);
    let urlIndex = 0;
    image.onerror = () => {
        urlIndex += 1;
        if (urlIndex < urls.length) {
            image.src = urls[urlIndex];
        }
    };
    image.src = urls[urlIndex] || "";
}

function showImageCardMenu(event, path, image) {
    new LiteGraph.ContextMenu(["Copy Image", "Copy Image Path"], {
        event,
        title: "Image",
        className: "dark",
        scale: Math.max(1, app.canvas?.ds?.scale ?? 1),
        callback: async (value) => {
            const selected = String(value?.content ?? value?.value ?? value);
            if (selected === "Copy Image Path") {
                await copyTextToClipboard(await resolveInputImageCopyPath(path));
                showLoaderToast("Input-relative image path copied.");
                return;
            }
            try {
                await copyImageElementToClipboard(image, path);
                showLoaderToast("Image copied.");
            } catch (error) {
                console.warn("[DenoMultiImageLoader] Copy image failed.", error);
                const copiedPath = await copyTextToClipboard(await resolveInputImageCopyPath(path));
                showLoaderToast(copiedPath ? "Copy image failed. Path copied." : "Copy image failed.");
            }
        },
    });
}

async function resolveInputImageCopyPath(path) {
    const storedPath = String(path || "");
    if (!storedPath) {
        return "";
    }
    try {
        const response = await api.fetchApi(`/deno/input-image-path?path=${encodeURIComponent(storedPath)}`);
        if (response?.ok) {
            const payload = await response.json();
            const safePath = String(payload?.path || "");
            if (safePath) {
                return safePath;
            }
        }
    } catch (error) {
        console.warn("[DenoMultiImageLoader] Resolve image path failed.", error);
    }
    return storedPath;
}

async function copyImageElementToClipboard(image, path) {
    if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
        throw new Error("Image clipboard is not available in this browser.");
    }
    const sourceImage = await ensureLoadedImage(image, path);
    const width = Number(sourceImage.naturalWidth || sourceImage.width || 0);
    const height = Number(sourceImage.naturalHeight || sourceImage.height || 0);
    if (!(width > 0) || !(height > 0)) {
        throw new Error("Image is not loaded yet.");
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) {
        throw new Error("Canvas is not available.");
    }
    context.drawImage(sourceImage, 0, 0, width, height);
    const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((result) => {
            if (result) {
                resolve(result);
            } else {
                reject(new Error("Could not encode image for clipboard."));
            }
        }, "image/png");
    });
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
}

function ensureLoadedImage(image, path) {
    if (image?.complete && Number(image.naturalWidth || 0) > 0) {
        return Promise.resolve(image);
    }

    const urls = createInputImageViewUrls(path);
    return new Promise((resolve, reject) => {
        const fallbackImage = new Image();
        let urlIndex = 0;
        fallbackImage.onload = () => resolve(fallbackImage);
        fallbackImage.onerror = () => {
            urlIndex += 1;
            if (urlIndex < urls.length) {
                fallbackImage.src = urls[urlIndex];
                return;
            }
            reject(new Error("Could not load input image."));
        };
        fallbackImage.src = urls[urlIndex] || "";
    });
}

async function copyTextToClipboard(text) {
    if (navigator.clipboard?.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (_error) {
            // Fall through to the legacy clipboard path.
        }
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    let copied = false;
    try {
        copied = document.execCommand("copy");
    } catch (_error) {
        copied = false;
    }
    textarea.remove();
    return copied;
}

function showLoaderToast(message) {
    ensureLoaderToastStyles();
    document.querySelectorAll(".deno-multi-image-loader-toast").forEach((toast) => toast.remove());
    const toast = document.createElement("div");
    toast.className = "deno-multi-image-loader-toast";
    toast.textContent = message;
    document.body.appendChild(toast);
    window.setTimeout(() => toast.remove(), 1450);
}

async function collectUploadedPaths(fileList, uploadOne, maxSuccessful = null) {
    const files = Array.from(fileList || []);
    const successLimit = maxSuccessful !== null && maxSuccessful !== undefined && Number.isFinite(Number(maxSuccessful))
        ? Math.max(0, Math.floor(Number(maxSuccessful)))
        : null;
    const uploaded = [];
    let failedCount = 0;
    let skippedCount = 0;
    for (let index = 0; index < files.length; index += 1) {
        if (successLimit !== null && uploaded.length >= successLimit) {
            skippedCount = files.length - index;
            break;
        }
        const file = files[index];
        try {
            const path = String(await uploadOne(file) || "").trim();
            if (path) {
                uploaded.push(path);
            } else {
                failedCount += 1;
            }
        } catch (error) {
            failedCount += 1;
            console.warn("[Deno.MultiImageLoader] Image upload failed.", error);
        }
    }
    return { uploaded, failedCount, skippedCount };
}

function appendPathsWithinLimit(currentPaths, addedPaths, maxImages = null) {
    const current = Array.from(currentPaths || []).filter(Boolean);
    const additions = Array.from(addedPaths || []).filter(Boolean);
    if (maxImages === null || maxImages === undefined || !Number.isFinite(Number(maxImages))) {
        return {
            paths: current.concat(additions),
            addedCount: additions.length,
            skippedCount: 0,
        };
    }

    const limit = Math.max(1, Math.floor(Number(maxImages)));
    const remaining = Math.max(0, limit - current.length);
    const accepted = additions.slice(0, remaining);
    return {
        paths: current.concat(accepted),
        addedCount: accepted.length,
        skippedCount: additions.length - accepted.length,
    };
}

function ensureLoaderToastStyles() {
    if (document.getElementById("deno-multi-image-loader-toast-styles")) {
        return;
    }
    const style = document.createElement("style");
    style.id = "deno-multi-image-loader-toast-styles";
    style.textContent = `
        .deno-multi-image-loader-toast {
            position: fixed;
            left: 50%;
            bottom: 32px;
            z-index: 100001;
            transform: translateX(-50%);
            border: 1px solid rgba(72, 255, 132, 0.6);
            border-radius: 999px;
            background: rgba(4, 12, 8, 0.98);
            color: #dfffea;
            padding: 8px 12px;
            font: 700 12px/1 sans-serif;
            box-shadow: 0 10px 28px rgba(0, 0, 0, 0.45);
            pointer-events: none;
        }
    `;
    document.head.appendChild(style);
}

function computeLoaderPresetDims(ratioX, ratioY, megapixels, divisibleBy) {
    const effectiveAlignment = getEffectiveAlignment(divisibleBy);
    const totalPixels = Math.max(0.01, megapixels) * 1_000_000;
    const baseWidth = Math.sqrt(totalPixels * ratioX / ratioY);
    const baseHeight = Math.sqrt(totalPixels * ratioY / ratioX);

    const widthCandidates = [
        ...new Set([roundLoaderUp(baseWidth, effectiveAlignment), roundLoaderDown(baseWidth, effectiveAlignment)]),
    ];
    const heightCandidates = [
        ...new Set([roundLoaderUp(baseHeight, effectiveAlignment), roundLoaderDown(baseHeight, effectiveAlignment)]),
    ];
    const candidates = new Map();

    for (const widthCandidate of widthCandidates) {
        const exactHeight = (widthCandidate * ratioY) / ratioX;
        candidates.set(
            `${widthCandidate}x${roundLoaderUp(exactHeight, effectiveAlignment)}`,
            [widthCandidate, roundLoaderUp(exactHeight, effectiveAlignment)]
        );
        candidates.set(
            `${widthCandidate}x${roundLoaderDown(exactHeight, effectiveAlignment)}`,
            [widthCandidate, roundLoaderDown(exactHeight, effectiveAlignment)]
        );
    }

    for (const heightCandidate of heightCandidates) {
        const exactWidth = (heightCandidate * ratioX) / ratioY;
        candidates.set(
            `${roundLoaderUp(exactWidth, effectiveAlignment)}x${heightCandidate}`,
            [roundLoaderUp(exactWidth, effectiveAlignment), heightCandidate]
        );
        candidates.set(
            `${roundLoaderDown(exactWidth, effectiveAlignment)}x${heightCandidate}`,
            [roundLoaderDown(exactWidth, effectiveAlignment), heightCandidate]
        );
    }

    return [...candidates.values()].reduce((best, current) => {
        const score = getLoaderPresetCandidateScore(current[0], current[1], baseWidth, baseHeight, totalPixels, ratioX / ratioY);
        const bestScore = getLoaderPresetCandidateScore(best[0], best[1], baseWidth, baseHeight, totalPixels, ratioX / ratioY);
        return compareScore(score, bestScore) < 0 ? current : best;
    });
}

function computeLoaderKeepInputRatioDims(sourceWidth, sourceHeight, megapixels, divisibleBy) {
    const effectiveAlignment = getEffectiveAlignment(divisibleBy);
    const safeSourceWidth = Math.max(effectiveAlignment, Number(sourceWidth) || 1024);
    const safeSourceHeight = Math.max(effectiveAlignment, Number(sourceHeight) || 1024);
    const totalPixels = Math.max(0.01, megapixels) * 1_000_000;
    const sourceAspect = safeSourceWidth / safeSourceHeight;
    const scale = Math.sqrt(totalPixels / Math.max(1, safeSourceWidth * safeSourceHeight));
    const baseWidth = Math.max(effectiveAlignment, safeSourceWidth * scale);
    const baseHeight = Math.max(effectiveAlignment, safeSourceHeight * scale);
    const rounders = [roundLoaderDown, roundLoaderNearest, roundLoaderUp];
    const candidates = new Map();

    for (const widthRounder of rounders) {
        const widthCandidate = widthRounder(baseWidth, effectiveAlignment);
        const exactHeight = widthCandidate / sourceAspect;
        for (const heightRounder of rounders) {
            const heightCandidate = heightRounder(exactHeight, effectiveAlignment);
            candidates.set(`${widthCandidate}x${heightCandidate}`, [widthCandidate, heightCandidate]);
        }
    }

    for (const heightRounder of rounders) {
        const heightCandidate = heightRounder(baseHeight, effectiveAlignment);
        const exactWidth = heightCandidate * sourceAspect;
        for (const widthRounder of rounders) {
            const widthCandidate = widthRounder(exactWidth, effectiveAlignment);
            candidates.set(`${widthCandidate}x${heightCandidate}`, [widthCandidate, heightCandidate]);
        }
    }

    candidates.set(
        `${roundLoaderNearest(baseWidth, effectiveAlignment)}x${roundLoaderNearest(baseHeight, effectiveAlignment)}`,
        [roundLoaderNearest(baseWidth, effectiveAlignment), roundLoaderNearest(baseHeight, effectiveAlignment)]
    );

    return [...candidates.values()].reduce((best, current) => {
        const score = getLoaderAutoCandidateScore(current[0], current[1], baseWidth, baseHeight, totalPixels, sourceAspect);
        const bestScore = getLoaderAutoCandidateScore(best[0], best[1], baseWidth, baseHeight, totalPixels, sourceAspect);
        return compareScore(score, bestScore) < 0 ? current : best;
    });
}

function getEffectiveAlignment(divisibleBy) {
    const value = Number.parseInt(String(divisibleBy ?? 32), 10);
    return Number.isFinite(value) && value > 0 ? value : 32;
}

function roundLoaderUp(value, multiple) {
    const effectiveAlignment = getEffectiveAlignment(multiple);
    return Math.ceil(Math.max(value, effectiveAlignment) / effectiveAlignment) * effectiveAlignment;
}

function roundLoaderDown(value, multiple) {
    const effectiveAlignment = getEffectiveAlignment(multiple);
    return Math.max(effectiveAlignment, Math.floor(value / effectiveAlignment) * effectiveAlignment);
}

function roundLoaderNearest(value, multiple) {
    const effectiveAlignment = getEffectiveAlignment(multiple);
    return Math.max(effectiveAlignment, Math.floor(value / effectiveAlignment + 0.5) * effectiveAlignment);
}

function getLoaderPresetCandidateScore(width, height, baseWidth, baseHeight, totalPixels, targetRatio) {
    const preferredDimensions = [512, 720, 768, 1024, 1088, 1536, 1920];
    const widthError = Math.abs(width - baseWidth) / baseWidth;
    const heightError = Math.abs(height - baseHeight) / baseHeight;
    const preferenceError =
        Math.min(...preferredDimensions.map((preferred) => Math.abs(width - preferred))) +
        Math.min(...preferredDimensions.map((preferred) => Math.abs(height - preferred)));
    const areaError = Math.abs((width * height) - totalPixels) / totalPixels;
    const ratioError = Math.abs((width / height) - targetRatio) / targetRatio;
    return [widthError + heightError, preferenceError, areaError, ratioError];
}

function getLoaderAutoCandidateScore(width, height, baseWidth, baseHeight, totalPixels, sourceRatio) {
    const areaError = Math.abs((width * height) - totalPixels) / totalPixels;
    const ratioError = Math.abs((width / height) - sourceRatio) / sourceRatio;
    const distanceError =
        Math.abs(width - baseWidth) / baseWidth +
        Math.abs(height - baseHeight) / baseHeight;
    return [areaError, ratioError, distanceError];
}

function compareScore(score, bestScore) {
    for (let i = 0; i < score.length; i += 1) {
        if (score[i] < bestScore[i]) return -1;
        if (score[i] > bestScore[i]) return 1;
    }
    return 0;
}

function notifyConnectedSequencers(loaderNode, count) {
    const graph = loaderNode.graph;
    if (!graph) {
        return;
    }
    const pendingLinks = [];
    for (const output of loaderNode.outputs || []) {
        for (const linkId of output?.links || []) {
            pendingLinks.push(linkId);
        }
    }

    const visitedLinks = new Set();
    const visitedReroutes = new Set();
    const notifiedSequencers = new Set();
    while (pendingLinks.length) {
        const linkId = pendingLinks.shift();
        const linkKey = String(linkId ?? "");
        if (!linkKey || visitedLinks.has(linkKey)) {
            continue;
        }
        visitedLinks.add(linkKey);
        const link = getGraphLink(graph, linkId);
        if (!link) {
            continue;
        }
        const targetId = link.target_id ?? link.targetId ?? link.target;
        const targetNode = graph.getNodeById?.(targetId);
        if (!targetNode) {
            continue;
        }
        const targetClass = String(targetNode.comfyClass || targetNode.type || "");
        if (SEQUENCER_NODES.includes(targetClass)) {
            if (!notifiedSequencers.has(targetNode)) {
                notifiedSequencers.add(targetNode);
                targetNode._syncImageCount?.(count);
            }
            continue;
        }
        if (targetClass !== "Reroute") {
            continue;
        }
        const rerouteKey = String(targetNode.id ?? targetId);
        if (visitedReroutes.has(rerouteKey)) {
            continue;
        }
        visitedReroutes.add(rerouteKey);
        for (const output of targetNode.outputs || []) {
            for (const nestedLink of output?.links || []) {
                pendingLinks.push(nestedLink);
            }
        }
    }
}

function getGraphLink(graph, linkId) {
    if (!graph || linkId === undefined || linkId === null) {
        return null;
    }
    const links = graph.links;
    if (!links) {
        return null;
    }
    if (typeof links.get === "function") {
        return links.get(linkId) ?? links.get(Number(linkId)) ?? links.get(String(linkId)) ?? null;
    }
    return links[linkId] ?? links[Number(linkId)] ?? links[String(linkId)] ?? null;
}

function toggleWidgetVisibility(widget, visible) {
    if (!widget) {
        return;
    }
    if (visible) {
        widget.options = widget.options && typeof widget.options === "object" ? widget.options : {};
        widget.options.hidden = false;
        widget.hidden = false;
        if (widget.__denoOrigType !== undefined) {
            widget.type = widget.__denoOrigType;
            widget.computeSize = widget.__denoOrigComputeSize;
            delete widget.__denoOrigType;
            delete widget.__denoOrigComputeSize;
        }
        if (widget.element) {
            widget.element.style.display = "";
        }
        return;
    }

    widget.options = widget.options && typeof widget.options === "object" ? widget.options : {};
    widget.options.hidden = true;
    widget.hidden = true;
    if (widget.element) {
        widget.element.style.display = "none";
    }
    if (widget.type !== "hidden") {
        widget.__denoOrigType = widget.type;
        widget.__denoOrigComputeSize = widget.computeSize;
        widget.type = "hidden";
        widget.computeSize = () => [0, -4];
    }
}

function createActionButton(label, danger = false) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.style.cssText = `
        border:none;
        border-radius:999px;
        padding:6px 10px;
        cursor:pointer;
        font:600 11px sans-serif;
        color:${danger ? "#ffd5d5" : "#d9ffe5"};
        background:${danger ? "rgba(119, 26, 26, 0.95)" : "rgba(22, 58, 35, 0.95)"};
    `;
    return button;
}

function hideWidget(widget) {
    if (!widget) {
        return;
    }
    widget.options = widget.options && typeof widget.options === "object" ? widget.options : {};
    widget.options.hidden = true;
    widget.hidden = true;
    widget.type = "hidden";
    if (widget.element) {
        widget.element.style.display = "none";
    }
}

function syncLoaderStateWhenSet(widget, sync) {
    if (!widget) {
        return;
    }
    if (Object.prototype.hasOwnProperty.call(widget, "value")) {
        syncAfterCallback(widget, sync);
        return;
    }
    let inherited = null;
    for (let owner = Object.getPrototypeOf(widget); owner && !inherited; owner = Object.getPrototypeOf(owner)) {
        inherited = Object.getOwnPropertyDescriptor(owner, "value");
    }
    if (!inherited?.get || !inherited?.set) {
        return;
    }
    Object.defineProperty(widget, "value", {
        configurable: true,
        enumerable: inherited.enumerable,
        get() {
            return inherited.get.call(this);
        },
        set(value) {
            inherited.set.call(this, value);
            sync();
        },
    });
}

function syncAfterCallback(widget, sync) {
    const callback = widget.callback;
    widget.callback = function () {
        const result = callback?.apply(this, arguments);
        sync();
        return result;
    };
}

function hideSerializedWidget(widget) {
    if (!widget) {
        return;
    }
    const preservedValue = widget.value;
    const preservedCallback = widget.callback;
    hideWidget(widget);
    widget.value = preservedValue;
    widget.callback = preservedCallback;
    widget.__denoSerializedHidden = true;
}

function getWidget(node, name) {
    return (node.widgets || []).find((widget) => widget.name === name);
}
