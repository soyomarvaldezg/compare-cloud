// All avatars share the display's frame loop and keep their own playback clocks.
let loop;
function startLoop() {
    const listeners = new Set();
    let request = requestAnimationFrame(tick);
    function tick(ms) {
        // A late callback belongs to its original loop, even after a new subscription.
        if (!listeners.size) {
            return;
        }
        request = requestAnimationFrame(tick);
        for (const listener of Array.from(listeners)) {
            try {
                // Skip anyone unsubscribed by an earlier listener.
                if (listeners.has(listener)) {
                    listener(ms);
                }
            }
            catch (error) {
                reportError(error);
            }
        }
    }
    return {
        listeners,
        cancel: () => cancelAnimationFrame(request),
    };
}
function subscribeFrames(listener) {
    loop ??= startLoop();
    const { listeners, cancel } = loop;
    listeners.add(listener);
    return () => {
        if (listeners.delete(listener) && listeners.size === 0) {
            loop = undefined;
            cancel();
        }
    };
}
export { subscribeFrames };
