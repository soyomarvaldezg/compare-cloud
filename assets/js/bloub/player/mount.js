import { resolveAction } from "../states/index.js";
import { warn } from "../warn.js";
import { connectDevice } from "../webgl/device.js";
import { resolveOptions, sameHeldFrame } from "./options.js";
import { trackPointer } from "./pointer.js";
import { createSampler } from "./sampler.js";
import { subscribeFrames } from "./scheduler.js";
import { createSelection } from "./selection.js";
import { fitBuffer, watchViewport } from "./viewport.js";
/** Stagger idle blinks by up to 1.4 seconds across adjacent mounts. */
const BLINK_RANGE_MS = 1400;
/** Step in milliseconds, coprime to the range so nearby mounts stay out of sync. */
const BLINK_STEP_MS = 537;
let idleOffsetMs = 0;
function unavailable(canvas, options, cause) {
    let current = options;
    // A framework may discard a transient mount before the first status callback.
    queueMicrotask(() => current?.onRenderStatus?.("unavailable", cause));
    return {
        canvas,
        update(props) {
            if (current) {
                current = resolveOptions(props, current);
            }
        },
        play() { },
        replay() { },
        destroy() {
            current = undefined;
        },
    };
}
/** Mount an avatar on a canvas. Call destroy before discarding the canvas. */
function mountAvatar(canvas, initial = {}) {
    let options = resolveOptions(initial);
    let requested = options;
    let rendering = false;
    let restartPending = false;
    let queuedGesture;
    let destroyed = false;
    let device;
    resize();
    try {
        device = connectDevice(canvas, { onLost: lost, onRestored: restored });
    }
    catch (cause) {
        return unavailable(canvas, options, cause);
    }
    if (!device) {
        return unavailable(canvas, options);
    }
    const { disconnect } = device;
    const sampler = createSampler(idleOffsetMs / 1000);
    idleOffsetMs = (idleOffsetMs + BLINK_STEP_MS) % BLINK_RANGE_MS;
    const pointer = trackPointer(canvas);
    const material = createSelection(device, {
        get destroyed() {
            return destroyed;
        },
        refresh: schedule,
        report: materialError,
    });
    let viewport;
    let unsubscribe;
    let status;
    let contextLost = false;
    function inactive() {
        return destroyed || contextLost || viewport?.visible === false;
    }
    function acceptsGestures() {
        const { paused, state } = requested.scene;
        return !paused && state.allowActions;
    }
    function stop() {
        unsubscribe?.();
        unsubscribe = undefined;
        sampler.suspend();
        pointer.stop();
    }
    function deactivate() {
        queuedGesture = undefined;
        stop();
    }
    function report(next, cause) {
        if (destroyed || next === status) {
            return;
        }
        status = next;
        if (cause !== undefined) {
            warn(String(cause));
        }
        options.onRenderStatus?.(next, cause);
    }
    function materialError(error) {
        const listener = options.onMaterialError;
        if (listener) {
            // Finish device bookkeeping before calling host code.
            queueMicrotask(() => {
                if (!destroyed) {
                    listener(error);
                }
            });
        }
        else {
            warn(String(error.cause));
        }
    }
    function lost() {
        contextLost = true;
        deactivate();
        report("lost");
    }
    function restored() {
        contextLost = false;
        material.select(options.scene.material);
        schedule();
    }
    function track() {
        const { paused, follow } = options.scene;
        if (!paused && (follow || material.contact)) {
            pointer.start(material.contact);
        }
        else {
            pointer.stop();
        }
    }
    /** All changes share one display tick, including resize and audio updates. */
    function schedule() {
        if (inactive()) {
            return deactivate();
        }
        // Keep the first trigger while waiting for visibility or a material.
        if (!viewport?.visible || !material.drawable) {
            return stop();
        }
        if (options.scene.paused) {
            sampler.suspend();
        }
        track();
        unsubscribe ??= subscribeFrames(tick);
    }
    function tick(ms) {
        if (!canvas.isConnected || !viewport?.visible) {
            return deactivate();
        }
        // A single scene owns every callback until its frame finishes.
        rendering = true;
        try {
            render(ms);
        }
        finally {
            rendering = false;
            if (destroyed) {
                disconnect();
            }
            else if (restartPending || requested !== options) {
                commit();
            }
        }
    }
    function render(ms) {
        const { scene } = options;
        if (scene.paused) {
            // Draw the poster or updated appearance once.
            stop();
        }
        const point = pointer.read(scene.follow && scene.state.follow);
        const contact = material.contact;
        // A gesture triggered by this frame's callbacks belongs to the next sample.
        const gesture = queuedGesture;
        queuedGesture = undefined;
        let result;
        try {
            const frame = sampler.sample(options, ms, point?.gaze ?? null, gesture);
            result = material.draw(frame, scene, sampler.clock, point?.contact ?? null);
        }
        catch (cause) {
            stop();
            report("error", cause);
            return;
        }
        if (result === "lost") {
            lost();
        }
        else if (result === "loading") {
            stop();
        }
        else if (result === "ready" && !destroyed) {
            if (contact !== material.contact) {
                track();
            }
            report("ready");
        }
    }
    function resize() {
        const { size } = options.scene;
        canvas.style.width = `${size}px`;
        canvas.style.height = `${size}px`;
        fitBuffer(canvas, size);
    }
    /** Apply the latest eligible trigger to the scene that will actually be sampled. */
    function request(next, restart = false) {
        requested = next;
        if (restart || !acceptsGestures()) {
            queuedGesture = undefined;
        }
        restartPending ||= restart;
        if (!rendering) {
            commit();
        }
    }
    function commit() {
        const previous = options.scene;
        const restart = restartPending;
        options = requested;
        restartPending = false;
        const { scene } = options;
        if (!restart && status !== "error" && sameHeldFrame(previous, scene)) {
            return;
        }
        if (restart) {
            sampler.rewind();
        }
        if (scene.size !== previous.size) {
            resize();
        }
        material.select(scene.material, restart);
        schedule();
    }
    function update(props) {
        if (!destroyed) {
            request(resolveOptions(props, requested));
        }
    }
    function replay() {
        if (!destroyed) {
            request(requested, true);
        }
    }
    function play(action, direction) {
        if (!inactive() && acceptsGestures()) {
            queuedGesture = { action: resolveAction(action, direction), direction };
        }
    }
    function destroy() {
        if (destroyed) {
            return;
        }
        destroyed = true;
        deactivate();
        viewport?.disconnect();
        if (!rendering) {
            disconnect();
        }
    }
    try {
        viewport = watchViewport(canvas, {
            onResize() {
                if (fitBuffer(canvas, options.scene.size)) {
                    schedule();
                }
            },
            onVisibilityChange: schedule,
        });
        material.select(options.scene.material);
        schedule();
    }
    catch (cause) {
        destroy();
        throw cause;
    }
    return { canvas, update, replay, play, destroy };
}
export { mountAvatar };
