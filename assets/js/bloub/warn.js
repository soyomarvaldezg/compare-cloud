// Native ESM has no development flag. Use it only when the host supplies one.
const dev = import.meta.env?.DEV;
const warned = new Set();
/** Print each message once during development. */
function warn(message) {
    if (dev && !warned.has(message)) {
        warned.add(message);
        console.warn(`[Bloub] ${message}`);
    }
}
export { warn };
