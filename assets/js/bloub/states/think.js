import { createClip } from "./define.js";
/** First and second blink durations in seconds. */
const FIRST_BLINK = 0.172;
const SECOND_BLINK = 0.163;
/** Initial gaze, horizontal sweep and vertical accents in degrees. */
const GAZE = { yaw: -21, sweep: 40, pitch: 24, rise: 3, dip: 6, roll: -3, twist: 6 };
/** Travel in reference radii, turns in degrees and breathing squash ratio. */
const HEAD = { x: -0.05, travel: 0.094, y: -0.036, turn: -6.2, sweep: 13.4, squash: -0.012 };
/** Look up, letting the eyes lead the head when switching sides. */
const think = createClip({
    id: "think",
    duration: 5.6,
    morph: 0.32,
    poster: 0.57,
    pose(_progress, frame) {
        const gaze = frame.bump(0.31, 0.394, 0.675, 0.797);
        const head = frame.bump(0.325, 0.459, 0.691, 0.867);
        const dip = frame.bump(0.47, 0.61, 0.69, 0.755);
        const breath = frame.wave(0.05, 2);
        frame.aim(GAZE.yaw + GAZE.sweep * gaze, GAZE.pitch + GAZE.rise * breath - GAZE.dip * dip, 0.94, GAZE.roll + GAZE.twist * gaze);
        frame.move({
            x: HEAD.x + HEAD.travel * head,
            y: HEAD.y * breath,
            turn: HEAD.turn + HEAD.sweep * head,
            squash: HEAD.squash * breath,
        });
        frame.shut(frame.blink(1.69, FIRST_BLINK) + frame.blink(4.34, SECOND_BLINK));
    },
});
export { think };
