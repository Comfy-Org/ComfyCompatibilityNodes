/* Derived from filliptm/ComfyUI_Fill-Nodes, Apache License 2.0 (see LICENSE). Modified by Comfy Compatibility to use canvas widgets. */
import { app } from "../../../scripts/app.js";
import { scopedExtension } from "../compatExtension.js";
import { chain } from "./chain.js";

app.registerExtension(scopedExtension({ pack: 'comfyui_fill-nodes',
    name: "FL_SaveImages",
    types: ["FL_SaveImages (Compat)"],
    nodeCreated(node) {
        addFolderStructureUI(node);
    }
}));

const MIN_WIDTH = 350;
const FOLDER_HEIGHT = 20;
const BOTTOM_PADDING = 20;
const INDENT_WIDTH = 20;
const FIRST_ROW_BASELINE = 20;
const ROW_ASCENT = 14;

function addFolderStructureUI(node) {
    const folderStructureWidget = node.widgets.find(w => w.name === "folder_structure");
    if (!folderStructureWidget) return;
    folderStructureWidget.hidden = true;
    const baseDirectoryWidget = node.widgets.find(w => w.name === "base_directory");

    let folderStructure = { name: "root", children: [] };
    let selectedFolder = folderStructure;
    let treeY = null;
    let treeHeight = FOLDER_HEIGHT + BOTTOM_PADDING;
    let fittedHeight = null;

    function repairFolderList(value) {
        if (!Array.isArray(value)) return [];
        return value.filter(folder => typeof folder?.name === "string")
            .map(folder => ({ name: folder.name, children: repairFolderList(folder.children) }));
    }

    function parseFolderList(value) {
        try {
            return repairFolderList(JSON.parse(value));
        } catch {
            return [];
        }
    }

    function refreshFolderStructure() {
        folderStructure = { name: "root", children: parseFolderList(folderStructureWidget.value) };
        selectedFolder = folderStructure;
        updateFolderStructure();
    }

    function updateFolderStructure() {
        folderStructureWidget.value = JSON.stringify(folderStructure.children);
        updateNodeSize();
        node.setDirtyCanvas(true);
    }

    function updateNodeSize() {
        treeHeight = countTotalFolders(folderStructure) * FOLDER_HEIGHT + BOTTOM_PADDING;
        const maxDepth = getMaxDepth(folderStructure);
        const width = Math.max(MIN_WIDTH, 200 + (maxDepth * INDENT_WIDTH));
        const height = node.size[1] === fittedHeight ? node.computeSize()[1] : Math.max(node.size[1], node.computeSize()[1]);
        node.setSize([Math.max(node.size[0], width), height]);
        fittedHeight = node.size[1];
    }

    function countTotalFolders(folder) {
        return 1 + folder.children.reduce((sum, child) => sum + countTotalFolders(child), 0);
    }

    function getMaxDepth(folder, depth = 0) {
        if (folder.children.length === 0) return depth;
        return Math.max(...folder.children.map(child => getMaxDepth(child, depth + 1)));
    }

    const folderInput = node.addWidget("text", "New Subfolder", "");

    node.addWidget("button", "Add Subfolder", null, () => {
        if (folderInput.value) {
            const newFolder = { name: folderInput.value, children: [] };
            selectedFolder.children.push(newFolder);
            folderInput.value = "";
            updateFolderStructure();
        }
    });

    node.addWidget("button", "Remove Selected Folder", null, () => {
        if (selectedFolder !== folderStructure) {
            removeFolder(folderStructure, selectedFolder);
            selectedFolder = folderStructure;
            updateFolderStructure();
        }
    });

    node.addWidget("button", "Refresh Folder Structure", null, refreshFolderStructure);

    function removeFolder(parent, folderToRemove) {
        const index = parent.children.indexOf(folderToRemove);
        if (index !== -1) {
            parent.children.splice(index, 1);
        } else {
            parent.children.forEach(child => removeFolder(child, folderToRemove));
        }
    }

    function drawFolderStructure(ctx, x, y, structure, level = 0) {
        const folderIcon = "📁";

        ctx.font = "14px Arial";
        ctx.fillStyle = "#ffffff";

        if (level === 0) {
            ctx.fillText(`${folderIcon} ${baseDirectoryWidget?.value || "(default)"}`, x, y);
            y += FOLDER_HEIGHT;
        }

        for (const folder of structure.children) {
            const xPos = x + INDENT_WIDTH * (level + 1);

            ctx.strokeStyle = "#ffffff";
            ctx.beginPath();
            ctx.moveTo(xPos - INDENT_WIDTH + 5, y - FOLDER_HEIGHT / 2);
            ctx.lineTo(xPos - 5, y - FOLDER_HEIGHT / 2);
            ctx.lineTo(xPos - 5, y + 2);
            ctx.stroke();

            if (folder === selectedFolder) {
                ctx.fillStyle = "#4a90e2";
                ctx.fillRect(xPos - 2, y - ROW_ASCENT, ctx.measureText(folder.name).width + 24, 18);
                ctx.fillStyle = "#ffffff";
            }

            ctx.fillText(`${folderIcon} ${folder.name}`, xPos, y);

            y += FOLDER_HEIGHT;
            y = drawFolderStructure(ctx, x, y, folder, level + 1);
        }

        return y;
    }

    node.addCustomWidget({
        name: "folder_tree",
        type: "fl_folder_tree",
        serialize: false,
        computeSize(width) {
            return [width, treeHeight];
        },
        draw(ctx, _node, width, y) {
            treeY = y;
            ctx.fillStyle = "#2A2A2A";
            ctx.fillRect(0, y, width, treeHeight);

            drawFolderStructure(ctx, 10, y + FIRST_ROW_BASELINE, folderStructure);
        },
        mouse(event, pos) {
            if (event.type !== "pointerdown" || event.button !== 0 || treeY === null) return false;
            const localY = pos[1] - treeY - (FIRST_ROW_BASELINE - ROW_ASCENT);
            const clickedFolder = findClickedFolder(folderStructure, localY, 0);
            if (clickedFolder) {
                selectedFolder = clickedFolder;
                node.setDirtyCanvas(true);
            }
            return true;
        }
    });

    function findClickedFolder(folder, y, currentY) {
        if (y >= currentY && y < currentY + FOLDER_HEIGHT) {
            return folder;
        }
        currentY += FOLDER_HEIGHT;
        for (const child of folder.children) {
            const result = findClickedFolder(child, y, currentY);
            if (result) return result;
            currentY += FOLDER_HEIGHT * countTotalFolders(child);
        }
        return null;
    }

    node.onConfigure = chain(node.onConfigure, refreshFolderStructure);

    refreshFolderStructure();
}
