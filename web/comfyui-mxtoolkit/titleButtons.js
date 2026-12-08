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

function rollSeed() {
    const { min = 0, max = MAX_SEED, autorunQueue = true, interruptQueue = true } = this.properties;
    const seed = this.widgets.find((widget) => widget.name === 'X');
    let value;
    do value = Math.round(Math.random() * (max - min) + min);
    while (value === seed.value && max > min);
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
