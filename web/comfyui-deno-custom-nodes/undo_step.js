/* Comfy Compatibility helper for the deno stand-ins, GNU General Public License v3.0 (see LICENSE): wraps a user edit in the canvas change events that ComfyUI's change tracker counts, so it records the edit as one undo step. The pack's loaders write their serialised widgets straight from DOM handlers and never tell the change tracker, so a card toggle, reorder, remove or added image made no undo step. Load, configure and programmatic writes don't go through this, so they record nothing. */

export function asUndoStep(getCanvas, change) {
    return function (...args) {
        const canvas = getCanvas();
        canvas?.emitBeforeChange();
        try {
            return change.apply(this, args);
        } finally {
            canvas?.emitAfterChange();
        }
    };
}
