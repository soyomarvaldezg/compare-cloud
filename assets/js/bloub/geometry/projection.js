import { radians } from "../math.js";
import { eyeOutline } from "./eye.js";
import { radiusAt } from "./silhouette.js";
/** Blend between the rotated tangent plane and a front-facing plane, unitless. */
const PROJECTION_WEIGHT = 0.68;
const FRONT_WEIGHT = 1 - PROJECTION_WEIGHT;
/** Horizontal and depth components of the unit tangent at each eye. */
const TANGENT_X = 0.964;
const TANGENT_Z = 0.265;
/** Minimum gap in reference radii between projected eyes before fitting. */
const MIN_GAP = 0.18;
/** Relative margin for rounding after fitting a boundary point. */
const INSET = 1 - 1e-10;
/** Project the two eyes on slightly different tangent planes, keeping the inner edges apart. */
function projectEyes(face, shape) {
    const { yaw, pitch, roll } = face.gaze;
    const sy = Math.sin(radians(yaw));
    const cy = Math.cos(radians(yaw));
    const sp = Math.sin(radians(pitch));
    const cp = Math.cos(radians(pitch));
    const sr = Math.sin(radians(roll));
    const cr = Math.cos(radians(roll));
    const rightX = cy * cr + sy * sp * sr;
    const rightY = cp * sr;
    const downX = (sy * sp * cr - cy * sr) * PROJECTION_WEIGHT;
    const downY = PROJECTION_WEIGHT * cp * cr + FRONT_WEIGHT;
    const { gap } = face;
    function project(eye, side) {
        const acrossX = PROJECTION_WEIGHT * (rightX * TANGENT_X - side * sy * cp * TANGENT_Z) +
            FRONT_WEIGHT * TANGENT_X;
        const acrossY = PROJECTION_WEIGHT * (rightY * TANGENT_X + side * sp * TANGENT_Z);
        const cos = Math.cos(radians(eye.tilt));
        const sin = Math.sin(radians(eye.tilt));
        const a = acrossX * cos + downX * sin;
        const b = acrossY * cos + downY * sin;
        const c = (downX * cos - acrossX * sin) * eye.open;
        const d = (downY * cos - acrossY * sin) * eye.open;
        let inner = -Infinity;
        if (!Number.isFinite(a + b + c + d)) {
            throw new RangeError("Eye transform must be finite");
        }
        const points = eyeOutline(eye).map(({ x, y }) => {
            const px = a * x + c * y;
            inner = Math.max(inner, -side * px);
            return { x: px, y: b * x + d * y };
        });
        return {
            width: eye.width,
            height: eye.height,
            matrix: [a, b, c, d],
            points,
            inner,
            y: (eye.dy ?? 0) + (side * gap * rightY) / 2,
        };
    }
    const left = project(face.eyes[0], -1);
    const right = project(face.eyes[1], 1);
    const half = Math.max(rightX * gap, left.inner + right.inner + MIN_GAP) / 2;
    const eyes = [
        { ...left, x: -half },
        { ...right, x: half },
    ];
    return { eyes, dx: sy * cp * shape.travel[0], dy: -sp * shape.travel[1] };
}
/** Contract both eyes and their displacement along rays from the body origin.
 * A radial clearance profile can have disconnected fits along a translated gaze path.
 * On a ray the angle stays fixed, so every outline point has a single continuous limit.
 */
function fitEyes(face, shape) {
    const { eyes, dx, dy } = projectEyes(face, shape);
    const { faceY, safeRadii } = shape;
    let size = 1;
    for (const eye of eyes) {
        for (const point of eye.points) {
            const x = dx + eye.x + point.x;
            const y = faceY + dy + eye.y + point.y;
            if (!Number.isFinite(x) || !Number.isFinite(y)) {
                throw new RangeError("Eye coordinates must be finite");
            }
            const angle = Math.atan2(y, x);
            const limit = Math.min(radiusAt(safeRadii, angle), radiusAt(shape.radii, angle));
            if (limit <= 0) {
                return [];
            }
            const radius = Math.hypot(x, y);
            if (radius > 0) {
                size = Math.min(size, (limit * INSET) / radius);
            }
        }
    }
    if (!(size > 0)) {
        return [];
    }
    return eyes.map((eye) => {
        const x = (dx + eye.x) * size;
        const y = (faceY + dy + eye.y) * size;
        const [a, b, c, d] = eye.matrix;
        return {
            x,
            y,
            width: eye.width,
            height: eye.height,
            matrix: [a * size, b * size, c * size, d * size],
            points: eye.points.map((point) => ({ x: x + size * point.x, y: y + size * point.y })),
        };
    });
}
export { fitEyes };
