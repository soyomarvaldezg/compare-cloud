import { clamp } from "../math.js";
import { sampleCubics } from "./curves.js";
/** Keep two local curves so asymmetric eyes can reuse both outlines. */
const OUTLINE_LIMIT = 2;
const outlines = [];
/** Minimum dimension difference, half-span and rise in body radii. */
const ROUND_EPSILON = 1e-5;
const MIN_SPAN = 1e-6;
const MIN_RISE = 1e-8;
/** Ellipse interpolation threshold and cap limits, unitless. */
const ELLIPSE_THRESHOLD = 0.999;
const MAX_RISE_RATIO = 0.91;
const CURVATURE_LIMIT = 2.15;
/** Samples per eye curve. All eight curves together must fit MAX_PATH_POINTS. */
const STEPS_PER_SEGMENT = 10;
/** Bézier handle length for a 90° arc of a unit circle. */
const QUARTER = (4 / 3) * Math.tan(Math.PI / 8);
/** Bézier handle length for a 45° arc of a unit circle. */
const EIGHTH = (4 / 3) * Math.tan(Math.PI / 16);
function ellipse(rx, ry) {
    function anchor(angle, handle) {
        return {
            x: rx * (Math.sin(angle) + handle * EIGHTH * Math.cos(angle)),
            y: ry * (-Math.cos(angle) + handle * EIGHTH * Math.sin(angle)),
        };
    }
    const controls = [anchor(0, 0)];
    for (let i = 0; i < 8; i++) {
        const start = (i * Math.PI) / 4;
        const end = start + Math.PI / 4;
        controls.push(anchor(start, 1), anchor(end, -1), anchor(end, 0));
    }
    return controls;
}
/** Trace the two offsets of a circular midline, with a round cap at each end. */
function eyeCurve({ width, height, bend = 0, oval = 0 }) {
    if (Math.abs(width - height) < ROUND_EPSILON || oval > ELLIPSE_THRESHOLD) {
        return ellipse(width / 2, height / 2);
    }
    const vertical = height > width;
    const length = Math.max(width, height);
    const radius = Math.min(width, height) / 2;
    const half = Math.max(MIN_SPAN, (length / 2 - radius) * (1 - oval));
    const stretch = length / (2 * (half + radius));
    // Flatten the bend as the eye opens vertically, before its inner edge could cross itself.
    const limit = vertical
        ? 0
        : Math.min(half * MAX_RISE_RATIO, half ** 2 / (CURVATURE_LIMIT * radius));
    const rise = clamp(bend, -limit, limit);
    const angle = 2 * Math.atan(rise / half);
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const handle = (4 / 3) * Math.tan(angle / 4);
    const mid = Math.abs(rise) < MIN_RISE ? half / 3 : (handle * (half ** 2 + rise ** 2)) / (2 * rise);
    const outer = mid + handle * radius;
    const inner = mid - handle * radius;
    // End-cap coordinates along the tangent and outward normal.
    function end(tangent, normal) {
        return {
            x: half + tangent * cos + normal * sin,
            y: rise / 2 + tangent * sin - normal * cos,
        };
    }
    const cap = radius * QUARTER;
    const right = [
        { x: 0, y: -rise / 2 - radius },
        { x: outer, y: -rise / 2 - radius },
        end(-outer, radius),
        end(0, radius),
        end(cap, radius),
        end(radius, cap),
        end(radius, 0),
        end(radius, -cap),
        end(cap, -radius),
        end(0, -radius),
        end(-inner, -radius),
        { x: inner, y: -rise / 2 + radius },
        { x: 0, y: -rise / 2 + radius },
    ];
    const left = right
        .slice(0, -1)
        .reverse()
        .map(({ x, y }) => ({ x: -x, y }));
    return [...right, ...left].map(({ x, y }) => vertical ? { x: -y, y: x * stretch } : { x: x * stretch, y });
}
/** Optical sizing creates new objects. Only the four curve parameters affect the outline. */
function eyeOutline(eye) {
    const { width, height, bend = 0, oval = 0 } = eye;
    for (const cached of outlines) {
        if (cached.width === width &&
            cached.height === height &&
            cached.bend === bend &&
            cached.oval === oval) {
            return cached.points;
        }
    }
    const points = sampleCubics(eyeCurve(eye), STEPS_PER_SEGMENT);
    if (outlines.length === OUTLINE_LIMIT) {
        outlines.shift();
    }
    outlines.push({ width, height, bend, oval, points });
    return points;
}
export { eyeOutline };
