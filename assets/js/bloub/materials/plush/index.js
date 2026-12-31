import { RADIAL_SAMPLES, VIEW_EXTENT } from "../../constants.js";
import { clamp, sizeWeight } from "../../math.js";
import { quadVertex } from "../../webgl/shaders/quad.vert.js";
import { createBrushes } from "./brush.js";
import { createCoat } from "./cache.js";
import { RESOLUTION } from "./constants.js";
import { createProfile } from "./profile.js";
import { createResources } from "./resources.js";
import { coatFragment } from "./shaders/coat.frag.js";
import { eyeFragment } from "./shaders/eyes.frag.js";
import { liveFragment } from "./shaders/guard.frag.js";
import { liveVertex } from "./shaders/guard.vert.js";
import { quad } from "./shaders/quad.vert.js";
/** Contact shadow padding in body radii. Covers CONTACT_WIDTH.y in shaders/eyes.frag.ts. */
const EYE_PADDING = 0.08;
/** Keep room for the fringe inside the original avatar framing, in radii. */
const BODY_SCALE = 0.905;
/** Floor clearance in scaled body radii and peak shadow opacity. */
const FLOOR_CLEARANCE = 0.165;
const SHADOW_OPACITY = 0.43;
/** Ignore projection roundoff on flat eyelids, in reference radii. */
const MIN_RISE = 1e-6;
/** Reference sizes for short and long fur, in projected CSS pixels. */
const SHORT_SIZE = 220;
const LONG_SIZE = 560;
/** Fraction of the reference look at either anchor, dimensionless. */
const REFERENCE_WEIGHT = 0.9;
/** Midpoint in CSS pixels and dimensionless slope of the log-logistic blend. */
const MID_SIZE = Math.sqrt(SHORT_SIZE * LONG_SIZE);
const SLOPE = (2 * Math.log(REFERENCE_WEIGHT / (1 - REFERENCE_WEIGHT))) / Math.log(LONG_SIZE / SHORT_SIZE);
/** Invert the fitted projection so each felt pattern moves with its own eye. */
function placeFelt(program, eye, index) {
    const { x, y, width, height, matrix, points } = eye;
    const [a, b, c, d] = matrix;
    const det = a * d - b * c;
    const inv = Math.abs(det) > Number.EPSILON ? 1 / det : 0;
    program.set("uFeltBasis", d * inv, -b * inv, -c * inv, a * inv);
    program.set("uFeltPose", x, y, width, height);
    program.setInt("uEyeIndex", index);
    // The first and opposite anchors in eye.ts straddle the crown of a curved lid.
    // Recover its fitted rise so the texture bends with the actual outline.
    const top = points[0];
    const bottom = points[Math.floor(points.length / 2)];
    const rise = ((top.x + bottom.x - 2 * x) * b - (top.y + bottom.y - 2 * y) * a) * inv;
    const half = (width - height) / 2;
    const curved = half > 0 && Math.abs(rise) > MIN_RISE;
    const angle = curved ? 2 * Math.atan(rise / half) : 0;
    const curvature = curved ? (2 * rise) / (half * half + rise * rise) : 0;
    program.set("uFeltArc", rise / 2, half, curvature, angle);
}
/** Cloud Plush uses one set of programs per device, with independent interaction per player. */
function createPlush(gl, primitives) {
    const resources = createResources(gl);
    try {
        return setup(gl, primitives, resources);
    }
    catch (error) {
        resources.dispose();
        throw error;
    }
}
function setup(gl, primitives, resources) {
    const felt = resources.program(quadVertex, eyeFragment);
    const shade = resources.program(quad, coatFragment);
    const live = resources.program(liveVertex, liveFragment);
    const profile = resources.texture(RADIAL_SAMPLES, 1, gl.RGBA32F);
    const field = resources.texture(RESOLUTION, RESOLUTION, gl.RGBA8);
    const coat = createCoat(gl, primitives, resources);
    const uploadProfile = createProfile(gl);
    const sampleBrush = createBrushes();
    function bind(unit, texture) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
    }
    function drawEyes(frame, colors, pixel, compact) {
        const { transform, eyes } = frame;
        if (!eyes.length) {
            return;
        }
        const pad = Math.max(EYE_PADDING, (2 * pixel) / Math.min(transform.scaleX, transform.scaleY));
        primitives.place(felt, transform, pixel);
        felt.set("uCompact", compact);
        for (const [index, eye] of eyes.entries()) {
            primitives.uploadPath(felt, eye.points, pad);
            placeFelt(felt, eye, index);
            felt.set("tint", ...colors.eyes);
            gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
    }
    function drawBody(frame, colors, pixel, input) {
        const { clock } = input;
        const { transform } = frame;
        const scale = Math.sqrt(transform.scaleX * transform.scaleY);
        const pixels = (VIEW_EXTENT * scale) / pixel;
        const sx = transform.scaleX * BODY_SCALE;
        const sy = transform.scaleY * BODY_SCALE;
        const localPixel = pixel / Math.min(sx, sy);
        const brush = sampleBrush(input, transform);
        const compact = sizeWeight(input.size * scale, MID_SIZE, SLOPE);
        bind(0, coat.texture);
        bind(1, profile);
        const floor = uploadProfile(frame.body.radii, transform);
        bind(2, field);
        if (brush.field) {
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, RESOLUTION, RESOLUTION, gl.RGBA, gl.UNSIGNED_BYTE, brush.field);
        }
        function setPose(program) {
            program.use();
            program.setInt("uProfile", 1);
            program.setInt("uField", 2);
            program.setInt("uContact", brush.field ? 1 : 0);
            program.set("uScreen", (gl.drawingBufferWidth * pixel) / 2, (-gl.drawingBufferHeight * pixel) / 2);
            program.set("uScene", transform.x, transform.y, sx, sy);
            program.set("uTurn", Math.cos(transform.roll), Math.sin(transform.roll));
            program.set("uTime", clock);
            program.set("uDrift", ...brush.drift);
            program.set("uPixel", localPixel);
            program.set("uCompact", compact);
            program.set("uColor", ...colors.body);
        }
        setPose(shade);
        shade.setInt("uCoat", 0);
        shade.set("uShadow", transform.x, transform.y + floor * BODY_SCALE + FLOOR_CLEARANCE * sy, sx, SHADOW_OPACITY * (1 - compact) * clamp(sy));
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        setPose(live);
        coat.drawGuards(live, pixels, compact);
        gl.activeTexture(gl.TEXTURE0);
        primitives.bind();
        drawEyes(frame, colors, pixel, compact);
    }
    return { drawBody, dispose: resources.dispose };
}
export { createPlush };
