import { createClip } from "./define.js";
/** Head offsets in radii, turn and rebound in degrees and squash ratio. */
const HEAD = { x: 0.018, y: -0.017, turn: 3.6, rebound: 0.52, squash: 0.012 };
/** Close one lid and protect the other from blinking. */
const wink = createClip({
    id: "wink",
    duration: 0.48,
    morph: 0.18,
    poster: 0.35,
    loop: false,
    takeover: 0,
    protectBlink: { until: 1, tail: 0.12 },
    pose(_progress, frame) {
        const closure = frame.bump(0.063, 0.263, 0.45, 0.76);
        const tip = frame.bump(0.008, 0.339, 0.466, 0.973);
        const rebound = frame.bump(0.7, 0.837, 0.837, 1);
        const side = frame.expression === "unsure" ? -1 : 1;
        frame.shut(closure, Number(side > 0), "wink");
        frame.move({
            x: side * HEAD.x * tip,
            y: HEAD.y * tip,
            turn: side * (HEAD.turn * tip - HEAD.rebound * rebound),
            squash: HEAD.squash * closure,
        });
    },
});
export { wink };
