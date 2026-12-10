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

/** Adds `game` to `node` as one canvas widget that steps while the node is in a graph.
 * Keys go only to the game pressed last, while its graph is on the canvas. */
export function addCanvasGame(node, game) {
    let field = null;
    let drawn = false;
    let holding = false;
    let active = false;
    let frame;
    let lastTime;
    let lag;

    function tick(time) {
        frame = requestAnimationFrame(tick);
        lag = Math.min(lag + (time - (lastTime ?? time)) * STEPS_PER_MS, MAX_LAG_STEPS);
        lastTime = time;
        for (; field && lag >= 1; lag -= 1) game.step();
        if (drawn) node.setDirtyCanvas(true, false);
        drawn = false;
    }

    function onKeyDown(event) {
        if (event.defaultPrevented || !active || !isOnCanvas(node) || isTypedIntoEditable(event)) return;
        if (game.keydown(event)) event.preventDefault();
    }

    function deactivate() {
        active = false;
    }

    function start() {
        lastTime = null;
        lag = 0;
        frame = requestAnimationFrame(tick);
        document.addEventListener(ACTIVATE, deactivate);
        if (game.keydown) document.addEventListener("keydown", onKeyDown);
    }

    function stop() {
        cancelAnimationFrame(frame);
        document.removeEventListener(ACTIVATE, deactivate);
        document.removeEventListener("keydown", onKeyDown);
        active = false;
        holding = false;
    }

    const { onAdded, onRemoved } = node;
    node.onAdded = function (...args) {
        start();
        return onAdded?.apply(this, args);
    };
    node.onRemoved = function (...args) {
        stop();
        return onRemoved?.apply(this, args);
    };

    const [minWidth, minHeight] = game.minSize.map(size => size + game.padding * 2);
    node.addCustomWidget({
        name: game.name,
        type: game.type,
        serialize: false,
        computeLayoutSize() {
            return { minWidth, minHeight };
        },
        draw(ctx, _node, width, y) {
            const fieldWidth = width - game.padding * 2;
            const fieldHeight = Math.max(this.computedHeight ?? 0, minHeight) - game.padding * 2;
            if (fieldWidth !== field?.width || fieldHeight !== field?.height) game.resize(fieldWidth, fieldHeight);
            field = { x: game.padding, y: y + game.padding, width: fieldWidth, height: fieldHeight };
            drawn = true;

            ctx.save();
            ctx.translate(field.x, field.y);
            game.draw(ctx);
            ctx.restore();
        },
        mouse(event, pos) {
            if (!field) return false;
            const x = pos[0] - field.x;
            const y = pos[1] - field.y;
            if (event.type === "pointerdown") {
                holding = false;
                if (event.button !== 0) return false;
                document.dispatchEvent(new Event(ACTIVATE));
                active = true;
                const inside = x >= 0 && x <= field.width && y >= 0 && y <= field.height;
                if (!game.press || !inside) return false;
                holding = true;
                game.press(x, y);
                return true;
            }
            if (!holding) return false;
            if (event.type === "pointermove" && event.buttons !== 0) game.drag(x, y);
            else holding = false;
            return true;
        }
    });
}
