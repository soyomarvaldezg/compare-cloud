import { createClip } from "./define.js";
/** First and second blink durations in seconds. */
const FIRST_BLINK = 0.157;
const SECOND_BLINK = 0.205;
/** Side drift in reference radii, body turn and gaze yaw in degrees. */
const DRIFT = { x: 0.012, turn: 0.93, yaw: 4.5 };
/** Breathing squash ratio and gaze pitch in degrees. */
const BREATH = { squash: 0.019, pitch: 1.7 };
/** Two slow breathing waves and staggered blinks. */
const idle = createClip({
    id: "idle",
    duration: 7.6,
    morph: 0.3,
    poster: 0,
    follow: true,
    pose(_progress, frame) {
        const breath = 0.62 * frame.wave(0, 2) + 0.38 * frame.wave(0, 3);
        const drift = frame.bump(0.12, 0.19, 0.337, 0.43) - frame.bump(0.635, 0.68, 0.81, 0.93);
        frame.move({
            x: DRIFT.x * drift,
            turn: DRIFT.turn * drift,
            squash: -BREATH.squash * breath,
            ground: 1,
        });
        frame.aim(frame.gaze.yaw + DRIFT.yaw * drift * frame.look.wander, frame.gaze.pitch + BREATH.pitch * breath * frame.look.wander);
        frame.shut(frame.blink(1.86 + frame.idleOffset, FIRST_BLINK) +
            frame.blink(5.93 - frame.idleOffset, SECOND_BLINK));
    },
});
export { idle };
