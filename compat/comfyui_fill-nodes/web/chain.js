/** Wraps `original` so that `after` runs after it returns. */
export function chain(original, after) {
    return function (...args) {
        const result = original?.apply(this, args);
        after();
        return result;
    };
}
