import { ease } from "../math.js";
import { createClip } from "./define.js";
/** Automatic blink duration in seconds. */
const BLINK_DURATION = 0.145;
/** Gaze angles and travel across and between lines, in degrees. */
const GAZE = { yaw: -18, sweep: 36, pitch: -13, drop: 8 };
/** Starting horizontal offset in radii, turn in degrees and squash ratio. */
const REST = { x: -0.032, turn: -1.8, squash: 0.047 };
/** Travel in radii, turn in degrees and extra squash on the second line. */
const SCAN = { x: 0.075, y: 0.011, turn: 3.9, squash: 0.022 };
/** Scan two lines with a faster return after each line. */
const work = createClip({
    id: "work",
    duration: 3.2,
    morph: 0.36,
    poster: 0.315,
    pose(progress, frame) {
        const firstLine = 0.54 * ease(progress, 0.085, 0.165) +
            0.46 * ease(progress, 0.241, 0.321) -
            ease(progress, 0.376, 0.444);
        const secondLine = 0.63 * ease(progress, 0.524, 0.594) +
            0.29 * ease(progress, 0.684, 0.747) -
            0.92 * ease(progress, 0.809, 0.886);
        const lineDrop = frame.bump(0.38, 0.457, 0.783, 0.864);
        const scan = frame.bump(0.109, 0.35, 0.36, 0.526) + frame.bump(0.53, 0.756, 0.8, 0.967);
        frame.aim(GAZE.yaw + GAZE.sweep * (firstLine + secondLine), GAZE.pitch - GAZE.drop * lineDrop, 0.96, 0);
        frame.move({
            x: REST.x + SCAN.x * scan,
            y: SCAN.y * lineDrop,
            turn: REST.turn + SCAN.turn * scan,
            squash: REST.squash + SCAN.squash * lineDrop,
            ground: 1,
        });
        frame.shut(frame.blink(2.96, BLINK_DURATION));
    },
});
export { work };
