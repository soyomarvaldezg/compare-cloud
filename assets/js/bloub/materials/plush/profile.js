import { RADIAL_SAMPLES, TAU } from "../../constants.js";
/** Radians between consecutive outline samples. */
const STEP = TAU / RADIAL_SAMPLES;
/** Half-width of each circular smoothing pass, in angular samples. */
const SPAN = 10;
/** Number of radii in one sliding window. */
const WINDOW = 2 * SPAN + 1;
/** Concave curvature at half occlusion, in inverse reference radii. */
const HALF_OCCLUSION_CURVATURE = 4;
/** Unit directions for projecting the rotating silhouette onto the floor. */
const X = Float32Array.from({ length: RADIAL_SAMPLES }, (_, i) => Math.cos(i * STEP));
const Y = Float32Array.from({ length: RADIAL_SAMPLES }, (_, i) => Math.sin(i * STEP));
function wrap(i) {
    return (i + RADIAL_SAMPLES) % RADIAL_SAMPLES;
}
/** A periodic sliding window keeps animated profiles linear in the sample count. */
function smooth(input, output) {
    let sum = 0;
    for (let i = -SPAN; i <= SPAN; i++) {
        sum += input[wrap(i)];
    }
    for (let i = 0; i < RADIAL_SAMPLES; i++) {
        output[i] = sum / WINDOW;
        sum += input[wrap(i + SPAN + 1)] - input[wrap(i - SPAN)];
    }
}
/** Keep the exact silhouette for coverage. Differentiate only the soft surface beneath it. */
function packProfile(radii, surface, samples) {
    for (let i = 0; i < RADIAL_SAMPLES; i++) {
        const r = surface[i];
        const left = surface[wrap(i - 1)];
        const right = surface[wrap(i + 1)];
        const slope = (right - left) / (2 * STEP);
        const second = (right + left - 2 * r) / (STEP * STEP);
        // Signed curvature of a polar curve, positive here only on inward bends.
        const speed2 = r * r + slope * slope;
        const hollow = Math.max(0, r * second - speed2 - slope * slope);
        samples[4 * i] = radii[i];
        samples[4 * i + 1] = slope;
        samples[4 * i + 2] = r;
        samples[4 * i + 3] =
            hollow > 0 ? hollow / (hollow + HALF_OCCLUSION_CURVATURE * speed2 * Math.sqrt(speed2)) : 0;
    }
}
/** The input radii are immutable. A new pose can rotate the same profile without uploading it. */
function createProfile(gl) {
    const samples = new Float32Array(RADIAL_SAMPLES * 4);
    const surface = new Float64Array(RADIAL_SAMPLES);
    const scratch = new Float64Array(RADIAL_SAMPLES);
    let previous;
    return function upload(radii, transform) {
        if (previous !== radii) {
            // Three box filters approximate a Gaussian without a wide convolution per sample.
            smooth(radii, surface);
            smooth(surface, scratch);
            smooth(scratch, surface);
            packProfile(radii, surface, samples);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, RADIAL_SAMPLES, 1, gl.RGBA, gl.FLOAT, samples);
            previous = radii;
        }
        const dx = Math.sin(transform.roll) * transform.scaleX;
        const dy = Math.cos(transform.roll) * transform.scaleY;
        let floor = 0;
        for (let i = 0; i < RADIAL_SAMPLES; i++) {
            floor = Math.max(floor, radii[i] * (X[i] * dx + Y[i] * dy));
        }
        return floor;
    };
}
export { createProfile };
