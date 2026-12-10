const STEP_MS = 1000 / 60;
const MAX_LAG_MS = STEP_MS * 4;
const EDITABLE = "input, textarea, select";

let activeNode = null;

function isTypedIntoEditable(event) {
    const target = event.target;
    return Boolean(target?.isContentEditable || target?.closest?.(EDITABLE));
}

/**
 * Adds `game` to `node` as a canvas widget that fills the rest of the node, inset by `game.padding`.
 * While the node is in a graph, the game steps 60 times a second. A primary-button press on the widget
 * makes it the active game; only the active game gets `keydown` events that are not typed into an
 * editable element, and an event its `keydown` returns true for is prevented.
 * A primary-button press inside the field also calls `press` and starts a hold: `drag` follows the
 * pointer until the button is released, the pointer is cancelled or a move arrives with no button held.
 */
export function addCanvasGame(node, game) {
    let field = null;
    let holding = false;
    let frame = null;
    let lastTime = null;
    let lag = 0;

    function endHold() {
        if (!holding) return;
        holding = false;
        game.release?.();
    }

    function tick(time) {
        frame = requestAnimationFrame(tick);
        lag = Math.min(lag + time - (lastTime ?? time), MAX_LAG_MS);
        lastTime = time;
        for (; field && lag >= STEP_MS; lag -= STEP_MS) game.step();
        node.setDirtyCanvas(true, false);
    }

    function onKeyDown(event) {
        if (!field || activeNode !== node || isTypedIntoEditable(event)) return;
        if (game.keydown(event)) event.preventDefault();
    }

    function start() {
        if (frame !== null) return;
        lastTime = null;
        lag = 0;
        frame = requestAnimationFrame(tick);
        if (game.keydown) document.addEventListener("keydown", onKeyDown);
    }

    function stop() {
        if (frame === null) return;
        cancelAnimationFrame(frame);
        frame = null;
        document.removeEventListener("keydown", onKeyDown);
        if (activeNode === node) activeNode = null;
        endHold();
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
        draw(ctx, _node, width, y, height) {
            const rowHeight = Math.max(this.computedHeight ?? 0, height, minHeight);
            const fieldWidth = width - game.padding * 2;
            const fieldHeight = rowHeight - game.padding * 2;
            if (fieldWidth !== field?.width || fieldHeight !== field?.height) game.resize(fieldWidth, fieldHeight);
            field = { x: game.padding, y: y + game.padding, width: fieldWidth, height: fieldHeight };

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
                endHold();
                if (event.button !== 0) return false;
                activeNode = node;
                const inside = x >= 0 && x <= field.width && y >= 0 && y <= field.height;
                if (!game.press || !inside) return false;
                holding = true;
                game.press(x, y);
                return true;
            }
            if (!holding) return false;
            if (event.type === "pointermove" && event.buttons !== 0) game.drag?.(x, y);
            else endHold();
            return true;
        }
    });

    if (node.graph) start();
}
