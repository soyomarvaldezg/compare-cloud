import { createClip } from "./define.js";
/** Gaze pitch offsets and extra smiling head turn in degrees. */
const PITCH = { anticipation: 4, dip: -22, settle: 3 };
const SMILE_TURN = 2.1;
/** Horizontal deformation ratios through the dip and recovery. */
const SQUASH = { dip: 0.114, focus: 0.013, anticipation: -0.013, settle: -0.019 };
/** One grounded dip with the eyes leading the head. */
const nod = createClip({
    id: "nod",
    duration: 0.62,
    morph: 0.235,
    handoffLimit: 0.48,
    poster: 0.38,
    loop: false,
    takeover: 0.12,
    pose(_progress, frame) {
        const dip = frame.bump(0.083, 0.351, 0.412, 0.79);
        const gazeDip = frame.bump(0.016, 0.32, 0.37, 0.74);
        const anticipation = frame.bump(0, 0.105, 0.105, 0.21);
        const settle = frame.bump(0.611, 0.786, 0.786, 1);
        frame.aim(frame.gaze.yaw, frame.gaze.pitch +
            PITCH.anticipation * anticipation +
            PITCH.dip * gazeDip +
            PITCH.settle * settle);
        const focusDip = frame.expression === "focus" ? SQUASH.focus * frame.bump(0.11, 0.33, 0.4, 0.58) : 0;
        const turn = frame.expression === "smile" ? SMILE_TURN * frame.bump(0.06, 0.32, 0.5, 0.91) : 0;
        if (frame.expression === "drowsy") {
            frame.shut(0.76 * frame.bump(0.08, 0.36, 0.45, 0.73));
        }
        const squash = SQUASH.dip * dip + focusDip + SQUASH.anticipation * anticipation + SQUASH.settle * settle;
        frame.move({ turn, squash, ground: "plant" });
    },
});
export { nod };
