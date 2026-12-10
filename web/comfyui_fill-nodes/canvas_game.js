const STEPS_PER_MS = 60 / 1000;
const MAX_LAG_STEPS = 4;
const EDITABLE = "input, textarea, select";
const ACTIVATE = "fill-nodes-canvas-game-activate";

function isTypedIntoEditable(event) {
    const target = event.target;
    return Boolean(target?.isContentEditable || target?.closest?.(EDITABLE));
}

function isOnCanvas(node) {
    return Boolean(node.graph.list_of_graphcanvas?.length);
}

function runWhileInGraph(node, game, state) {
    let frame;
    let lastTime;
    let lag;

    function tick(time) {
        frame = requestAnimationFrame(tick);
        lag = Math.min(lag + (time - (lastTime ?? time)) * STEPS_PER_MS, MAX_LAG_STEPS);
        lastTime = time;
        for (; state.field && lag >= 1; lag -= 1) game.step();
        if (state.drawn) node.setDirtyCanvas(true, false);
        state.drawn = false;
    }

    function onKeyDown(event) {
        if (event.defaultPrevented || !state.active || !isOnCanvas(node) || isTypedIntoEditable(event)) return;
        if (game.keydown(event)) event.preventDefault();
    }

    function deactivate() {
        state.active = false;
    }

    const { onAdded, onRemoved } = node;
    node.onAdded = function (...args) {
        lastTime = null;
        lag = 0;
        frame = requestAnimationFrame(tick);
        document.addEventListener(ACTIVATE, deactivate);
        if (game.keydown) document.addEventListener("keydown", onKeyDown);
        return onAdded?.apply(this, args);
    };
    node.onRemoved = function (...args) {
        cancelAnimationFrame(frame);
        document.removeEventListener(ACTIVATE, deactivate);
        document.removeEventListener("keydown", onKeyDown);
        state.active = false;
        state.holding = false;
        return onRemoved?.apply(this, args);
    };
}

function press(game, state, event, x, y) {
    state.holding = false;
    if (event.button !== 0) return false;
    document.dispatchEvent(new Event(ACTIVATE));
    state.active = true;
    const { width, height } = state.field;
    if (!game.press || x < 0 || x > width || y < 0 || y > height) return false;
    state.holding = true;
    game.press(x, y);
    return true;
}

function gameWidget(game, state) {
    const [minWidth, minHeight] = game.minSize.map(size => size + game.padding * 2);
    return {
        name: game.name,
        type: game.type,
        serialize: false,
        computeLayoutSize() {
            return { minWidth, minHeight };
        },
        draw(ctx, _node, width, y) {
            const { field } = state;
            const fieldWidth = width - game.padding * 2;
            const fieldHeight = Math.max(this.computedHeight ?? 0, minHeight) - game.padding * 2;
            if (fieldWidth !== field?.width || fieldHeight !== field?.height) game.resize(fieldWidth, fieldHeight);
            state.field = { x: game.padding, y: y + game.padding, width: fieldWidth, height: fieldHeight };
            state.drawn = true;
            ctx.save();
            ctx.translate(state.field.x, state.field.y);
            game.draw(ctx);
            ctx.restore();
        },
        mouse(event, pos) {
            if (!state.field) return false;
            const x = pos[0] - state.field.x;
            const y = pos[1] - state.field.y;
            if (event.type === "pointerdown") return press(game, state, event, x, y);
            if (!state.holding) return false;
            if (event.type === "pointermove" && event.buttons !== 0) game.drag(x, y);
            else state.holding = false;
            return true;
        }
    };
}

/** Adds `game` to `node` as one canvas widget that steps while the node is in a graph.
 * Keys go only to the game pressed last, while its graph is on the canvas. */
export function addCanvasGame(node, game) {
    const state = { field: null, drawn: false, holding: false, active: false };
    runWhileInGraph(node, game, state);
    node.addCustomWidget(gameWidget(game, state));
}
