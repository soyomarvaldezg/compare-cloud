import { TAU } from "../constants.js";
import { ease } from "../math.js";
import { createClip } from "./define.js";
/** Inhale peak as a fraction of the breathing cycle. */
const INHALE = 0.415;
/** Resting gaze in degrees. */
const GAZE = { yaw: -4, pitch: -13, roll: 1 };
/** Resting offset in reference radii, rotation in degrees and squash ratio. */
const REST = { x: -0.044, turn: -9.5, squash: 0.142 };
/** Breath amplitudes in degrees and squash ratio. */
const BREATH = { pitch: 1.5, turn: 1.4, squash: 0.059 };
/** Breathe with closed eyes. Ignore actions until the state changes. */
const sleep = createClip({
    id: "sleep",
    duration: 4.4,
    morph: 0.46,
    poster: 0.2,
    allowActions: false,
    pose(progress, frame) {
        const breath = ease(progress, 0, INHALE) - ease(progress, INHALE, 1);
        const sway = Math.sin(TAU * progress);
        frame.rest();
        frame.aim(GAZE.yaw, GAZE.pitch + BREATH.pitch * breath, 1, GAZE.roll);
        frame.move({
            x: REST.x,
            turn: REST.turn + BREATH.turn * sway,
            squash: REST.squash - BREATH.squash * breath,
            ground: 1,
        });
    },
});
export { sleep };
