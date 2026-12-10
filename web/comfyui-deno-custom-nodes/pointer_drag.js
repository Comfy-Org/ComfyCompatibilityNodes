/* Comfy Compatibility helper for the deno stand-ins, GNU General Public License v3.0 (see LICENSE): a drag that holds pointer capture on the node's own element instead of listening on window. It ends on pointerup, pointercancel or lostpointercapture, which also fires on blur and when the app takes the pointer back; done runs once when it ends. Returns the cleanup, which is safe to call more than once. */

export function capturePointerDrag(element, event, { move, end, done }) {
    const { pointerId } = event;
    let active = true;
    const onMove = (ev) => {
        if (ev.pointerId === pointerId) move(ev);
    };
    const onEnd = (ev) => {
        if (ev.pointerId !== pointerId) return;
        end?.(ev);
        cleanup();
    };
    const onLost = (ev) => {
        if (ev.pointerId === pointerId) cleanup();
    };
    const cleanup = () => {
        if (!active) return;
        active = false;
        element.removeEventListener("pointermove", onMove, { capture: true });
        element.removeEventListener("pointerup", onEnd, { capture: true });
        element.removeEventListener("pointercancel", onEnd, { capture: true });
        element.removeEventListener("lostpointercapture", onLost);
        if (element.hasPointerCapture?.(pointerId)) element.releasePointerCapture(pointerId);
        done?.();
    };
    element.addEventListener("pointermove", onMove, { capture: true });
    element.addEventListener("pointerup", onEnd, { capture: true });
    element.addEventListener("pointercancel", onEnd, { capture: true });
    element.addEventListener("lostpointercapture", onLost);
    try {
        element.setPointerCapture(pointerId);
    } catch {
        cleanup();
    }
    return cleanup;
}
