import { pulse } from "../math.js";
import { createClip } from "./define.js";
/** Maximum eye lead as a fraction of the gesture. */
const GAZE_LEAD = 0.023;
/** Gaze deflections in degrees and fraction of resting yaw to suppress. */
const GAZE = { yaw: 19, pitch: -3, concern: -6, centering: 0.72 };
/** Side travel in radii, turn in degrees and squash ratio. */
const HEAD = { x: 0.082, turn: 5.25, squash: 0.024 };
/** Four alternating swings of decreasing amplitude. */
function swing(progress) {
    return (pulse(progress, 0, 0.154, 0.154, 0.3) -
        0.87 * pulse(progress, 0.195, 0.37, 0.37, 0.508) +
        0.51 * pulse(progress, 0.366, 0.553, 0.553, 0.715) -
        0.26 * pulse(progress, 0.563, 0.748, 0.748, 0.95));
}
/** Shake the head with the gaze slightly ahead. */
const shake = createClip({
    id: "shake",
    duration: 0.96,
    morph: 0.27,
    poster: 0.155,
    loop: false,
    direction: "same",
    takeover: 0.46,
    pose(progress, frame) {
        const head = frame.direction * swing(progress);
        const lead = GAZE_LEAD * Math.sin(Math.PI * progress);
        const gaze = frame.direction * swing(progress + lead);
        const hold = frame.bump(0, 0.14, 0.77, 1);
        frame.aim(frame.gaze.yaw * (1 - GAZE.centering * hold) + GAZE.yaw * gaze * frame.gain, frame.gaze.pitch +
            GAZE.pitch * hold +
            (frame.expression === "concern" ? GAZE.concern * hold : 0), 1, frame.gaze.roll * (frame.expression === "firm" ? 1 - hold : 1));
        frame.move({
            x: HEAD.x * head,
            turn: HEAD.turn * head,
            squash: HEAD.squash * hold,
            ground: "plant",
        });
    },
});
export { shake };
