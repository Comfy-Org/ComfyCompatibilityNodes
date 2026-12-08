// Nodes 2.0-safe frontend for FL_SaveImages (Compat). Same code as upstream.patch, keyed on the compatibility type.
import { app } from "../../../../scripts/app.js";

app.registerExtension({
    name: "ComfyCompatibilityNodes.comfyui_fill-nodes.FL_SaveImages",
    async nodeCreated(node) {
        if (node.comfyClass === "FL_SaveImages (Compat)") {
            addFolderStructureUI(node);
        }
    }
});

function addFolderStructureUI(node) {
    const folderStructureWidget = node.widgets.find(w => w.name === "folder_structure");
    const baseDirectoryWidget = node.widgets.find(w => w.name === "base_directory");
    if (folderStructureWidget) {
        folderStructureWidget.hidden = true;
    }

    const MIN_WIDTH = 350;
    const FOLDER_HEIGHT = 20;
    const INDENT_WIDTH = 20;

    let folderStructure = { name: "root", children: [] };
    let selectedFolder = folderStructure;

    function refreshFolderStructure() {
        try {
            const savedStructure = JSON.parse(folderStructureWidget.value);
            folderStructure = { name: "root", children: savedStructure };
            selectedFolder = folderStructure;
        } catch (e) {
            console.error("Error parsing saved folder structure:", e);
            folderStructure = { name: "root", children: [] };
            selectedFolder = folderStructure;
        }
        renderFolderTree();
    }

    function updateFolderStructure() {
        folderStructureWidget.value = JSON.stringify(folderStructure.children);
        renderFolderTree();
    }

    function updateNodeSize() {
        const maxDepth = getMaxDepth(folderStructure);
        const width = Math.max(MIN_WIDTH, 200 + (maxDepth * INDENT_WIDTH));
        const minSize = node.computeSize();
        node.setSize([Math.max(node.size[0], width), Math.max(node.size[1], minSize[1])]);
        node.setDirtyCanvas(true, true);
    }

    function countTotalFolders(folder) {
        return 1 + folder.children.reduce((sum, child) => sum + countTotalFolders(child), 0);
    }

    function getMaxDepth(folder, depth = 0) {
        if (folder.children.length === 0) return depth;
        return Math.max(...folder.children.map(child => getMaxDepth(child, depth + 1)));
    }

    // Add folder input for subfolder
    const folderInput = node.addWidget("text", "New Subfolder", "", (v) => {});

    // Add folder button
    const addFolderButton = node.addWidget("button", "Add Subfolder", null, () => {
        if (folderInput.value) {
            const newFolder = { name: folderInput.value, children: [] };
            selectedFolder.children.push(newFolder);
            folderInput.value = "";
            updateFolderStructure();
        }
    });

    // Add remove selected folder button
    const removeFolderButton = node.addWidget("button", "Remove Selected Folder", null, () => {
        if (selectedFolder !== folderStructure) {
            removeFolder(folderStructure, selectedFolder);
            selectedFolder = folderStructure;
            updateFolderStructure();
        }
    });

    // Add refresh button
    const refreshButton = node.addWidget("button", "Refresh Folder Structure", null, () => {
        refreshFolderStructure();
    });

    function removeFolder(parent, folderToRemove) {
        const index = parent.children.findIndex(child => child === folderToRemove);
        if (index !== -1) {
            parent.children.splice(index, 1);
        } else {
            parent.children.forEach(child => removeFolder(child, folderToRemove));
        }
    }

    // Override the default behavior of the buttons
    addFolderButton.callback = () => {
        if (folderInput.value) {
            const newFolder = { name: folderInput.value, children: [] };
            selectedFolder.children.push(newFolder);
            folderInput.value = "";
            updateFolderStructure();
        }
    };

    removeFolderButton.callback = () => {
        if (selectedFolder !== folderStructure) {
            removeFolder(folderStructure, selectedFolder);
            selectedFolder = folderStructure;
            updateFolderStructure();
        }
    };

    refreshButton.callback = refreshFolderStructure;

    // The folder tree is a DOM widget so it is placed below the buttons and
    // receives its own clicks on the classic canvas and on Nodes 2.0.
    const treeElement = document.createElement("div");
    treeElement.className = "fl-save-images-folder-tree";
    treeElement.style.cssText = "background:#2A2A2A;color:#ffffff;font:14px Arial;padding:6px 10px;box-sizing:border-box;width:100%;height:100%;overflow:auto;user-select:none;";
    const treeWidget = node.addDOMWidget("folder_tree", "div", treeElement, {
        serialize: false,
        hideOnZoom: false,
        getMinHeight: () => countTotalFolders(folderStructure) * FOLDER_HEIGHT + 12
    });
    treeWidget.serialize = false;

    function folderRow(folder, label, level) {
        const row = document.createElement("div");
        row.style.cssText = `height:${FOLDER_HEIGHT}px;line-height:${FOLDER_HEIGHT}px;padding-left:${INDENT_WIDTH * level}px;white-space:nowrap;cursor:pointer;`;
        const text = document.createElement("span");
        text.textContent = `📁 ${label}`;
        text.style.cssText = "padding:0 4px;border-radius:2px;";
        if (folder === selectedFolder) {
            text.style.background = "#4a90e2";
        }
        row.append(text);
        row.addEventListener("pointerdown", (event) => {
            event.stopPropagation();
            selectedFolder = folder;
            renderFolderTree();
        });
        return row;
    }

    function appendFolderRows(folder, level) {
        for (const child of folder.children) {
            treeElement.append(folderRow(child, child.name, level + 1));
            appendFolderRows(child, level + 1);
        }
    }

    function renderFolderTree() {
        treeElement.replaceChildren(
            folderRow(folderStructure, baseDirectoryWidget?.value || "(default)", 0)
        );
        appendFolderRows(folderStructure, 0);
        updateNodeSize();
    }

    if (baseDirectoryWidget) {
        const callback = baseDirectoryWidget.callback;
        baseDirectoryWidget.callback = function () {
            const result = callback?.apply(this, arguments);
            renderFolderTree();
            return result;
        };
    }

    const onConfigure = node.onConfigure;
    node.onConfigure = function () {
        const result = onConfigure?.apply(this, arguments);
        refreshFolderStructure();
        return result;
    };

    // Initial refresh
    refreshFolderStructure();
}