import { EDGE_MARGIN_PIXELS, MAX_PATH_POINTS, RADIAL_SAMPLES, TAU } from "../../constants.js";
import { radians } from "../../math.js";
import { createProgram } from "../../webgl/program.js";
import { quadVertex } from "../../webgl/shaders/quad.vert.js";
import { placeOutline } from "../outline.js";
import { bodyFragment } from "./body.frag.js";
/** Fraction of the original shape inside the white border. */
const BODY_SCALE = 0.923;
/** Outline and printed eyes, in display RGB. */
const INK = [0.102, 0.073, 0.195];
/** Width of the white stock, fold depth and eye clearance in body radii. */
const PAPER = 0.103;
const DEPTH = 0.185;
const CLEARANCE = 0.09;
/** Crease normal in clockwise degrees, clear of the valleys between adjacent lobes. */
const ANGLE = radians(35);
const NX = Math.cos(ANGLE);
const NY = Math.sin(ANGLE);
/** Projection of each unit ray onto the crease normal. */
const PROJECTION = Float32Array.from({ length: RADIAL_SAMPLES }, (_, i) => Math.cos((i * TAU) / RADIAL_SAMPLES - ANGLE));
/** Flex in body radii and oscillation speed in radians per second. */
const FLEX = 0.012;
const FREQUENCY = 1.6;
/** Clockwise degrees, radial fractions, radii and pulse phases in radians. Count matches STAR_COUNT in body.frag.ts. */
const STARS = [
    [219, 0.713, 0.093, 0],
    [235, 0.759, 0.041, 1],
    [111, 0.7, 0.072, 2],
];
/** Reflect only the available corner. Keep the entire returned flap clear of both eye paths. */
function foldPlane(frame, clock) {
    const { radii } = frame.body;
    let reach = 0;
    let face = 0;
    for (let i = 0; i < RADIAL_SAMPLES; i++) {
        reach = Math.max(reach, radii[i] * PROJECTION[i]);
    }
    for (const eye of frame.eyes) {
        for (const point of eye.points) {
            face = Math.max(face, point.x * NX + point.y * NY);
        }
    }
    const edge = reach + PAPER;
    const depth = DEPTH + FLEX * Math.sin(clock * FREQUENCY + frame.transform.roll);
    const crease = Math.max(edge - depth, (edge + face + CLEARANCE) / 2);
    return [NX, NY, crease, PAPER];
}
function createSticker(gl, primitives) {
    const body = createProgram(gl, quadVertex, bodyFragment);
    const stars = new Float32Array(STARS.length * 4);
    // Pair the left and right points in each vec4 to fit beside the radial profile.
    const paths = new Float32Array(MAX_PATH_POINTS * 4);
    function placeEyes(eyes) {
        body.set("uCounts", eyes[0]?.points.length ?? 0, eyes[1]?.points.length ?? 0);
        if (!eyes.length) {
            return;
        }
        for (const [side, eye] of eyes.entries()) {
            let extent = 0;
            for (let i = 0; i < eye.points.length; i++) {
                const { x, y } = eye.points[i];
                const offset = 4 * i + 2 * side;
                paths[offset] = x;
                paths[offset + 1] = y;
                extent = Math.max(extent, (x - eye.x) ** 2 + (y - eye.y) ** 2);
            }
            body.set(`uEyes[${side}]`, eye.x, eye.y, Math.sqrt(extent));
        }
        body.setArray("uPaths", paths, 4);
    }
    function drawBody(frame, colors, pixel, input) {
        const { pose, localPixel } = placeOutline(primitives, body, frame, colors.body, pixel, BODY_SCALE);
        const { clock } = input;
        body.set("uInk", ...INK);
        body.set("uFold", ...foldPlane(frame, clock));
        body.set("uLight", clock, pose.roll);
        placeEyes(frame.eyes);
        for (const [i, [degrees, fraction, radius, phase]] of STARS.entries()) {
            const angle = radians(degrees);
            const r = fraction * frame.body.radii[Math.round((angle / TAU) * RADIAL_SAMPLES)];
            const x = Math.cos(angle) * r;
            const y = Math.sin(angle) * r;
            stars.set([x, y, radius, phase], i * 4);
        }
        body.setArray("uStars", stars, 4);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (frame.eyes.length) {
            primitives.place(primitives.path, pose, pixel);
            for (const eye of frame.eyes) {
                primitives.drawPath(eye.points, INK, EDGE_MARGIN_PIXELS * localPixel);
            }
        }
    }
    return { drawBody, dispose: body.dispose };
}
export { createSticker };
