import { createPlaybackEngine } from "../animation/playback.js";
import { lerp } from "../math.js";
import { lookToward } from "../states/gaze.js";
import { advanceSpeech } from "./speech.js";
/** No pointer influence at the start of playback. */
const INATTENTIVE = { x: 0, y: 0, strength: 0 };
/** Response rate per second for tracking the pointer and easing back. */
const FOLLOW_RATE = 11;
/** Drop residual gaze below this unitless strength after pointer exit. */
const MIN_ATTENTION = 0.001;
/** Horizontal body shift in reference radii at x = 1. */
const MAX_LEAN_X = 0.021;
/** Vertical body shift in reference radii at y = 1. */
const MAX_LEAN_Y = 0.016;
/** Clockwise body tilt in radians at x = 1. */
const MAX_LEAN_ROLL = 0.079;
/** Smooth the gaze target before projection so the fitted eyes stay inside the silhouette. */
function easeAttention(attention, pointer, elapsed) {
    if (!pointer && attention.strength < MIN_ATTENTION) {
        return INATTENTIVE;
    }
    const t = 1 - Math.exp(-FOLLOW_RATE * elapsed);
    return {
        x: lerp(attention.x, pointer?.x ?? 0, t),
        y: lerp(attention.y, pointer?.y ?? 0, t),
        strength: lerp(attention.strength, pointer ? 1 : 0, t),
    };
}
function createSampler(idleOffset = 0) {
    let clock = 0;
    let lastTick;
    let live;
    function suspend() {
        lastTick = undefined;
    }
    /** Convert display timestamps in milliseconds to uninterrupted playback in seconds. */
    function sample(options, ms, pointer, gesture) {
        const { scene } = options;
        const { state, shape, face, paused, size } = scene;
        // A backward frame must not lower the baseline for the next tick.
        const previousTick = lastTick ?? ms;
        lastTick = paused ? undefined : Math.max(previousTick, ms);
        const elapsed = lastTick === undefined ? 0 : (lastTick - previousTick) / 1000;
        clock += elapsed;
        const previous = live;
        // Commit only successful samples. A failed pose cannot become the outgoing loop.
        live = undefined;
        const changedState = previous?.scene.state !== state;
        const changedAppearance = previous?.scene.shape !== shape || previous.scene.face !== face;
        if (paused && changedState) {
            const poster = createPlaybackEngine({ state, shape, face });
            return poster.sample(state.posterFor(), size);
        }
        const engine = previous?.engine ?? createPlaybackEngine({ state, shape, face, now: clock, idleOffset });
        const timing = state.id === "speak" ? options.speech : undefined;
        const level = timing?.ended ? 0 : options.level;
        if (previous && changedState) {
            engine.setState(state, clock, level);
        }
        if (previous && changedAppearance) {
            const at = paused ? undefined : clock;
            engine.setShape(shape, at);
            engine.setFace(face, at);
        }
        const attention = easeAttention(previous?.attention ?? INATTENTIVE, pointer, elapsed);
        const { x, y, strength } = attention;
        engine.setLook(lookToward(x, y, strength), pointer?.x ?? 0, {
            x: MAX_LEAN_X * x,
            y: MAX_LEAN_Y * y,
            roll: MAX_LEAN_ROLL * x,
        });
        let speech = previous?.speech;
        if (!paused) {
            engine.setLevel(level, clock);
            speech = advanceSpeech(timing, face, speech);
            if (speech || previous?.speech) {
                engine.syncAccent(clock, speech?.time, gesture ? undefined : speech?.start);
            }
        }
        const frame = engine.sample(clock, size, gesture?.action, gesture?.direction);
        live = { engine, scene, attention, speech };
        return frame;
    }
    function rewind() {
        suspend();
        clock = 0;
        live = undefined;
    }
    return {
        get clock() {
            return clock;
        },
        sample,
        rewind,
        suspend,
    };
}
export { createSampler };
