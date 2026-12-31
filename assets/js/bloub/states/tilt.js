import { createClip } from "./define.js";
/** Gaze offsets in degrees and extra eye lift in reference radii. */
const GAZE = { yaw: -3, pitch: 4.8, curiousPitch: 9.2, roll: -3.2, lift: 0.054 };
/** Offsets in radii, rotation in degrees and squash and foot anchoring ratios. */
const HEAD = { x: 0.104, y: 0.018, turn: 13, squash: 0.021, ground: 0.28 };
/** Hold the tilt for a reply. */
const tilt = createClip({
    id: "tilt",
    duration: 1.08,
    morph: 0.27,
    poster: 0.47,
    loop: false,
    takeover: 0.2,
    pose(_progress, frame) {
        const turn = frame.bump(0.1, 0.338, 0.638, 0.965) -
            0.107 * frame.bump(0, 0.104, 0.104, 0.212) -
            0.05 * frame.bump(0.771, 0.889, 0.889, 1);
        const gaze = frame.bump(0, 0.187, 0.731, 1);
        const pitch = frame.expression === "curious" ? GAZE.curiousPitch : GAZE.pitch;
        frame.aim(frame.gaze.yaw + GAZE.yaw * gaze, frame.gaze.pitch + pitch * gaze, 1, frame.gaze.roll + GAZE.roll * turn);
        frame.move({
            x: HEAD.x * turn,
            y: HEAD.y * turn,
            turn: HEAD.turn * turn,
            squash: HEAD.squash * turn,
            ground: HEAD.ground,
        });
        if (frame.expression === "unsure") {
            const lift = GAZE.lift * frame.bump(0.08, 0.27, 0.56, 0.94);
            frame.changeEyes((eye, index) => (index === 0 ? { ...eye, dy: (eye.dy ?? 0) - lift } : eye));
        }
    },
});
export { tilt };
