import { resizeBuffer } from "../webgl/buffer.js";
/** Maximum length of either drawing buffer side in device pixels. */
const MAX_PIXELS = 4096;
/** Match the drawing buffer to the displayed size. Falls back to `size` while there is no layout. */
function fitBuffer(canvas, size) {
    const rect = canvas.getBoundingClientRect();
    const width = rect.width || size;
    const height = rect.height || size;
    const density = canvas.ownerDocument.defaultView.devicePixelRatio;
    const scale = Math.min(density, MAX_PIXELS / Math.max(width, height));
    return resizeBuffer(canvas, Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
}
/** Watch everything outside the options that decides whether and how an avatar is drawn. */
function watchViewport(canvas, listener) {
    const doc = canvas.ownerDocument;
    const win = doc.defaultView;
    const listeners = new AbortController();
    const { signal } = listeners;
    // An initial play request can arrive before the first intersection report.
    let onScreen;
    function watchDensity() {
        const density = win.matchMedia(`(resolution: ${win.devicePixelRatio}dppx)`);
        function onChange() {
            watchDensity();
            listener.onResize();
        }
        density.addEventListener("change", onChange, { signal, once: true });
    }
    const resizeObserver = new win.ResizeObserver(listener.onResize);
    const intersectionObserver = new win.IntersectionObserver((entries) => {
        const next = entries.at(-1).isIntersecting;
        if (next !== onScreen) {
            onScreen = next;
            listener.onVisibilityChange();
        }
    });
    resizeObserver.observe(canvas);
    intersectionObserver.observe(canvas);
    doc.addEventListener("visibilitychange", listener.onVisibilityChange, { signal });
    watchDensity();
    function disconnect() {
        listeners.abort();
        resizeObserver.disconnect();
        intersectionObserver.disconnect();
    }
    return {
        get visible() {
            return doc.hidden ? false : onScreen;
        },
        disconnect,
    };
}
export { fitBuffer, watchViewport };
