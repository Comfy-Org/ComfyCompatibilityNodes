/* Derived from Deno2026/comfyui-deno-custom-nodes web/js/deno_extra_nodes.js at e5b4fe12, GNU General Public License v3.0 (see LICENSE). Modified by Comfy Compatibility: only the LTX Sequencer, registered for its stand-in; it fits to its rows on Nodes 2.0, peers with the original Sequencer, and counts the loader's enabled images from its widgets. */
import { app } from "../../../scripts/app.js";
import { scopedExtension } from "../compatExtension.js";

const LOADER_NODE = "DenoMultiImageLoader";

const SEQUENCER_NODE = "DenoLTXSequencer (Compat)";
const ORIGINAL_SEQUENCER_NODE = "DenoLTXSequencer";
const sequencerRegistry = new Set();

const SEQUENCER_LAYOUT_VERSION = 3;
// Measured legacy-renderer node chrome/stack overhead outside the 155 canonical widget rows.

// Measured legacy-renderer node chrome/stack overhead outside the 155 canonical widget rows.
const SEQUENCER_FULL_SCHEMA_STACK_BASE_HEIGHT = 114;

const SEQUENCER_CORRUPT_HEIGHT_TOLERANCE = 160;

const SEQUENCER_CLONE_PROPERTY_NAMES = [
    "num_images",
    "insert_mode",
    "frame_rate",
    "strength_sync",
    "bypass",
];


app.registerExtension(scopedExtension({
    pack: "comfyui-deno-custom-nodes",
    name: "DenoLTXSequencer",
    types: ["DenoLTXSequencer (Compat)"],
    beforeRegisterNodeDef(nodeType) {
        patchSequencer(nodeType);
    },
}));

function patchSequencer(nodeType) {
    const onNodeCreated = nodeType.prototype.onNodeCreated;
    nodeType.prototype.onNodeCreated = function () {
        const result = onNodeCreated?.apply(this, arguments);
        catalogSequencerDynamicSurfaces(this);
        applySequencerWidgetVisibilityOnly(this);
        setTimeout(() => {
            if (!this.__denoSequencerReady) {
                setupSequencer(this);
            }
        }, 0);
        return result;
    };

    const configure = nodeType.prototype.configure;
    nodeType.prototype.configure = function (info) {
        // Mark nodes restored from workflow serialization so we do not overwrite
        // saved dynamic values with peer clone defaults.
        this.__denoLoadedFromWorkflow = true;
        const phase = beginSequencerConfigurePhase(this, info);
        let result;
        try {
            result = configure?.apply(this, arguments);
            if (this.__denoSequencerLastFinalizedConfigureInfo !== info) {
                finalizeSequencerConfiguredNode(this, info);
            }
        } finally {
            endSequencerConfigurePhase(this, phase);
        }
        return result;
    };

    const onConfigure = nodeType.prototype.onConfigure;
    nodeType.prototype.onConfigure = function (info) {
        // Mark nodes restored from workflow serialization so we do not overwrite
        // saved dynamic values with peer clone defaults.
        this.__denoLoadedFromWorkflow = true;
        const phase = beginSequencerConfigurePhase(this, info);
        let result;
        try {
            result = onConfigure?.apply(this, arguments);
            finalizeSequencerConfiguredNode(this, info);
        } finally {
            endSequencerConfigurePhase(this, phase);
        }
        return result;
    };
}

function beginSequencerConfigurePhase(node, info) {
    if (!node) {
        return null;
    }
    const alreadyConfiguring = node.__denoSequencerConfiguring === true;
    if (!alreadyConfiguring) {
        node.__denoSequencerConfigureGeneration = Number(node.__denoSequencerConfigureGeneration || 0) + 1;
        node.__denoSequencerConfiguring = true;
    }
    node.__denoSequencerConfiguredDynamicWidgetValues = getSequencerConfiguredDynamicWidgetValues(info);
    return {
        ownsPhase: !alreadyConfiguring,
        generation: node.__denoSequencerConfigureGeneration,
    };
}

function endSequencerConfigurePhase(node, phase) {
    if (!node || !phase?.ownsPhase) {
        return;
    }
    node.__denoSequencerConfiguring = false;
    // The host runs its computeSize/max/setSize restore pass only after the
    // outer configure call returns. Reassert after every synchronous setup/fit
    // so that pass cannot be mistaken for a user resize.
    node.__denoSequencerHostRestoreSizingPending = true;
    scheduleSequencerConfigureRestoreSettle(node, phase.generation);
}

function clearSequencerHostRestoreSizingPending(node, configureGeneration = null) {
    if (!node || node.__denoSequencerConfiguring) {
        return false;
    }
    if (
        configureGeneration !== null &&
        configureGeneration !== undefined &&
        Number(configureGeneration) !== Number(node.__denoSequencerConfigureGeneration || 0)
    ) {
        return false;
    }
    node.__denoSequencerHostRestoreSizingPending = false;
    return true;
}

function scheduleSequencerConfigureRestoreSettle(node, configureGeneration) {
    setTimeout(() => {
        if (
            !node ||
            node.__denoSequencerConfiguring ||
            configureGeneration !== node.__denoSequencerConfigureGeneration
        ) {
            return;
        }
        try {
            runSequencerInternalLayout(node, () => fitSequencerVisibleSize(node));
        } finally {
            // Collapsed nodes return before fit can clear the window. Vue nodes
            // also need an explicit completion path independent of canvas fit.
            clearSequencerHostRestoreSizingPending(node, configureGeneration);
        }
    }, 50);
}

function finalizeSequencerConfiguredNode(node, info) {
    applySequencerConfiguredLayoutState(node, info);
    applySequencerConfiguredDynamicState(node, info);
    setupSequencer(node);
    if (node) {
        applySequencerWidgetVisibilityOnly(node);
        node.__denoSequencerLastFinalizedConfigureInfo = info;
        delete node.__denoSequencerConfiguredDynamicWidgetValues;
    }
}

function applySequencerConfiguredLayoutState(node, info) {
    if (!node) {
        return;
    }
    const incomingProperties = info && typeof info.properties === "object" && info.properties
        ? info.properties
        : {};
    const incomingInputs = Array.isArray(info?.inputs) ? info.inputs : [];
    const incomingMultiInput = incomingInputs.find((input) => input?.name === "multi_input");
    node.__denoHadInputLink = getInputLinkIds(incomingMultiInput).length > 0;
    node.__denoSequencerLayoutStateConfigured = true;
    const hasIncomingLock = Object.prototype.hasOwnProperty.call(
        incomingProperties,
        "denoSequencerManualSizeLocked"
    );
    const incomingLock = hasIncomingLock
        ? normalizeBooleanValue(incomingProperties.denoSequencerManualSizeLocked)
        : false;
    node.properties = node.properties || {};

    if (!incomingLock) {
        node.__denoSequencerHostRestoreSizingPending = true;
        node.__denoSequencerManualSizeLocked = false;
        node.__denoSequencerManualHeight = null;
        node.__denoSequencerInitialAutoFitPending = true;
        node.properties.denoSequencerLayoutVersion = SEQUENCER_LAYOUT_VERSION;
        node.properties.denoSequencerManualSizeLocked = false;
        delete node.properties.denoSequencerManualHeight;
        return;
    }

    const incomingManualHeight = Number(incomingProperties.denoSequencerManualHeight);
    const fallbackHeight = Number(info?.size?.[1]);
    const incomingWidth = Number(info?.size?.[0]);
    const fullSchemaStackHeight = getSequencerFullSchemaStackHeight(
        node,
        Number.isFinite(incomingWidth) && incomingWidth > 0
            ? incomingWidth
            : node.size?.[0]
    );
    const hasCorruptManualHeight = isSequencerCorruptFullStackHeight(
        incomingManualHeight,
        fullSchemaStackHeight
    );
    const hasCorruptFallbackHeight = isSequencerCorruptFullStackHeight(
        fallbackHeight,
        fullSchemaStackHeight
    );

    if (hasCorruptManualHeight && hasCorruptFallbackHeight) {
        node.__denoSequencerHostRestoreSizingPending = true;
        node.__denoSequencerManualSizeLocked = false;
        node.__denoSequencerManualHeight = null;
        node.__denoSequencerInitialAutoFitPending = true;
        node.properties.denoSequencerLayoutVersion = SEQUENCER_LAYOUT_VERSION;
        node.properties.denoSequencerManualSizeLocked = false;
        delete node.properties.denoSequencerManualHeight;
        return;
    }

    let manualHeight = null;
    if (hasCorruptManualHeight) {
        manualHeight = Number.isFinite(fallbackHeight) && fallbackHeight > 0
            ? fallbackHeight
            : null;
    } else if (Number.isFinite(incomingManualHeight) && incomingManualHeight > 0) {
        manualHeight = incomingManualHeight;
    } else if (Number.isFinite(fallbackHeight) && fallbackHeight > 0) {
        manualHeight = fallbackHeight;
    }
    node.__denoSequencerHostRestoreSizingPending = true;
    node.__denoSequencerManualSizeLocked = true;
    node.__denoSequencerManualHeight = manualHeight;
    node.__denoSequencerInitialAutoFitPending = false;
    node.properties.denoSequencerLayoutVersion = SEQUENCER_LAYOUT_VERSION;
    node.properties.denoSequencerManualSizeLocked = true;
    if (manualHeight) {
        node.properties.denoSequencerManualHeight = manualHeight;
    } else {
        delete node.properties.denoSequencerManualHeight;
    }
}

function applySequencerConfiguredDynamicState(node, info) {
    if (!node) {
        return;
    }
    const incomingProperties = info && typeof info.properties === "object" && info.properties
        ? info.properties
        : {};
    const configuredWidgetValues =
        node.__denoSequencerConfiguredDynamicWidgetValues ||
        getSequencerConfiguredDynamicWidgetValues(info);
    node.properties = node.properties || {};

    for (const name of getSequencerDynamicInputNames()) {
        const widget = getSequencerDynamicWidget(node, name) || getWidget(node, name);
        if (Object.prototype.hasOwnProperty.call(incomingProperties, name)) {
            const value = normalizeSequencerOrDefault(name, incomingProperties[name]);
            node.properties[name] = value;
            if (widget) {
                widget.value = value;
            }
            continue;
        }

        delete node.properties[name];
        const configuredValue = configuredWidgetValues?.get?.(name);
        const value = configuredWidgetValues?.has?.(name)
            ? normalizeSequencerOrDefault(name, configuredValue)
            : getSequencerDefaultValue(name);
        if (widget) {
            widget.value = value;
        }
    }
}

function getSequencerConfiguredDynamicWidgetValues(info) {
    const values = Array.isArray(info?.widgets_values) ? info.widgets_values : null;
    if (!values) {
        return new Map();
    }
    const dynamicNames = getSequencerDynamicInputNames();
    const dynamicStart = getSequencerSerializedDynamicStart(values, dynamicNames.length);
    const result = new Map();
    if (dynamicStart < 0) {
        return result;
    }
    for (let offset = 0; offset < dynamicNames.length; offset += 1) {
        const valueIndex = dynamicStart + offset;
        if (valueIndex >= values.length) {
            break;
        }
        const name = dynamicNames[offset];
        result.set(name, normalizeSequencerOrDefault(name, values[valueIndex]));
    }
    return result;
}

function getSequencerSerializedDynamicStart(values, dynamicCount) {
    const candidates = [6, 5, values.length - dynamicCount].filter((index) => Number.isInteger(index) && index >= 0);
    for (const start of candidates) {
        if (values.length >= start + dynamicCount) {
            return start;
        }
    }
    return -1;
}

function shouldIgnoreSequencerConfigureCallback(node, generation, name, rawValue) {
    if (!node || generation === null || generation === undefined) {
        return false;
    }
    if (generation !== node.__denoSequencerConfigureGeneration) {
        return false;
    }
    if (name !== "num_images") {
        return false;
    }
    const currentValue = normalizeSequencerValue(name, node.properties?.[name]);
    const nextValue = normalizeSequencerValue(name, rawValue);
    return currentValue !== undefined &&
        nextValue !== undefined &&
        !Number.isNaN(nextValue) &&
        nextValue !== currentValue;
}

function isStrengthValueName(name) {
    return /^strength_\d+$/.test(name || "");
}

function normalizeBooleanValue(value) {
    if (typeof value === "boolean") {
        return value;
    }
    if (typeof value === "number") {
        return value !== 0;
    }
    if (typeof value === "string") {
        const v = value.trim().toLowerCase();
        if (["false", "0", "off", "no", ""].includes(v)) {
            return false;
        }
        if (["true", "1", "on", "yes"].includes(v)) {
            return true;
        }
    }
    return Boolean(value);
}

function normalizeSequencerValue(name, value) {
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
        if (name === "strength_sync" || name === "bypass") {
            return normalizeBooleanValue(value);
        }
        return value;
    }

    if (name === "num_images" || name === "frame_rate" || name.startsWith("insert_frame_")) {
        return Math.round(numeric);
    }

    if (name === "strength_sync" || name === "bypass") {
        return normalizeBooleanValue(value);
    }

    if (name.startsWith("insert_second_")) {
        return Math.max(0, Number(numeric.toFixed(2)));
    }

    if (isStrengthValueName(name)) {
        return Math.max(0, Math.min(1, Number(numeric.toFixed(2))));
    }

    return value;
}

function getSequencerDefaultValue(name) {
    if (name.startsWith("insert_frame_") || name.startsWith("insert_second_")) {
        return 0;
    }
    if (isStrengthValueName(name)) {
        return 1.0;
    }
    if (name === "num_images") {
        return 1;
    }
    if (name === "bypass") {
        return false;
    }
    return 0;
}

function normalizeSequencerOrDefault(name, value, fallback = undefined) {
    const normalized = normalizeSequencerValue(name, value);
    if (normalized === undefined || Number.isNaN(normalized)) {
        if (fallback !== undefined) {
            const normalizedFallback = normalizeSequencerValue(name, fallback);
            if (normalizedFallback !== undefined && !Number.isNaN(normalizedFallback)) {
                return normalizedFallback;
            }
        }
        return getSequencerDefaultValue(name);
    }
    return normalized;
}

function hasSequencerDynamicState(node) {
    if (!node?.properties) {
        return false;
    }
    for (let index = 1; index <= 50; index += 1) {
        if (node.properties[`insert_frame_${index}`] !== undefined) {
            return true;
        }
        if (node.properties[`insert_second_${index}`] !== undefined) {
            return true;
        }
        if (node.properties[`strength_${index}`] !== undefined) {
            return true;
        }
    }
    return false;
}

function isSequencerPeer(candidate) {
    return candidate?.comfyClass === SEQUENCER_NODE || candidate?.comfyClass === ORIGINAL_SEQUENCER_NODE;
}

function getAllSequencerNodes(referenceNode = null) {
    const graph = referenceNode?.graph || app.graph;
    const registry = sequencerRegistry;
    const result = new Set();

    for (const candidate of registry) {
        if (!candidate || !isSequencerPeer(candidate) || candidate.graph !== graph) {
            registry.delete(candidate);
            continue;
        }

        const inGraph = typeof graph?.getNodeById === "function"
            ? graph.getNodeById(candidate.id) === candidate
            : (graph?._nodes || []).includes(candidate);
        if (!inGraph) {
            registry.delete(candidate);
            continue;
        }

        result.add(candidate);
    }

    for (const candidate of graph?._nodes || []) {
        if (isSequencerPeer(candidate)) {
            result.add(candidate);
            if (candidate.comfyClass === SEQUENCER_NODE && !candidate.__denoSequencerReady) {
                try {
                    setupSequencer(candidate);
                } catch (_err) {}
            }
        }
    }
    return Array.from(result);
}

function canMirrorImageCountFromPeer(targetNode, count) {
    if (!targetNode) {
        return false;
    }
    const normalizedCount = normalizeSequencerValue("num_images", count);
    const upstreamCount = readUpstreamImageCount(targetNode);
    if (typeof upstreamCount === "number") {
        // Respect independently connected chains with different known loader counts.
        return upstreamCount === normalizedCount;
    }
    // If upstream is unresolved (or disconnected), allow peer synchronization.
    return true;
}

function mirrorSequencerImageCount(sourceNode, count) {
    const normalizedCount = normalizeSequencerValue("num_images", count);
    for (const targetNode of getAllSequencerNodes(sourceNode)) {
        if (targetNode === sourceNode) {
            continue;
        }
        if (!canMirrorImageCountFromPeer(targetNode, normalizedCount)) {
            continue;
        }
        targetNode._syncImageCount?.(normalizedCount, { propagate: false });
    }
}

function findStrengthSyncPeer(node) {
    for (const peerNode of getAllSequencerNodes(node)) {
        if (peerNode === node) {
            continue;
        }
        const peerSyncEnabled = peerNode.properties.strength_sync ?? getWidget(peerNode, "strength_sync")?.value ?? true;
        if (peerSyncEnabled) {
            return peerNode;
        }
    }
    return null;
}

function adoptStrengthValuesFromPeer(targetNode, sourceNode) {
    const count = Number(targetNode.properties.num_images ?? getWidget(targetNode, "num_images")?.value ?? 0);
    targetNode.__denoApplyingSync = true;
    for (let index = 1; index <= count; index += 1) {
        const name = `strength_${index}`;
        const sourceWidget = getWidget(sourceNode, name);
        const normalizedValue = normalizeSequencerValue(name, sourceWidget?.value ?? sourceNode.properties[name] ?? 1.0);
        targetNode.properties[name] = normalizedValue;
        const targetWidget = getWidget(targetNode, name);
        if (targetWidget) {
            targetWidget.value = normalizedValue;
        }
    }
    targetNode.__denoApplyingSync = false;
    targetNode._denoUpdateVisibility?.();
    targetNode.setDirtyCanvas?.(true, true);
}

function enableStrengthSync(node) {
    const peerNode = findStrengthSyncPeer(node);
    if (peerNode) {
        adoptStrengthValuesFromPeer(node, peerNode);
        return;
    }
    syncAllStrengthValues(node);
}

function getSequencerNumImagesValue(node, fallbackValue) {
    const upstreamCount = readUpstreamImageCount(node);
    if (typeof upstreamCount === "number") {
        return upstreamCount;
    }
    return normalizeSequencerValue("num_images", fallbackValue);
}

function deferSequencerWidgetUpdate(fn) {
    setTimeout(fn, 0);
}

function scheduleUpstreamCountSync(node, options = {}) {
    const propagate = options?.propagate !== false;
    const delays = [0, 50, 140, 320];
    for (const delay of delays) {
        setTimeout(() => {
            if (!node?.graph) {
                return;
            }
            const multiInputSlot = node.inputs?.find((slot) => slot.name === "multi_input");
            const hasLinks = getInputLinkIds(multiInputSlot).length > 0;
            if (!hasLinks) {
                if (node.__denoHadInputLink) {
                    node.__denoHadInputLink = false;
                    node._syncImageCount?.(0, { propagate: false });
                }
                return;
            }
            node.__denoHadInputLink = true;
            const count = readUpstreamImageCount(node);
            if (typeof count === "number") {
                node._syncImageCount?.(count, { propagate });
            }
        }, delay);
    }
}

function setupSequencer(node) {
    if (node.__denoSequencerReady) {
        resetSequencerInputCatalog(node);
        catalogSequencerDynamicSurfaces(node);
        const count = normalizeSequencerValue(
            "num_images",
            node.properties?.num_images ?? getWidget(node, "num_images")?.value ?? getSequencerDefaultValue("num_images")
        );
        if (typeof node._applyWidgetCount === "function") {
            node._applyWidgetCount(count);
        } else {
            node._denoUpdateVisibility?.();
            node._denoReconcileInputSlots?.();
        }
        return;
    }
    node.__denoSequencerReady = true;
    node.properties = node.properties || {};
    sequencerRegistry.add(node);
    node._currentImageCount = -1;
    node.__denoApplyingSync = false;
    node.__denoHadInputLink = false;

    const strengthSyncWidget = getWidget(node, "strength_sync");
    const initialStrengthSync = normalizeBooleanValue(
        node.properties.strength_sync ?? strengthSyncWidget?.value ?? true
    );
    if (strengthSyncWidget) {
        strengthSyncWidget.value = initialStrengthSync;
    }
    node.properties.strength_sync = initialStrengthSync;
    catalogSequencerDynamicSurfaces(node);
    applySequencerWidgetVisibilityOnly(node);

    const configuredLayoutState = node.__denoSequencerLayoutStateConfigured === true;
    const savedLayoutVersion = Number(node.properties.denoSequencerLayoutVersion || 0);
    const savedManualSizeLocked = configuredLayoutState
        ? normalizeBooleanValue(node.__denoSequencerManualSizeLocked)
        : normalizeBooleanValue(node.properties.denoSequencerManualSizeLocked ?? false);
    const savedManualHeight = configuredLayoutState
        ? Number(node.__denoSequencerManualHeight)
        : Number(node.properties.denoSequencerManualHeight);
    const currentHeight = Number(node.size?.[1]);
    node.__denoSequencerManualSizeLocked = savedManualSizeLocked;
    node.__denoSequencerManualHeight =
        savedManualSizeLocked && Number.isFinite(savedManualHeight) && savedManualHeight > 0
            ? savedManualHeight
            : savedManualSizeLocked && Number.isFinite(currentHeight) && currentHeight > 0
                ? currentHeight
                : null;
    if (!configuredLayoutState) {
        node.__denoSequencerInitialAutoFitPending = !savedManualSizeLocked && savedLayoutVersion < SEQUENCER_LAYOUT_VERSION;
    }
    node.properties.denoSequencerLayoutVersion = SEQUENCER_LAYOUT_VERSION;
    node.properties.denoSequencerManualSizeLocked = savedManualSizeLocked;
    if (node.__denoSequencerManualHeight) {
        node.properties.denoSequencerManualHeight = node.__denoSequencerManualHeight;
    } else {
        delete node.properties.denoSequencerManualHeight;
    }

    if (!node.__denoSequencerSetSizeWrapped) {
        const originalSetSize = node.setSize;
        node.setSize = function (size) {
            const beforeWidth = this.size?.[0];
            const beforeHeight = this.size?.[1];
            const result = originalSetSize
                ? originalSetSize.apply(this, arguments)
                : (this.size = Array.isArray(size) ? [...size] : size);
            const afterWidth = this.size?.[0];
            const afterHeight = this.size?.[1];
            const changed =
                Math.abs(Number(afterWidth ?? 0) - Number(beforeWidth ?? 0)) > 1 ||
                Math.abs(Number(afterHeight ?? 0) - Number(beforeHeight ?? 0)) > 1;
            if (
                changed &&
                !this.__denoSequencerAutoSizing &&
                !this.__denoSequencerInternalLayout &&
                !this.__denoSequencerNativeArrangeSizing &&
                !this.__denoSequencerInitialAutoFitPending &&
                !this.__denoSequencerHostRestoreSizingPending
            ) {
                this.__denoSequencerManualSizeLocked = true;
                if (Number.isFinite(Number(afterHeight)) && Number(afterHeight) > 0) {
                    this.__denoSequencerManualHeight = Number(afterHeight);
                }
                this.properties = this.properties || {};
                this.properties.denoSequencerLayoutVersion = SEQUENCER_LAYOUT_VERSION;
                this.properties.denoSequencerManualSizeLocked = true;
                if (this.__denoSequencerManualHeight) {
                    this.properties.denoSequencerManualHeight = this.__denoSequencerManualHeight;
                }
            }
            return result;
        };
        node.__denoSequencerSetSizeWrapped = true;
    }

    if (!node.__denoSequencerArrangeWrapped) {
        const originalArrange = node.arrange;
        node.arrange = function () {
            const beforeWidth = Number(this.size?.[0]);
            const beforeHeight = Number(this.size?.[1]);
            let result;
            try {
                this.__denoSequencerNativeArrangeSizing = true;
                result = originalArrange?.apply(this, arguments);
            } finally {
                this.__denoSequencerNativeArrangeSizing = false;
            }
            if (this.__denoSequencerGeometryDirty) {
                syncSequencerInputGeometry(this);
                this.__denoSequencerGeometryDirty = false;
            }
            const afterWidth = Number(this.size?.[0]);
            const afterHeight = Number(this.size?.[1]);
            const nativeSizeChanged =
                Math.abs(afterWidth - beforeWidth) > 1 ||
                Math.abs(afterHeight - beforeHeight) > 1;
            if (
                nativeSizeChanged &&
                this.__denoSequencerManualSizeLocked &&
                !this.__denoSequencerInternalLayout
            ) {
                runSequencerInternalLayout(this, () => fitSequencerVisibleSize(this));
            }
            return result;
        };
        node.__denoSequencerArrangeWrapped = true;
    }

    const originalRemoved = node.onRemoved;
    node.onRemoved = function () {
        sequencerRegistry.delete(node);
        if (node.__denoCountPoll) {
            clearInterval(node.__denoCountPoll);
            delete node.__denoCountPoll;
        }
        delete node._syncImageCount;
        originalRemoved?.apply(this, arguments);
    };

    node._denoReconcileInputSlots = function () {
        return reconcileSequencerInputSlots(this);
    };

    // Compatibility hook:
    // WhatDreamsCost MultiImageLoader broadcasts image-count updates to connected nodes
    // via targetNode._syncImageCount(count). Implement the same contract here.
    node._syncImageCount = function (imageCount, options = {}) {
        const count = normalizeSequencerValue("num_images", imageCount);
        const currentCount = Number(this.properties.num_images ?? getWidget(this, "num_images")?.value ?? 0);
        if (count === currentCount) {
            return;
        }

        this.__denoApplyingSync = true;
        const numWidget = getWidget(this, "num_images");
        if (numWidget) {
            numWidget.value = count;
        }
        this.properties.num_images = count;
        this._applyWidgetCount(count);
        this.__denoApplyingSync = false;
        this._denoUpdateVisibility?.();
        this.setDirtyCanvas?.(true, true);

        if (options?.propagate !== false) {
            mirrorSequencerImageCount(this, count);
        }
    };

    node._hookStaticWidgets = function () {
        for (const widget of this.widgets || []) {
            if (widget.__denoStaticWrapped) {
                continue;
            }
            if (!["num_images", "insert_mode", "frame_rate", "strength_sync", "bypass"].includes(widget.name)) {
                continue;
            }

            const originalCallback = widget.callback;
            widget.callback = (value) => {
                const configureGeneration = this.__denoSequencerConfiguring
                    ? this.__denoSequencerConfigureGeneration
                    : null;
                const callbackResult = originalCallback?.apply(widget, [value]);
                deferSequencerWidgetUpdate(() => {
                    const rawValue = value ?? widget.value;
                    if (shouldIgnoreSequencerConfigureCallback(this, configureGeneration, widget.name, rawValue)) {
                        return;
                    }
                    const nextValue = widget.name === "num_images"
                        ? getSequencerNumImagesValue(this, rawValue)
                        : normalizeSequencerValue(widget.name, rawValue);
                    widget.value = nextValue;
                    this.properties[widget.name] = nextValue;

                    if (widget.name === "num_images") {
                        this._applyWidgetCount(nextValue);
                        this._denoUpdateVisibility?.();
                    } else if (widget.name === "strength_sync") {
                        if (nextValue) {
                            enableStrengthSync(this);
                        }
                    } else if (widget.name === "bypass") {
                        this.setDirtyCanvas?.(true, true);
                    } else {
                        syncSequencerState(this, widget.name, nextValue);
                        this._denoUpdateVisibility?.();
                    }
                });
                return callbackResult;
            };
            widget.__denoStaticWrapped = true;
        }
    };

    const originalWidgetChanged = node.onWidgetChanged;
    node.onWidgetChanged = function (name, value, oldValue, widget) {
        const result = originalWidgetChanged?.apply(this, arguments);
        if (this.__denoApplyingSync) {
            return result;
        }

        const widgetName = widget?.name ?? name;
        if (!widgetName) {
            return result;
        }

        const isDynamicWidget =
            widgetName.startsWith("insert_frame_") ||
            widgetName.startsWith("insert_second_") ||
            isStrengthValueName(widgetName);

        // Dynamic widgets are managed by the canonical dynamic widget callback.
        // Handling them here can overwrite in-flight arrow increments.
        if (isDynamicWidget) {
            return result;
        }

        const configureGeneration = this.__denoSequencerConfiguring
            ? this.__denoSequencerConfigureGeneration
            : null;
        const rawValue = value ?? widget?.value;
        if (shouldIgnoreSequencerConfigureCallback(this, configureGeneration, widgetName, rawValue)) {
            return result;
        }
        const normalizedValue = widgetName === "num_images"
            ? getSequencerNumImagesValue(this, rawValue)
            : normalizeSequencerValue(widgetName, rawValue);
        if (widget) {
            widget.value = normalizedValue;
        }
        this.properties[widgetName] = normalizedValue;
        if (widgetName === "num_images") {
            this._applyWidgetCount(normalizedValue);
        } else if (widgetName === "strength_sync") {
            if (normalizedValue) {
                enableStrengthSync(this);
            }
            this.setDirtyCanvas?.(true, true);
        } else if (widgetName === "bypass") {
            this.setDirtyCanvas?.(true, true);
        } else {
            const isStrength = isStrengthValueName(widgetName);
            const strengthSyncEnabled = this.properties.strength_sync ?? getWidget(this, "strength_sync")?.value ?? true;
            if (!isStrength || strengthSyncEnabled) {
                syncSequencerState(this, widgetName, normalizedValue);
            }
        }
        return result;
    };

    node._denoUpdateVisibility = function () {
        catalogSequencerDynamicSurfaces(this);
        const visibleDynamicIndexes = applySequencerWidgetVisibilityOnly(this);

        composeSequencerWidgetList(this, visibleDynamicIndexes);
        this._denoReconcileInputSlots?.();
        syncSequencerInputGeometry(this);
        runSequencerInternalLayout(this, () => {
            this.arrange?.();
            normalizeSequencerVisibleWidgetPositions(this);
            syncSequencerInputGeometry(this);
            fitSequencerVisibleSize(this);
        });
        this.setDirtyCanvas?.(true, true);
    };

    node._applyWidgetCount = function (count, options = {}) {
        this._hookStaticWidgets();
        const normalizedCount = Math.max(0, Math.min(Number(count) || 0, 50));
        const width = this.size?.[0] ?? 360;
        const configureGeneration = Number.isFinite(Number(options?.configureGeneration))
            ? Number(options.configureGeneration)
            : null;
        catalogSequencerDynamicSurfaces(this);

        if (this.widgets) {
            for (const widget of this.widgets) {
                const name = widget.name || "";
                if (
                    name.startsWith("insert_frame_") ||
                    name.startsWith("insert_second_") ||
                    isStrengthValueName(name)
                ) {
                    // Preserve already-saved properties first, then fall back to current widget value.
                    this.properties[name] = normalizeSequencerOrDefault(
                        name,
                        this.properties[name],
                        widget.value
                    );
                }
            }
        }

        const orderedDynamicWidgets = [];
        for (let index = 1; index <= 50; index += 1) {
            orderedDynamicWidgets.push(ensureSequencerHeaderWidget(this, index));
            orderedDynamicWidgets.push(ensureSequencerDynamicWidget(this, "number", `insert_frame_${index}`, 0, { min: -9999, max: 9999, step: 1, precision: 0 }));
            orderedDynamicWidgets.push(ensureSequencerDynamicWidget(this, "number", `insert_second_${index}`, 0.0, { min: 0.0, max: 9999.0, step: 0.01, precision: 2 }));
            orderedDynamicWidgets.push(ensureSequencerDynamicWidget(this, "number", `strength_${index}`, 1.0, { min: 0.0, max: 1.0, step: 0.01, precision: 2 }));
        }
        this.properties.num_images = normalizedCount;
        this._currentImageCount = normalizedCount;
        applySequencerWidgetVisibilityOnly(this);
        this._denoUpdateVisibility?.();
        this._denoReconcileInputSlots?.();
        this.setDirtyCanvas?.(true, true);
        requestAnimationFrame(() => {
            if (
                configureGeneration !== null &&
                configureGeneration !== Number(this.__denoSequencerConfigureGeneration || 0)
            ) {
                return;
            }
            syncSequencerInputGeometry(this);
            runSequencerInternalLayout(this, () => {
                this.arrange?.();
                normalizeSequencerVisibleWidgetPositions(this);
                syncSequencerInputGeometry(this);
                fitSequencerVisibleSize(this, width);
            });
        });
    };

    const originalConnectInput = node.onConnectInput;
    node.onConnectInput = function (inputIndex) {
        const result = originalConnectInput?.apply(this, arguments);
        if (result === false) {
            return result;
        }
        if (this.inputs?.[inputIndex]?.name === "multi_input") {
            this.__denoHadInputLink = true;
            scheduleUpstreamCountSync(this);
        }
        this._denoUpdateVisibility?.();
        return result;
    };

    const originalConnectionsChange = node.onConnectionsChange;
    node.onConnectionsChange = function (type, index, connected, linkInfo) {
        originalConnectionsChange?.apply(this, arguments);
        if (type !== 1) {
            return;
        }
        const inputName = this.inputs?.[index]?.name;
        if (inputName === "multi_input") {
            if (connected) {
                this.__denoHadInputLink = true;
                scheduleUpstreamCountSync(this);
                this._denoUpdateVisibility?.();
                return;
            }
            if (this.__denoHadInputLink) {
                this.__denoHadInputLink = false;
                this._syncImageCount?.(0, { propagate: false });
            }
            this._denoUpdateVisibility?.();
            return;
        }
        if (getSequencerDynamicInputInfo(inputName)) {
            this._denoUpdateVisibility?.();
        }
    };

    const setupConfigureGeneration = Number(node.__denoSequencerConfigureGeneration || 0);
    setTimeout(() => {
        if (setupConfigureGeneration !== Number(node.__denoSequencerConfigureGeneration || 0)) {
            return;
        }
        try {
            // Keep values loaded from workflow JSON intact.
            // Peer clone is only for fresh sequencer nodes with no dynamic state yet.
            if (!node.__denoLoadedFromWorkflow && !hasSequencerDynamicState(node)) {
                const peerNode = getAllSequencerNodes(node).find((candidate) => candidate !== node);
                if (peerNode) {
                    cloneSequencerState(peerNode, node);
                }
            }
            const count = readUpstreamImageCount(node);
            if (typeof count === "number") {
                node._syncImageCount?.(count);
            }
            node._applyWidgetCount(
                node.properties.num_images ?? getWidget(node, "num_images")?.value ?? 0,
                { configureGeneration: setupConfigureGeneration }
            );
            scheduleUpstreamCountSync(node, { propagate: false });
        } finally {
            clearSequencerHostRestoreSizingPending(node, setupConfigureGeneration);
        }
    }, 50);

    // Keep count in sync even when an intermediate node sits between loader and sequencer.
    node.__denoCountPoll = setInterval(() => {
        if (!node.graph) {
            if (node.__denoCountPoll) {
                clearInterval(node.__denoCountPoll);
                delete node.__denoCountPoll;
            }
            return;
        }
        const multiInputSlot = node.inputs?.find((slot) => slot.name === "multi_input");
        const hasLinks = getInputLinkIds(multiInputSlot).length > 0;
        if (!hasLinks) {
            if (node.__denoHadInputLink) {
                node.__denoHadInputLink = false;
                node._syncImageCount?.(0, { propagate: false });
            }
            return;
        }
        node.__denoHadInputLink = true;
        const count = readUpstreamImageCount(node);
        if (typeof count !== "number") {
            return;
        }
        const currentCount = Number(node.properties.num_images ?? getWidget(node, "num_images")?.value ?? 0);
        if (count !== currentCount) {
            node._syncImageCount?.(count);
        }
    }, 800);
}

function syncSequencerState(sourceNode, changedName, value) {
    if (changedName === "num_images") {
        return;
    }

    const isStrength = isStrengthValueName(changedName);
    const normalizedValue = normalizeSequencerValue(changedName, value);
    const sourceAllowsStrengthSync =
        sourceNode.properties.strength_sync ?? getWidget(sourceNode, "strength_sync")?.value ?? true;
    if (isStrength && !sourceAllowsStrengthSync) {
        return;
    }

    for (const targetNode of getAllSequencerNodes(sourceNode)) {
        if (targetNode === sourceNode) {
            continue;
        }

        if (isStrength) {
            const targetAllowsStrengthSync = targetNode.properties.strength_sync ?? getWidget(targetNode, "strength_sync")?.value ?? true;
            if (!targetAllowsStrengthSync) {
                continue;
            }
        }

        const currentTargetValue = normalizeSequencerValue(
            changedName,
            targetNode.properties[changedName] ?? getWidget(targetNode, changedName)?.value
        );
        if (currentTargetValue === normalizedValue) {
            continue;
        }

        targetNode.__denoApplyingSync = true;
        targetNode.properties[changedName] = normalizedValue;
        const widget = getWidget(targetNode, changedName);
        if (widget) {
            widget.value = normalizedValue;
        }
        if (changedName === "num_images") {
            targetNode._applyWidgetCount?.(normalizedValue);
        }
        targetNode._denoUpdateVisibility?.();
        targetNode.setDirtyCanvas?.(true, true);
        targetNode.__denoApplyingSync = false;
    }
}

function cloneSequencerState(sourceNode, targetNode) {
    targetNode.__denoApplyingSync = true;
    const cloneProperties = collectSequencerCloneProperties(sourceNode);
    targetNode.properties ||= {};
    Object.assign(targetNode.properties, cloneProperties);

    const count = Number(cloneProperties.num_images ?? sourceNode.properties?.num_images ?? getWidget(sourceNode, "num_images")?.value ?? 0);
    targetNode._applyWidgetCount?.(count);

    for (const widget of targetNode.widgets || []) {
        const name = widget.name || "";
        if (targetNode.properties[name] !== undefined) {
            const normalizedValue = normalizeSequencerValue(name, targetNode.properties[name]);
            targetNode.properties[name] = normalizedValue;
            widget.value = normalizedValue;
        }
    }

    targetNode._denoUpdateVisibility?.();
    targetNode.setDirtyCanvas?.(true, true);
    targetNode.__denoApplyingSync = false;
}

function collectSequencerCloneProperties(sourceNode) {
    const properties = {};
    for (const name of SEQUENCER_CLONE_PROPERTY_NAMES) {
        const value = sourceNode.properties?.[name] ?? getWidget(sourceNode, name)?.value;
        if (value !== undefined) {
            properties[name] = normalizeSequencerValue(name, value);
        }
    }
    for (let index = 1; index <= 50; index += 1) {
        for (const name of [`insert_frame_${index}`, `insert_second_${index}`, `strength_${index}`]) {
            const widget = getSequencerDynamicWidget(sourceNode, name) || getWidget(sourceNode, name);
            const value = sourceNode.properties?.[name] ?? widget?.value;
            if (value !== undefined) {
                properties[name] = normalizeSequencerValue(name, value);
            }
        }
    }
    return properties;
}

function syncAllStrengthValues(sourceNode) {
    const count = Number(sourceNode.properties.num_images ?? getWidget(sourceNode, "num_images")?.value ?? 0);
    for (let index = 1; index <= count; index += 1) {
        const widget = getWidget(sourceNode, `strength_${index}`);
        const value = normalizeSequencerValue(`strength_${index}`, widget?.value ?? sourceNode.properties[`strength_${index}`]);
        if (value !== undefined) {
            syncSequencerState(sourceNode, `strength_${index}`, value);
        }
    }
}

function getSequencerDynamicInputInfo(name) {
    const match = /^(insert_frame|insert_second|strength)_(\d+)$/.exec(String(name || ""));
    if (!match) {
        return null;
    }
    return {
        kind: match[1],
        index: Number(match[2]),
    };
}

function isSequencerHeaderName(name) {
    return /^header_\d+$/.test(name || "");
}

function isSequencerManagedWidgetName(name) {
    return !!getSequencerDynamicInputInfo(name) || isSequencerHeaderName(name);
}

function ensureSequencerSurfaceMaps(node) {
    if (!node.__denoSequencerDynamicWidgets) {
        node.__denoSequencerDynamicWidgets = new Map();
    }
    if (!node.__denoSequencerHeaderWidgets) {
        node.__denoSequencerHeaderWidgets = new Map();
    }
    if (!node.__denoSequencerInputByName) {
        node.__denoSequencerInputByName = new Map();
    }
    if (!node.__denoSequencerStaticInputs) {
        node.__denoSequencerStaticInputs = [];
    }
}

function resetSequencerInputCatalog(node) {
    if (!node) {
        return;
    }
    for (const input of node.__denoSequencerInputByName?.values?.() || []) {
        clearSequencerInputRuntimeWidget(input);
        input.pos = undefined;
    }
    node.__denoSequencerInputByName = new Map();
    node.__denoSequencerStaticInputs = [];
}

function registerSequencerDynamicWidget(node, widget, name) {
    if (!node || !widget || !getSequencerDynamicInputInfo(name)) {
        return widget;
    }
    ensureSequencerSurfaceMaps(node);
    widget.name = name;
    widget.__denoSequencerDynamic = true;
    node.__denoSequencerDynamicWidgets.set(name, widget);

    const input = (node.inputs || []).find((slot) => slot?.name === name);
    if (input) {
        registerSequencerInputSlot(node, input);
        bindSequencerInputWidget(input, widget, { runtime: false });
    }
    return widget;
}

function registerSequencerInputSlot(node, input) {
    if (!node || !input?.name) {
        return input;
    }
    ensureSequencerSurfaceMaps(node);
    const name = input.name;
    if (getSequencerDynamicInputInfo(name)) {
        node.__denoSequencerInputByName.set(name, input);
        const widget = getSequencerDynamicWidget(node, name);
        if (widget) {
            bindSequencerInputWidget(input, widget, { runtime: false });
        }
    }
    return input;
}

function getSequencerDynamicInputType(name) {
    const info = getSequencerDynamicInputInfo(name);
    if (!info) {
        return "FLOAT";
    }
    return info.kind === "insert_frame" ? "INT" : "FLOAT";
}

function ensureSequencerInputSlot(node, name) {
    if (!node || !getSequencerDynamicInputInfo(name)) {
        return null;
    }
    ensureSequencerSurfaceMaps(node);
    let input =
        node.__denoSequencerInputByName.get(name) ||
        (node.inputs || []).find((slot) => slot?.name === name);
    if (!input) {
        input = {
            name,
            type: getSequencerDynamicInputType(name),
            link: null,
            widget: { name },
        };
    }
    input.name = name;
    input.type = input.type || getSequencerDynamicInputType(name);
    registerSequencerInputSlot(node, input);
    const widget = getSequencerDynamicWidget(node, name);
    if (widget) {
        bindSequencerInputWidget(input, widget, { runtime: false });
    }
    return input;
}

function markSequencerGeometryDirty(node) {
    if (node) {
        node.__denoSequencerGeometryDirty = true;
    }
}

function getSequencerDynamicInputNames() {
    const names = [];
    for (let index = 1; index <= 50; index += 1) {
        names.push(`insert_frame_${index}`, `insert_second_${index}`, `strength_${index}`);
    }
    return names;
}

function getSequencerStaticInputs(node) {
    ensureSequencerSurfaceMaps(node);
    const currentStaticInputs = (node.inputs || []).filter(
        (input) => input?.name && !getSequencerDynamicInputInfo(input.name)
    );
    if (currentStaticInputs.length) {
        node.__denoSequencerStaticInputs = currentStaticInputs;
    }
    return node.__denoSequencerStaticInputs || [];
}

function clearSequencerInactiveInput(node, input) {
    if (!node || !input) {
        return;
    }
    const widget = getSequencerDynamicWidget(node, input.name);
    if (widget) {
        bindSequencerInputWidget(input, widget, { runtime: false });
    }
    clearSequencerInputRuntimeWidget(input);
    input.pos = undefined;
}

function reconcileSequencerLinkTargetSlots(node) {
    if (!node?.graph) {
        return false;
    }
    let changed = false;
    for (let index = 0; index < (node.inputs || []).length; index += 1) {
        const input = node.inputs[index];
        for (const linkId of getInputLinkIds(input)) {
            const link = getGraphLink(node.graph, linkId);
            if (!link || (node.id !== undefined && link.target_id !== undefined && link.target_id !== node.id)) {
                continue;
            }
            if (link.target_slot !== index) {
                link.target_slot = index;
                changed = true;
            }
        }
    }
    return changed;
}

function bindSequencerInputWidget(input, widget, options = {}) {
    if (!input || !widget?.name) {
        return;
    }
    const bindRuntime = options.runtime !== false;
    const metadata = { name: widget.name };
    const widgetDescriptor = Object.getOwnPropertyDescriptor(input, "widget");
    const needsWidgetMetadata =
        !input.widget ||
        input.widget === widget ||
        typeof input.widget !== "object" ||
        input.widget.name !== widget.name ||
        Object.keys(input.widget).some((key) => key !== "name") ||
        widgetDescriptor?.enumerable === false;

    if (needsWidgetMetadata) {
        let assigned = false;
        try {
            input.widget = metadata;
            assigned = input.widget?.name === widget.name && input.widget !== widget;
        } catch (_) {
            assigned = false;
        }
        if (!assigned || Object.prototype.propertyIsEnumerable.call(input, "widget") === false) {
            try {
                Object.defineProperty(input, "widget", {
                    value: metadata,
                    writable: true,
                    configurable: true,
                    enumerable: true,
                });
            } catch (_) {
                // Some ComfyUI builds expose the widget metadata through a stricter slot object.
                // Leave the native slot alone if it refuses redefinition; _widget still carries
                // the runtime object for normal LiteGraph behavior.
            }
        }
    }

    if (bindRuntime) {
        bindSequencerInputRuntimeWidget(input, widget);
    }
}

function bindSequencerInputRuntimeWidget(input, widget) {
    if (!input || !widget?.name) {
        return;
    }
    try {
        input._widget = widget;
    } catch (_) {
        // Plain-object harnesses and older ComfyUI slot shapes can still resolve by name.
    }
    const ownRuntimeWidget = Object.getOwnPropertyDescriptor(input, "_widget");
    if (ownRuntimeWidget?.enumerable) {
        try {
            Object.defineProperty(input, "_widget", {
                value: ownRuntimeWidget.value,
                writable: true,
                configurable: true,
                enumerable: false,
            });
        } catch (_) {
            // If a host slot refuses a non-enumerable runtime binding, keep the native behavior.
        }
    }
}

function clearSequencerInputRuntimeWidget(input) {
    if (!input) {
        return;
    }
    try {
        input._widget = undefined;
    } catch (_) {
        // Older slot shapes may reject assignment; try to shadow stale runtime state below.
    }
    const runtimeWidget = resolveSequencerInputWidget(input);
    const ownRuntimeWidget = Object.getOwnPropertyDescriptor(input, "_widget");
    if (runtimeWidget || ownRuntimeWidget?.enumerable) {
        try {
            Object.defineProperty(input, "_widget", {
                value: undefined,
                writable: true,
                configurable: true,
                enumerable: false,
            });
        } catch (_) {
            // If the host slot refuses redefinition, keep metadata-only classification as fallback.
        }
    }
}

function resolveSequencerInputWidget(input) {
    if (!input) {
        return null;
    }
    const runtimeWidget = input._widget;
    if (runtimeWidget && typeof runtimeWidget.deref === "function") {
        return runtimeWidget.deref() || null;
    }
    if (
        runtimeWidget &&
        typeof runtimeWidget === "object" &&
        runtimeWidget !== input.widget &&
        typeof runtimeWidget.name === "string"
    ) {
        return runtimeWidget;
    }
    return null;
}

function applySequencerWidgetVisibilityOnly(node) {
    if (!node) {
        return new Set();
    }
    const count = Number(node.properties?.num_images ?? getWidget(node, "num_images")?.value ?? 0);
    const mode = node.properties?.insert_mode ?? getWidget(node, "insert_mode")?.value ?? "frames";
    const visibleDynamicIndexes = new Set();

    for (const [name, widget] of node.__denoSequencerDynamicWidgets || []) {
        const info = getSequencerDynamicInputInfo(name);
        if (!info) {
            continue;
        }
        const visible = shouldShowSequencerDynamicWidget(node, name, count, mode);
        if (visible) {
            visibleDynamicIndexes.add(info.index);
        }
        toggleWidgetVisibility(widget, visible);
    }

    for (const [index, widget] of node.__denoSequencerHeaderWidgets || []) {
        toggleWidgetVisibility(widget, visibleDynamicIndexes.has(Number(index)));
    }

    return visibleDynamicIndexes;
}

function syncSequencerInputGeometry(node) {
    const count = Number(node?.properties?.num_images ?? getWidget(node, "num_images")?.value ?? 0);
    const mode = node?.properties?.insert_mode ?? getWidget(node, "insert_mode")?.value ?? "frames";
    for (const input of node?.inputs || []) {
        const name = input?.name;
        if (!getSequencerDynamicInputInfo(name)) {
            continue;
        }
        const widget = getSequencerDynamicWidget(node, name);
        if (widget) {
            bindSequencerInputWidget(input, widget, { runtime: false });
        }
        const visible =
            widget &&
            shouldShowSequencerDynamicWidget(node, name, count, mode) &&
            !widget.hidden &&
            widget.type !== "hidden";
        if (!visible) {
            clearSequencerInputRuntimeWidget(input);
            input.pos = undefined;
            continue;
        }
        bindSequencerInputRuntimeWidget(input, widget);
        const widgetY = Number.isFinite(widget.last_y) ? widget.last_y : widget.y;
        if (!Number.isFinite(widgetY)) {
            continue;
        }
        input.pos = [10, widgetY + 10];
    }
}

function normalizeSequencerVisibleWidgetPositions(node, width = node?.size?.[0] ?? 360) {
    if (!node?.widgets?.length) {
        return;
    }
    const visibleWidgets = node.widgets.filter((widget) => widget && !widget.hidden && widget.type !== "hidden");
    const finiteYValues = visibleWidgets
        .map((widget) => Number.isFinite(widget.last_y) ? widget.last_y : widget.y)
        .filter((y) => Number.isFinite(y) && y >= 0 && y < 800);
    let cursor = finiteYValues.length ? Math.min(...finiteYValues) : 80;
    for (const widget of visibleWidgets) {
        widget.y = cursor;
        widget.last_y = cursor;
        cursor += getSequencerVisibleWidgetHeight(widget, width) + 4;
    }
}

function getSequencerWidgetStackHeight(widget, width, { includeHidden = false } = {}) {
    if (!widget) {
        return getSequencerDefaultWidgetHeight();
    }
    if (!includeHidden && (widget.hidden || widget.type === "hidden")) {
        return 0;
    }
    const computeSize =
        includeHidden && typeof widget.__denoOrigComputeSize === "function"
            ? widget.__denoOrigComputeSize
            : widget.computeSize;
    const computedSize =
        typeof computeSize === "function"
            ? computeSize.call(widget, width)
            : null;
    const computedHeight = Array.isArray(computedSize) ? computedSize[1] : null;
    if (Number.isFinite(computedHeight) && computedHeight > 0) {
        return computedHeight;
    }
    if (Number.isFinite(widget.computedHeight) && widget.computedHeight > 0) {
        return widget.computedHeight;
    }
    return getSequencerDefaultWidgetHeight();
}

function getSequencerDefaultWidgetHeight() {
    return (
        typeof window !== "undefined" && window.LiteGraph?.NODE_WIDGET_HEIGHT
            ? window.LiteGraph.NODE_WIDGET_HEIGHT
            : 20
    );
}

function getSequencerVisibleWidgetHeight(widget, width) {
    return getSequencerWidgetStackHeight(widget, width);
}

function getSequencerFullSchemaStackHeight(node, width = node?.size?.[0] ?? 360) {
    const effectiveWidth = Number.isFinite(Number(width)) && Number(width) > 0
        ? Number(width)
        : 360;
    const widgetByName = new Map();
    for (const widget of node?.widgets || []) {
        if (widget?.name) {
            widgetByName.set(widget.name, widget);
        }
    }
    for (const [name, widget] of node?.__denoSequencerDynamicWidgets || []) {
        if (name && widget) {
            widgetByName.set(name, widget);
        }
    }

    let height = SEQUENCER_FULL_SCHEMA_STACK_BASE_HEIGHT;
    for (const name of [...SEQUENCER_CLONE_PROPERTY_NAMES, ...getSequencerDynamicInputNames()]) {
        height += getSequencerWidgetStackHeight(widgetByName.get(name), effectiveWidth, { includeHidden: true }) + 4;
    }
    return Math.max(140, Math.ceil(height));
}

function isSequencerCorruptFullStackHeight(height, fullSchemaStackHeight) {
    const candidateHeight = Number(height);
    const stackHeight = Number(fullSchemaStackHeight);
    if (
        !Number.isFinite(candidateHeight) ||
        candidateHeight <= 0 ||
        !Number.isFinite(stackHeight) ||
        stackHeight <= 0
    ) {
        return false;
    }
    return Math.abs(candidateHeight - stackHeight) <= SEQUENCER_CORRUPT_HEIGHT_TOLERANCE;
}

function isSequencerVueNodesMode() {
    if (typeof window === "undefined") {
        return false;
    }
    return !!window.LiteGraph?.vueNodesMode;
}

function runSequencerInternalLayout(node, callback) {
    if (!node || typeof callback !== "function") {
        return undefined;
    }
    const previous = node.__denoSequencerInternalLayout;
    node.__denoSequencerInternalLayout = true;
    try {
        return callback();
    } finally {
        node.__denoSequencerInternalLayout = previous;
    }
}

function fitSequencerVisibleSize(node, width = node?.size?.[0] ?? 360) {
    if (!node || node.flags?.collapsed) {
        return;
    }
    if (isSequencerVueNodesMode()) {
        const contentHeight = Math.ceil(Number(node.computeSize?.()?.[1]));
        const currentHeight = Number(node.size?.[1]);
        if (
            !node.__denoSequencerManualSizeLocked &&
            Number.isFinite(contentHeight) &&
            currentHeight - contentHeight > 1
        ) {
            try {
                node.__denoSequencerAutoSizing = true;
                node.setSize?.([node.size[0], contentHeight]);
            } finally {
                node.__denoSequencerAutoSizing = false;
            }
        }
        node.__denoSequencerInitialAutoFitPending = false;
        clearSequencerHostRestoreSizingPending(node);
        return;
    }
    let bottom = 0;
    for (const widget of node.widgets || []) {
        if (!widget || widget.hidden || widget.type === "hidden") {
            continue;
        }
        const y = Number.isFinite(widget.last_y) ? widget.last_y : widget.y;
        if (!Number.isFinite(y)) {
            continue;
        }
        bottom = Math.max(bottom, y + getSequencerVisibleWidgetHeight(widget, width) + 8);
    }
    const requiredHeight = Math.max(140, Math.ceil(bottom));
    const storedManualHeight = Number(
        node.__denoSequencerManualHeight || node.properties?.denoSequencerManualHeight
    );
    let manualBaseHeight = null;
    if (node.__denoSequencerManualSizeLocked && !node.__denoSequencerInitialAutoFitPending) {
        if (Number.isFinite(storedManualHeight) && storedManualHeight > 0) {
            manualBaseHeight = storedManualHeight;
        } else {
            const currentHeight = Number(node.size?.[1]);
            const hasCorruptCurrentHeight = isSequencerCorruptFullStackHeight(
                currentHeight,
                getSequencerFullSchemaStackHeight(node, width)
            );
            manualBaseHeight =
                Number.isFinite(currentHeight) && currentHeight > 0 && !hasCorruptCurrentHeight
                    ? currentHeight
                    : requiredHeight;
        }
    }
    const height =
        Number.isFinite(manualBaseHeight) && manualBaseHeight > 0
            ? Math.max(requiredHeight, Math.ceil(manualBaseHeight))
            : requiredHeight;
    if (!Array.isArray(node.size)) {
        node.size = [width, height];
        node.__denoSequencerInitialAutoFitPending = false;
        clearSequencerHostRestoreSizingPending(node);
        return;
    }
    if (Math.abs((node.size[1] ?? 0) - height) > 1 || Math.abs((node.size[0] ?? width) - width) > 1) {
        try {
            node.__denoSequencerAutoSizing = true;
            node.setSize?.([width, height]);
        } finally {
            node.__denoSequencerAutoSizing = false;
            node.__denoSequencerInitialAutoFitPending = false;
            clearSequencerHostRestoreSizingPending(node);
        }
    } else {
        node.__denoSequencerInitialAutoFitPending = false;
        clearSequencerHostRestoreSizingPending(node);
    }
}

function registerSequencerHeaderWidget(node, widget, index) {
    if (!node || !widget) {
        return widget;
    }
    ensureSequencerSurfaceMaps(node);
    const name = `header_${index}`;
    widget.name = name;
    widget.serialize = false;
    widget.__denoSequencerHeader = true;
    node.__denoSequencerHeaderWidgets.set(index, widget);
    return widget;
}

function catalogSequencerDynamicSurfaces(node) {
    ensureSequencerSurfaceMaps(node);

    const staticInputs = [];
    for (const input of node?.inputs || []) {
        if (!input?.name) {
            continue;
        }
        if (getSequencerDynamicInputInfo(input.name)) {
            registerSequencerInputSlot(node, input);
        } else {
            staticInputs.push(input);
        }
    }
    if (staticInputs.length) {
        node.__denoSequencerStaticInputs = staticInputs;
    }

    for (const widget of node?.widgets || []) {
        const name = widget?.name || "";
        if (getSequencerDynamicInputInfo(name)) {
            registerSequencerDynamicWidget(node, widget, name);
        } else if (isSequencerHeaderName(name)) {
            registerSequencerHeaderWidget(node, widget, Number(name.split("_").pop()));
        }
    }

    for (const [name, input] of node.__denoSequencerInputByName || []) {
        const existingWidget =
            node.__denoSequencerDynamicWidgets.get(name) ||
            resolveSequencerInputWidget(input);
        if (existingWidget) {
            registerSequencerDynamicWidget(node, existingWidget, name);
        }
    }
}

function getSequencerDynamicWidget(node, name) {
    if (!node) {
        return null;
    }
    ensureSequencerSurfaceMaps(node);
    return node.__denoSequencerDynamicWidgets?.get(name) || null;
}

function getSequencerHeaderWidget(node, index) {
    ensureSequencerSurfaceMaps(node);
    return node.__denoSequencerHeaderWidgets?.get(index) || getWidget(node, `header_${index}`) || null;
}

function getSequencerInputByName(node, name) {
    if (!node || !name) {
        return null;
    }
    ensureSequencerSurfaceMaps(node);
    return node.__denoSequencerInputByName.get(name) ||
        (node.inputs || []).find((slot) => slot?.name === name) ||
        null;
}

function composeSequencerWidgetList(node, visibleDynamicIndexes) {
    if (!node) {
        return;
    }
    ensureSequencerSurfaceMaps(node);
    const staticWidgets = (node.widgets || []).filter(
        (widget) => !isSequencerManagedWidgetName(widget?.name)
    );
    const visibleWidgets = [];
    for (let index = 1; index <= 50; index += 1) {
        if (!visibleDynamicIndexes.has(index)) {
            continue;
        }
        const header = getSequencerHeaderWidget(node, index);
        if (header && !header.hidden && header.type !== "hidden") {
            visibleWidgets.push(header);
        }
        for (const name of [`insert_frame_${index}`, `insert_second_${index}`, `strength_${index}`]) {
            const widget = node.__denoSequencerDynamicWidgets.get(name);
            if (widget && !widget.hidden && widget.type !== "hidden") {
                visibleWidgets.push(widget);
            }
        }
    }
    node.widgets = [...staticWidgets, ...visibleWidgets];
}

function hasSequencerInputLink(node, name, input = getSequencerInputByName(node, name)) {
    if (!input) {
        return false;
    }
    const graph = node?.graph || app.graph;
    for (const linkId of getInputLinkIds(input)) {
        const link = getGraphLink(graph, linkId);
        if (!link) {
            continue;
        }
        if (node?.id !== undefined && link.target_id !== undefined && link.target_id !== node.id) {
            continue;
        }
        const targetSlot = Number(link.target_slot);
        if (!Number.isInteger(targetSlot)) {
            continue;
        }
        if (node.inputs?.[targetSlot]?.name === name) {
            return true;
        }
    }
    return false;
}

function isSequencerInputVisibleForTopology(name, count, mode) {
    const info = getSequencerDynamicInputInfo(name);
    if (!info) {
        return true;
    }
    if (info.index > count) {
        return false;
    }
    if (info.kind === "strength") {
        return true;
    }
    if (info.kind === "insert_frame") {
        return mode === "frames";
    }
    if (info.kind === "insert_second") {
        return mode === "seconds";
    }
    return true;
}

function hasExplicitSequencerUseEverywherePin(node, name) {
    return node?.properties?.ue_properties?.widget_ue_connectable?.[name] === true;
}

function hasSequencerFloatingLinks(input) {
    return Boolean(
        input?._floatingLinks &&
        typeof input._floatingLinks === "object" &&
        Number(input._floatingLinks.size) > 0
    );
}

function getSequencerInputPinReasons(node, name, input = getSequencerInputByName(node, name)) {
    const reasons = new Set();
    const count = Number(node?.properties?.num_images ?? getWidget(node, "num_images")?.value ?? 0);
    const mode = node?.properties?.insert_mode ?? getWidget(node, "insert_mode")?.value ?? "frames";
    if (isSequencerInputVisibleForTopology(name, count, mode)) {
        reasons.add("visible_topology");
    }
    if (hasSequencerInputLink(node, name, input)) {
        reasons.add("real_link");
    }
    if (hasExplicitSequencerUseEverywherePin(node, name)) {
        reasons.add("use_everywhere_connectable");
    }
    if (hasSequencerFloatingLinks(input)) {
        reasons.add("floating_link");
    }
    return reasons;
}

function shouldShowSequencerDynamicWidget(node, name, count, mode) {
    const info = getSequencerDynamicInputInfo(name);
    if (!info) {
        return true;
    }
    return getSequencerInputPinReasons(node, name).size > 0;
}

function ensureSequencerHeaderWidget(node, index) {
    const existing = getSequencerHeaderWidget(node, index);
    if (existing) {
        return registerSequencerHeaderWidget(node, existing, index);
    }
    return registerSequencerHeaderWidget(node, {
        name: `header_${index}`,
        type: "text",
        serialize: false,
        draw(ctx, currentNode, widgetWidth, y) {
            ctx.save();
            ctx.strokeStyle = "#333";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(10, y + 5);
            ctx.lineTo(widgetWidth - 10, y + 5);
            ctx.stroke();
            ctx.fillStyle = "#dddddd";
            ctx.font = "bold 12px Arial";
            ctx.textAlign = "left";
            ctx.fillText(`Image #${index}`, 10, y + 24);
            ctx.restore();
        },
        computeSize(widgetWidth) {
            return [widgetWidth, 35];
        },
    }, index);
}

function ensureSequencerDynamicWidget(node, type, name, fallbackValue, options) {
    let widget = getSequencerDynamicWidget(node, name);
    const savedValue = node.properties?.[name];
    const configuredWidgetValue = node.__denoSequencerConfiguredDynamicWidgetValues?.get?.(name);
    const initialValue = normalizeSequencerOrDefault(
        name,
        savedValue ?? configuredWidgetValue ?? widget?.value,
        fallbackValue
    );
    node.properties[name] = initialValue;

    if (!widget) {
        widget = node.addWidget(type, name, initialValue, null, options);
    }
    registerSequencerDynamicWidget(node, widget, name);
    widget.value = initialValue;
    if (options && typeof options === "object") {
        widget.options = { ...(widget.options || {}), ...options };
    }
    wireSequencerDynamicWidget(node, widget, name, fallbackValue);
    return widget;
}

function wireSequencerDynamicWidget(node, widget, name, fallbackValue) {
    if (widget.__denoSequencerWrapped) {
        return;
    }
    const originalCallback = widget.callback;
    widget.callback = (value) => {
        originalCallback?.apply(widget, [value]);
        const applyValue = (rawValue) => {
            const prevValue = normalizeSequencerOrDefault(name, node.properties[name], fallbackValue);
            let nextValue = normalizeSequencerValue(name, rawValue);
            if (nextValue === undefined || Number.isNaN(nextValue)) {
                nextValue = normalizeSequencerOrDefault(name, rawValue, prevValue);
            }

            const isInsertFrameParam = name.startsWith("insert_frame_");
            const isFineStepParam = name.startsWith("insert_second_") || isStrengthValueName(name);
            const rawNumeric = Number(rawValue);
            const prevNumeric = Number(prevValue);
            if (
                (isFineStepParam || isInsertFrameParam) &&
                Number.isFinite(rawNumeric) &&
                Number.isFinite(prevNumeric) &&
                nextValue === prevValue &&
                rawNumeric !== prevNumeric
            ) {
                const delta = Math.abs(rawNumeric - prevNumeric);
                const isLikelyArrowDelta = isInsertFrameParam ? delta <= 0.11 : true;
                if (isLikelyArrowDelta) {
                    const direction = rawNumeric > prevNumeric ? 1 : -1;
                    const step = isInsertFrameParam ? 1 : 0.01;
                    nextValue = normalizeSequencerValue(name, prevNumeric + direction * step);
                }
            }

            const normalizedWidgetValue = normalizeSequencerOrDefault(
                name,
                widget.value ?? rawValue,
                nextValue
            );
            if (widget.value !== normalizedWidgetValue) {
                widget.value = normalizedWidgetValue;
            }

            if (nextValue === prevValue) {
                node.properties[name] = prevValue;
                node.setDirtyCanvas?.(true, true);
                return;
            }

            widget.value = nextValue;
            node.properties[name] = nextValue;

            const isStrength = isStrengthValueName(name);
            const strengthSyncEnabled = node.properties.strength_sync ?? getWidget(node, "strength_sync")?.value ?? true;
            if (!isStrength || strengthSyncEnabled) {
                syncSequencerState(node, name, nextValue);
            }
            node.setDirtyCanvas?.(true, true);
        };

        const immediateValue = value;
        const prevValue = normalizeSequencerValue(name, node.properties[name] ?? fallbackValue);
        const normalizedImmediate = normalizeSequencerValue(name, immediateValue);
        if (
            immediateValue !== undefined &&
            normalizedImmediate !== undefined &&
            !Number.isNaN(normalizedImmediate) &&
            normalizedImmediate !== prevValue
        ) {
            applyValue(immediateValue);
        }
        deferSequencerWidgetUpdate(() => applyValue(widget.value));
        requestAnimationFrame(() => applyValue(widget.value));
        setTimeout(() => applyValue(widget.value), 16);
    };
    widget.__denoSequencerWrapped = true;
}

function reconcileSequencerInputSlots(node) {
    if (!Array.isArray(node?.inputs)) {
        return false;
    }
    catalogSequencerDynamicSurfaces(node);
    const count = Number(node.properties?.num_images ?? getWidget(node, "num_images")?.value ?? 0);
    const mode = node.properties?.insert_mode ?? getWidget(node, "insert_mode")?.value ?? "frames";
    const staticInputs = getSequencerStaticInputs(node);
    const nextInputs = [...staticInputs];
    const activeNames = new Set();
    let changed = false;

    for (const name of getSequencerDynamicInputNames()) {
        const widget = getSequencerDynamicWidget(node, name);
        const pinReasons = getSequencerInputPinReasons(node, name);
        const shouldBeActive =
            Boolean(widget) &&
            pinReasons.size > 0;
        const input = shouldBeActive ? ensureSequencerInputSlot(node, name) : getSequencerInputByName(node, name);
        if (!input) {
            continue;
        }

        if (shouldBeActive) {
            toggleWidgetVisibility(widget, true);
            bindSequencerInputWidget(input, widget, { runtime: false });
            bindSequencerInputRuntimeWidget(input, widget);
            nextInputs.push(input);
            activeNames.add(name);
            continue;
        }

        clearSequencerInactiveInput(node, input);
    }

    for (const [name, input] of node.__denoSequencerInputByName || []) {
        if (!activeNames.has(name)) {
            clearSequencerInactiveInput(node, input);
        }
    }

    const currentNames = (node.inputs || []).map((input) => input?.name || "");
    const nextNames = nextInputs.map((input) => input?.name || "");
    if (
        currentNames.length !== nextNames.length ||
        currentNames.some((name, index) => name !== nextNames[index])
    ) {
        node.inputs = nextInputs;
        changed = true;
    }
    if (reconcileSequencerLinkTargetSlots(node)) {
        changed = true;
    }
    if (changed) {
        markSequencerGeometryDirty(node);
        node.setDirtyCanvas?.(true, true);
    }
    return changed;
}

function getInputLinkIds(inputSlot) {
    if (!inputSlot) {
        return [];
    }

    const ids = [];
    if (inputSlot.link !== undefined && inputSlot.link !== null && inputSlot.link !== -1) {
        ids.push(inputSlot.link);
    }
    if (Array.isArray(inputSlot.links)) {
        for (const linkId of inputSlot.links) {
            if (linkId !== undefined && linkId !== null && linkId !== -1) {
                ids.push(linkId);
            }
        }
    }
    return [...new Set(ids)];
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

function readUpstreamImageCount(node) {
    const input = node.inputs?.find((slot) => slot.name === "multi_input");
    const startLinks = getInputLinkIds(input);
    const graph = node.graph || app.graph;
    if (!startLinks.length || !graph) {
        return null;
    }

    function isLoaderNode(targetNode) {
        if (!targetNode) {
            return false;
        }
        const clsRaw = targetNode.comfyClass || targetNode.type || "";
        const cls = String(clsRaw).toLowerCase().replace(/\s+/g, "");
        return (
            cls === String(LOADER_NODE).toLowerCase() ||
            cls === "multiimageloader" ||
            cls.endsWith("multiimageloader") ||
            typeof targetNode._denoImageCount === "number" ||
            typeof targetNode._imageCount === "number" ||
            !!getWidget(targetNode, "image_paths")
        );
    }

    function getCountFromLoaderNode(loaderNode) {
        if (!isLoaderNode(loaderNode)) {
            return null;
        }
        const enabledCount = countEnabledLoaderPaths(loaderNode);
        if (typeof enabledCount === "number") {
            return enabledCount;
        }
        if (typeof loaderNode._denoImageCount === "number") {
            return loaderNode._denoImageCount;
        }
        if (typeof loaderNode._imageCount === "number") {
            return loaderNode._imageCount;
        }
        const imagePathsWidget = getWidget(loaderNode, "image_paths");
        const rawPaths = imagePathsWidget?.value ?? loaderNode.properties?.image_paths;
        if (typeof rawPaths === "string") {
            return rawPaths.split(/\n|,/).map((entry) => entry.trim()).filter(Boolean).length;
        }
        if (Array.isArray(rawPaths)) {
            return rawPaths.map((entry) => String(entry || "").trim()).filter(Boolean).length;
        }
        return null;
    }

    function scoreInputSlot(slot) {
        const name = String(slot?.name || "").toLowerCase();
        if (name.includes("multi") || name.includes("image")) {
            return 0;
        }
        return 1;
    }

    function enqueueNodeInputs(targetNode, queue) {
        if (!targetNode || targetNode.graph !== graph) {
            return;
        }
        const linkedInputs = (targetNode.inputs || [])
            .map((slot) => ({ slot, linkIds: getInputLinkIds(slot) }))
            .filter((entry) => entry.linkIds.length > 0)
            .sort((a, b) => scoreInputSlot(a.slot) - scoreInputSlot(b.slot));
        for (const entry of linkedInputs) {
            for (const nestedLink of entry.linkIds) {
                queue.push(nestedLink);
            }
        }
    }

    const visitedLinks = new Set();
    const visitedNodeIds = new Set();
    const pendingLinks = [...startLinks];

    while (pendingLinks.length) {
        const linkId = pendingLinks.shift();
        const linkKey = String(linkId);
        if (!linkKey || visitedLinks.has(linkKey)) {
            continue;
        }
        visitedLinks.add(linkKey);

        const upstreamLink = getGraphLink(graph, linkId);
        if (!upstreamLink) {
            continue;
        }
        const originNodeId = upstreamLink.origin_id ?? upstreamLink.originId ?? upstreamLink.origin;
        if (originNodeId === undefined || originNodeId === null) {
            continue;
        }

        const upstreamNode = graph.getNodeById?.(originNodeId);
        if (!upstreamNode) {
            continue;
        }
        const nodeKey = String(upstreamNode.id ?? originNodeId);
        if (visitedNodeIds.has(nodeKey)) {
            continue;
        }
        visitedNodeIds.add(nodeKey);

        const directCount = getCountFromLoaderNode(upstreamNode);
        if (typeof directCount === "number") {
            return directCount;
        }

        // Support virtual Get/Set style nodes (e.g. easy getNode / KJ GetNode):
        // resolve the source link from its paired Set node and continue tracing.
        const originSlot = upstreamLink.origin_slot ?? upstreamLink.originSlot ?? 0;
        if (typeof upstreamNode.getInputLink === "function") {
            try {
                const virtualLink = upstreamNode.getInputLink(originSlot);
                const virtualOriginId = virtualLink?.origin_id ?? virtualLink?.originId;
                if (virtualOriginId !== undefined && virtualOriginId !== null) {
                    const virtualOriginNode = (upstreamNode.graph || graph).getNodeById?.(virtualOriginId);
                    if (virtualOriginNode) {
                        const virtualCount = getCountFromLoaderNode(virtualOriginNode);
                        if (typeof virtualCount === "number") {
                            return virtualCount;
                        }
                        enqueueNodeInputs(virtualOriginNode, pendingLinks);
                    }
                }
            } catch (_err) {}
        }
        if (typeof upstreamNode.resolveVirtualOutput === "function") {
            try {
                const resolved = upstreamNode.resolveVirtualOutput(originSlot);
                const virtualOriginNode = resolved?.node;
                if (virtualOriginNode) {
                    const virtualCount = getCountFromLoaderNode(virtualOriginNode);
                    if (typeof virtualCount === "number") {
                        return virtualCount;
                    }
                    enqueueNodeInputs(virtualOriginNode, pendingLinks);
                }
            } catch (_err) {}
        }

        // Reroute/pass-through nodes
        if (upstreamNode.type === "Reroute" || upstreamNode.comfyClass === "Reroute") {
            const rerouteLinks = getInputLinkIds(upstreamNode.inputs?.[0]);
            for (const nestedLink of rerouteLinks) {
                pendingLinks.unshift(nestedLink);
            }
            continue;
        }

        // Group/subgraph nodes that can expose inner node for connected output slot
        if (typeof upstreamNode.getInnerNode === "function") {
            try {
                const originSlot = upstreamLink.origin_slot ?? upstreamLink.originSlot ?? 0;
                const innerNode = upstreamNode.getInnerNode(originSlot);
                const innerCount = getCountFromLoaderNode(innerNode);
                if (typeof innerCount === "number") {
                    return innerCount;
                }
            } catch (_err) {}
        }

        // Generic pass-through tracing:
        // follow all linked inputs (prioritize image-like names) to find the true upstream loader.
        enqueueNodeInputs(upstreamNode, pendingLinks);
    }

    // Conservative fallback: only when a single known loader exists in the graph.
    const allNodes = graph?._nodes || [];
    const loaderCandidates = allNodes.filter((candidate) => isLoaderNode(candidate));
    if (loaderCandidates.length === 1) {
        return getCountFromLoaderNode(loaderCandidates[0]);
    }

    return null;
}

function splitLoaderPathList(value) {
    if (Array.isArray(value)) {
        return value.map((entry) => String(entry || "").trim()).filter(Boolean);
    }
    if (typeof value === "string") {
        return value.split("\n").map((entry) => entry.trim()).filter(Boolean);
    }
    return null;
}

function countEnabledLoaderPaths(loaderNode) {
    const paths = splitLoaderPathList(getWidget(loaderNode, "image_paths")?.value);
    if (!paths) {
        return null;
    }
    const disabled = new Set(splitLoaderPathList(getWidget(loaderNode, "disabled_image_paths")?.value) || []);
    return paths.filter((path) => !disabled.has(path)).length;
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

function getWidget(node, name) {
    return (node.widgets || []).find((widget) => widget.name === name);
}
