import { bodyMotion } from "../geometry/body.js";
import { blendFaces, opticalFace } from "../geometry/face.js";
import { fitEyes } from "../geometry/projection.js";
import { frameRadii } from "../geometry/shape.js";
import { lerp } from "../math.js";
/** Preserve the visible pose as the underlying gaze changes, even at a held time. */
function capturePose(pose, reference) {
    const { gaze } = pose;
    return (direction) => ({
        ...pose,
        gaze: {
            yaw: gaze.yaw + (direction.yaw - reference.yaw),
            pitch: gaze.pitch + (direction.pitch - reference.pitch),
            roll: gaze.roll + (direction.roll - reference.roll),
        },
    });
}
function blendPoses(from, to, t) {
    if (t === 0) {
        return from;
    }
    if (t === 1) {
        return to;
    }
    const a = from.stance;
    const b = to.stance;
    return {
        ...blendFaces(from, to, t),
        stance: {
            x: lerp(a.x, b.x, t),
            y: lerp(a.y, b.y, t),
            turn: lerp(a.turn, b.turn, t),
            squash: lerp(a.squash, b.squash, t),
            scale: lerp(a.scale, b.scale, t),
            ground: lerp(a.ground, b.ground, t),
        },
    };
}
/** Fit once, after composing the loop, expression and gesture at this time. */
function renderFrame(pose, shape, size, lean) {
    const transform = bodyMotion(shape, pose.stance, lean);
    if (!Object.values(transform).every(Number.isFinite)) {
        throw new RangeError("Body transform must be finite");
    }
    // Size the blended pose before projection so resizing preserves active gestures.
    const face = size === undefined
        ? pose
        : opticalFace(pose, size * Math.sqrt(transform.scaleX * transform.scaleY));
    return { transform, body: { radii: frameRadii(shape) }, eyes: fitEyes(face, shape) };
}
export { blendPoses, capturePose, renderFrame };
