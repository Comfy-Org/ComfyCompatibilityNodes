/* Comfy Compatibility helper for the deno loader stand-ins: image paste into a loader node. GNU General Public License v3.0 (see LICENSE). The pack's loader listened for paste on the document from the moment the node was created and took an image paste whenever the node was one of the selected nodes. Here the listener exists only while the node is in a graph, and it takes a paste only when the node is the only selected node and the clipboard holds an image; any other paste is left alone, so a node paste on the canvas still works. */

export function imagePasteFiles(event) {
    return Array.from(event?.clipboardData?.items || [])
        .filter((item) => item.kind === "file" && String(item.type || "").startsWith("image/"))
        .map((item) => item.getAsFile())
        .filter(Boolean);
}

export function isOnlySelectedNode(selectedNodes, node) {
    if (!selectedNodes || node?.id == null) {
        return false;
    }
    const ids = Object.keys(selectedNodes);
    return ids.length === 1 && selectedNodes[node.id] === node;
}

export function installNodeImagePaste(node, { target, selectedNodes, onImages }) {
    const handler = (event) => {
        if (!isOnlySelectedNode(selectedNodes(), node)) {
            return;
        }
        const files = imagePasteFiles(event);
        if (!files.length) {
            return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
        onImages(files);
    };
    let listening = false;
    const listen = (on) => {
        if (on === listening) {
            return;
        }
        listening = on;
        if (on) {
            target.addEventListener("paste", handler, { capture: true });
        } else {
            target.removeEventListener("paste", handler, { capture: true });
        }
    };
    const onAdded = node.onAdded;
    node.onAdded = function () {
        listen(true);
        return onAdded?.apply(this, arguments);
    };
    const onRemoved = node.onRemoved;
    node.onRemoved = function () {
        listen(false);
        return onRemoved?.apply(this, arguments);
    };
    if (node.graph) {
        listen(true);
    }
}
