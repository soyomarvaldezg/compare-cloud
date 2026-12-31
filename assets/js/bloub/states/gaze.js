import { lerp } from "../math.js";
/** Horizontal gaze in degrees at x = 1. */
const MAX_YAW = 21;
/** Upward gaze in degrees at y = -1. */
const MAX_PITCH = 15;
/** Fraction of idle gaze drift retained while following the pointer. */
const FOLLOW_WANDER = 0.07;
/** Use the expression's own gaze with normal drift and blinking. */
const NATURAL_LOOK = {
    yaw: 0,
    pitch: 0,
    mix: 0,
    spin: 0,
    wander: 1,
    blink: 1,
};
/** The damped offsets already include strength. Apply it only once in directGaze. */
function lookToward(x, y, strength) {
    if (strength === 0) {
        return NATURAL_LOOK;
    }
    return {
        ...NATURAL_LOOK,
        yaw: (x / strength) * MAX_YAW,
        pitch: (y / strength) * -MAX_PITCH,
        mix: strength,
        wander: lerp(1, FOLLOW_WANDER, strength),
    };
}
/** Turn a resting gaze toward the target of a look, then add its spin. */
function directGaze({ yaw, pitch, roll }, look) {
    return {
        yaw: lerp(yaw, look.yaw, look.mix) - look.spin,
        pitch: lerp(pitch, look.pitch, look.mix),
        roll,
    };
}
export { NATURAL_LOOK, lookToward, directGaze };
