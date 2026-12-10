/* Derived from 1038lab/ComfyUI-RMBG web/js/Canvas.js at 4d738d23, GNU General Public License v3.0 (see LICENSE).
 * Modified by Comfy Compatibility: the pack's module-level "executed" listener, made per node. Each Canvas listens
 * from onAdded to onRemoved and acts only on the nodes linked to its own inputs, resolving the event's execution id
 * ("12:5" inside a subgraph) through the graph's own resolveSubgraphIdPath. */

const listeners = new WeakMap();

function linkOf(graph, linkId) {
    return graph?.getLink?.(linkId) ?? graph?.links?.[linkId];
}

/** The node an execution id names: the subgraph instances on its path come from the root graph's resolveSubgraphIdPath. */
export function nodeForExecutionId(graph, executionId) {
    if (executionId == null || executionId === "" || !graph) return null;
    const rootGraph = graph.rootGraph ?? graph;
    const path = String(executionId).split(":");
    const localId = path.pop();
    let owner = rootGraph;
    if (path.length) {
        if (typeof rootGraph.resolveSubgraphIdPath !== "function") return null;
        try {
            owner = rootGraph.resolveSubgraphIdPath(path).at(-1)?.subgraph;
        } catch {
            return null;
        }
    }
    return owner?.getNodeById?.(localId) ?? null;
}

/** Names of the node's linked inputs fed by `executedNode`. */
export function inputsFedBy(node, executedNode) {
    if (!executedNode || !node.inputs || !node.graph) return [];
    return node.inputs
        .filter((input) => {
            if (input.link == null) return false;
            const link = linkOf(node.graph, input.link);
            return link != null && node.graph.getNodeById(link.origin_id) === executedNode;
        })
        .map((input) => input.name);
}

/** Calls onInputFedBy(inputName) for each of the node's inputs fed by a node that executes. Adding twice is a no-op. */
export function listenForUpstreamExecution(node, api, onInputFedBy) {
    if (listeners.has(node)) return;
    const listener = (event) => {
        const detail = event?.detail;
        const executedNode = nodeForExecutionId(node.graph, detail?.display_node || detail?.node);
        for (const name of inputsFedBy(node, executedNode)) onInputFedBy(name);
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
