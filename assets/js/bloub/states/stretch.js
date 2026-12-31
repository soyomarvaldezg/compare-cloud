import { createClip } from "./define.js";
/** Upward gaze and extra drowsy dip in degrees. */
const PITCH = { lift: 11, dip: -7 };
/** Side travel in reference radii. */
const LEAN = -0.084;
/** Turn in degrees and horizontal deformation ratios for each phase. */
const TURN = { coil: 2.3, bend: -8.6, sigh: 1.8 };
const SQUASH = { coil: 0.071, reach: -0.124, sigh: 0.043 };
/** Rise slowly with eyes closed, then settle. */
const stretch = createClip({
    id: "stretch",
    duration: 1.96,
    morph: 0.28,
    poster: 0.53,
    loop: false,
    takeover: 0.86,
    protectBlink: { until: 0.83 },
    pose(_progress, frame) {
        const coil = frame.bump(0, 0.135, 0.135, 0.311);
        const reach = frame.bump(0.148, 0.442, 0.572, 0.827);
        const bend = frame.bump(0.307, 0.583, 0.616, 0.88);
        const sigh = frame.bump(0.677, 0.814, 0.82, 1);
        const closed = frame.bump(0.037, 0.213, 0.627, 0.825);
        frame.shut(closed, -1, "reach");
        frame.aim(0, PITCH.lift, closed, 0);
        if (frame.expression === "drowsy") {
            frame.aim(frame.gaze.yaw, frame.gaze.pitch + PITCH.dip * frame.bump(0.71, 0.806, 0.832, 1));
        }
        frame.move({
            x: LEAN * bend,
            turn: TURN.coil * coil + TURN.bend * bend + TURN.sigh * sigh,
            squash: SQUASH.coil * coil + SQUASH.reach * reach + SQUASH.sigh * sigh,
            ground: "plant",
        });
    },
});
export { stretch };
