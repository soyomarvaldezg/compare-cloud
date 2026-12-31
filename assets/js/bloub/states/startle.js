import { lerp } from "../math.js";
import { createClip } from "./define.js";
/** Eye target in degrees, widening ratio and extra height and spacing in radii. */
const GAZE = { yaw: 8, pitch: 6, roll: 1 };
const EYES = { narrow: 0.27, height: 0.204, widen: 0.28, gap: 0.028 };
/** Travel in radii, turns in degrees and deformation ratios at each phase. */
const CHARGE = { y: 0.014, squash: 0.02 };
const RECOIL = { x: -0.148, y: -0.153, turn: -7.8, squash: -0.049, shrink: 0.077 };
const SETTLE = { x: 0.015, y: 0.027, turn: 1.1, squash: 0.024 };
/** Recoil immediately and ease back. */
const startle = createClip({
    id: "startle",
    duration: 0.7,
    morph: 0.29,
    poster: 0.29,
    loop: false,
    takeover: 0.76,
    protectBlink: { until: 0.62 },
    pose(_progress, frame) {
        const charge = frame.bump(0, 0.077, 0.077, 0.163);
        const recoil = frame.bump(0.048, 0.232, 0.406, 0.877);
        const alert = frame.bump(0.012, 0.158, 0.507, 0.961);
        const settle = frame.bump(0.64, 0.81, 0.81, 1);
        frame.aim(GAZE.yaw, GAZE.pitch, 0.63 * alert, GAZE.roll);
        if (frame.expression === "smile") {
            frame.changeEyes((eye) => ({
                ...eye,
                bend: (eye.bend ?? 0) * (1 - alert),
                width: eye.width * (1 - EYES.narrow * alert),
                height: eye.height + EYES.height * alert,
                oval: lerp(eye.oval ?? 0, 1, alert),
            }));
        }
        else {
            frame.liftEyes(0.99 * alert, EYES.widen);
        }
        frame.move({
            x: RECOIL.x * recoil + SETTLE.x * settle,
            y: RECOIL.y * recoil + CHARGE.y * charge + SETTLE.y * settle,
            turn: RECOIL.turn * recoil + SETTLE.turn * settle,
            squash: CHARGE.squash * charge + RECOIL.squash * recoil + SETTLE.squash * settle,
            scale: 1 - RECOIL.shrink * recoil,
            ground: 0,
        });
        if (frame.expression === "surprise") {
            frame.gap += EYES.gap * frame.bump(0.087, 0.18, 0.42, 0.75);
        }
    },
});
export { startle };
