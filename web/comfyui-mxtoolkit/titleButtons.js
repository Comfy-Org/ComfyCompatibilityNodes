import { app } from '../../../scripts/app.js';
import { api } from '../../../scripts/api.js';
import { scopedExtension } from '../compatExtension.js';

const MAX_SEED = 4294967296;

function chainTitleButtonClick(node, name, onClick) {
    const previous = node.onTitleButtonClick;
    node.onTitleButtonClick = function (button) {
        previous?.apply(this, arguments);
        if (button.name === name) onClick.call(this);
    };
}

const nodesPastSavedSeed = new WeakSet();

function nextSeed(node, current) {
    const { seed: saved, min = 0, max = MAX_SEED } = node.properties;
    const replaySaved = saved !== undefined && !nodesPastSavedSeed.has(node);
    nodesPastSavedSeed.add(node);
    if (replaySaved) return saved;
    let value;
    do value = Math.round(Math.random() * (max - min) + min);
    while (value === current && max > min);
    return value;
}

function rollSeed() {
    const { autorunQueue = true, interruptQueue = true } = this.properties;
    const seed = this.widgets.find((widget) => widget.name === 'X');
    const value = nextSeed(this, seed.value);
    seed.value = value;
    this.properties.seed = value;
    if (interruptQueue) api.interrupt();
    if (autorunQueue) app.queuePrompt(0);
}

const TITLE_BUTTONS = {
    'mxSeed (Compat)': { name: 'mxSeed', text: '▶', label: 'New seed', iconClass: 'icon-[lucide--shuffle]', onClick: rollSeed },
    'mxStop (Compat)': { name: 'mxStop', text: '▶', label: 'Queue prompt', iconClass: 'icon-[lucide--play]', onClick: () => app.queuePrompt(0) },
};

app.registerExtension(
    scopedExtension({
        pack: 'comfyui-mxtoolkit',
        name: 'titleButtons',
        types: Object.keys(TITLE_BUTTONS),
        nodeCreated(node) {
            const { onClick, ...button } = TITLE_BUTTONS[node.comfyClass];
            node.addTitleButton(button);
            chainTitleButtonClick(node, button.name, onClick);
        },
    })
);
