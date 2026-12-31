import { directGaze } from "./gaze.js";
import { performanceFor } from "./performance.js";
import { createPose } from "./poses.js";
/** Maximum fraction of a gesture spent blending out its predecessor. */
const HANDOFF_LIMIT = 0.41;
function createClip(source) {
    const { id, duration, poster, loop = true, follow = false, takeover = 0, adapt = true } = source;
    function pose(seconds, appearance) {
        const elapsed = Math.max(0, seconds);
        const progress = (loop ? elapsed % duration : Math.min(elapsed, duration)) / duration;
        const profile = performanceFor(appearance.character, id, loop, adapt);
        const frame = createPose(appearance, profile, { progress, duration, elapsed, takeover });
        if (follow) {
            frame.gaze = directGaze(frame.gaze, appearance.look);
        }
        source.pose(progress, frame);
        const { gaze, gap, eyes, stance } = frame;
        return { gaze, gap, eyes, stance };
    }
    function durationFor(face) {
        return duration * performanceFor(face, id, loop, adapt).time;
    }
    return {
        id,
        duration,
        durationFor,
        follow,
        pose,
        posterFor: (face) => poster * (face ? durationFor(face) : duration),
        morph: source.morph,
        handoffLimit: source.handoffLimit ?? HANDOFF_LIMIT,
        allowActions: source.allowActions ?? true,
        direction: source.direction,
        protectBlink: source.protectBlink,
    };
}
export { createClip };
