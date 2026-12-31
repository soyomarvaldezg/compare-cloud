import { lerp } from "../math.js";
import { createClip } from "./define.js";
/** Grin width, height, curvature and eye spacing in reference radii. */
const GRIN = { width: 0.092, height: 0.017, bend: 0.048, bounce: 0.018, gap: 0.702 };
/** Gaze pitch and body turns in degrees. */
const PITCH = { rest: 9, lift: 5 };
const TURN = { first: -3.8, second: 3 };
/** Pulse and grin contributions to the squash ratio. */
const SQUASH = { beat: 0.075, grin: -0.032 };
/** Two grounded pulses with a softer second beat. */
const laugh = createClip({
    id: "laugh",
    duration: 1.05,
    morph: 0.24,
    poster: 0.23,
    loop: false,
    takeover: 0.51,
    protectBlink: { until: 0.8 },
    pose(_progress, frame) {
        const grin = frame.bump(0, 0.169, 0.636, 0.991);
        const first = frame.bump(0.054, 0.222, 0.236, 0.379);
        const second = 0.67 * frame.bump(0.339, 0.501, 0.523, 0.713);
        const beat = first + second;
        const intensity = frame.expression === "concern" ? 0.36 : frame.expression === "firm" ? 0.67 : 0.92;
        const smile = intensity * grin;
        frame.shut(smile, -1, "grin");
        frame.changeEyes((eye) => ({
            ...eye,
            width: eye.width + GRIN.width * smile,
            height: eye.height + GRIN.height * smile,
            bend: (eye.bend ?? 0) + GRIN.bend * smile + GRIN.bounce * beat,
        }));
        frame.gap = lerp(frame.gap, GRIN.gap, smile);
        frame.aim(0, PITCH.rest + PITCH.lift * beat, smile, 0);
        frame.move({
            turn: TURN.first * first + TURN.second * second,
            squash: SQUASH.beat * beat + SQUASH.grin * grin,
            ground: "plant",
        });
    },
});
export { laugh };
