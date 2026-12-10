/* Derived from 1038lab/ComfyUI-RMBG web/js/Canvas.js at 4d738d23, GNU General Public License v3.0 (see LICENSE).
 * Modified by Comfy Compatibility: the pack's module-level "executed" listener, made per node. Each Canvas listens
 * from onAdded to onRemoved and acts only on the nodes linked to its own inputs. */

const listeners = new WeakMap();

function linkOf(graph, linkId) {
    return graph?.getLink?.(linkId) ?? graph?.links?.[linkId];
}

/** Names of the node's linked inputs whose link starts at the node `executedId`. */
export function inputsFedBy(node, executedId) {
    if (executedId == null || !node.inputs) return [];
    return node.inputs
        .filter((input) => {
            if (input.link == null) return false;
            const link = linkOf(node.graph, input.link);
            return link != null && String(link.origin_id) === String(executedId);
        })
        .map((input) => input.name);
}

/** Calls onInputFedBy(inputName) for each of the node's inputs fed by a node that executes. Adding twice is a no-op. */
export function listenForUpstreamExecution(node, api, onInputFedBy) {
    if (listeners.has(node)) return;
    const listener = (event) => {
        for (const name of inputsFedBy(node, event?.detail?.node)) onInputFedBy(name);
    };
    listeners.set(node, listener);
    api.addEventListener("executed", listener);
}

/** Removes the node's listener, if it has one. Removing twice is a no-op. */
export function stopListeningForUpstreamExecution(node, api) {
    const listener = listeners.get(node);
    if (!listener) return;
    api.removeEventListener("executed", listener);
    listeners.delete(node);
}
