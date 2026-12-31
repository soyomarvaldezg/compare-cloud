import { VIEW_EXTENT } from "../constants.js";
import { clamp, radians } from "../math.js";
import { SAMPLE_ANGLES } from "./silhouette.js";
/** Half-canvas in reference radii allowing for antialiasing and fur. */
const LIMIT = VIEW_EXTENT / 2 - 0.065;
/** Iterations to fit a stretched silhouette, only needed near the edge of the canvas. */
const FIT_STEPS = 10;
/** Unit vectors for each angular sample. */
const directions = SAMPLE_ANGLES.map((angle) => [Math.cos(angle), Math.sin(angle)]);
/** Keep the foot fixed even when a different corner becomes the lowest point. */
function fitBody(shape, stance, lean) {
    const { radii, zoom, shiftY } = shape;
    const { turn, squash, scale, ground } = stance;
    // A loop and a gesture can each be valid but collapse the body when combined.
    if (squash <= -1 || scale <= 0 || !Object.values(stance).every(Number.isFinite)) {
        throw new RangeError("Expected a finite pose with positive body dimensions");
    }
    const x = stance.x + (lean?.x ?? 0);
    const roll = radians(turn) + (lean?.roll ?? 0);
    const cos = Math.cos(roll);
    const sin = Math.sin(roll);
    const bodyScale = scale * zoom;
    const offset = stance.y + shiftY + (lean?.y ?? 0);
    function bounds(width) {
        const scaleX = bodyScale * width;
        const scaleY = bodyScale / width;
        let left = 0, right = 0, low = 0, high = 0, foot = 0;
        for (let i = 0; i < radii.length; i++) {
            const r = radii[i];
            const dx = r * directions[i][0] * scaleX;
            const restY = r * directions[i][1];
            const dy = restY * scaleY;
            const px = dx * cos - dy * sin;
            const py = dx * sin + dy * cos;
            left = Math.min(left, px);
            right = Math.max(right, px);
            low = Math.min(low, py);
            high = Math.max(high, py);
            foot = Math.max(foot, restY);
        }
        // Compare the rest foot, transformed outline and offsets in canvas coordinates.
        foot *= zoom;
        const lift = offset + (foot - high) * ground;
        return { left, right, low, high, lift, scaleX, scaleY, foot };
    }
    // Preserve the intended placement when a lean and a squash would exhaust the same margin.
    function overflow(test) {
        return squash < 0
            ? Math.max(test.high + test.lift, -test.low - test.lift) > LIMIT
            : Math.max(test.right + x, -test.left - x) > LIMIT;
    }
    let fit = bounds(1 + squash);
    if (squash !== 0 && overflow(fit)) {
        let safe = 1;
        let excess = 1 + squash;
        for (let i = 0; i < FIT_STEPS; i++) {
            const mid = (safe + excess) / 2;
            if (overflow(bounds(mid))) {
                excess = mid;
            }
            else {
                safe = mid;
            }
        }
        fit = bounds(safe);
    }
    // Translation alone cannot fit an oversized custom outline.
    const span = Math.max(fit.right - fit.left, fit.high - fit.low);
    if (span > 2 * LIMIT) {
        const shrink = (2 * LIMIT) / span;
        fit.left *= shrink;
        fit.right *= shrink;
        fit.low *= shrink;
        fit.high *= shrink;
        fit.scaleX *= shrink;
        fit.scaleY *= shrink;
        fit.lift = offset + (fit.foot - fit.high) * ground;
    }
    return {
        ...fit,
        roll,
        x: clamp(x, -LIMIT - fit.left, LIMIT - fit.right),
        y: clamp(fit.lift, -LIMIT - fit.low, LIMIT - fit.high),
    };
}
/** Height of the live loop's bottom relative to the resting foot, in body radii. */
function footOffset(shape, stance, lean) {
    const fit = fitBody(shape, stance, lean);
    return fit.y - shape.shiftY - (lean?.y ?? 0) + (fit.high - fit.foot);
}
function bodyMotion(shape, stance, lean) {
    const { x, y, scaleX, scaleY, roll } = fitBody(shape, stance, lean);
    return { x, y, scaleX, scaleY, roll };
}
export { bodyMotion, footOffset };
