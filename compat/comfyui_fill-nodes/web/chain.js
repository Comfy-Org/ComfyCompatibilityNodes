/** Wraps `original` so that `after` runs once it has returned. */
export function chain(original, after) {
    return function (...args) {
        const result = original?.apply(this, args);
        after();
        return result;
    };
}
