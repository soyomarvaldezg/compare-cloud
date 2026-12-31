import { RADIAL_SAMPLES, TAU } from "../constants.js";
import { lerp, wrap } from "../math.js";
/** Body sample angles in radians, clockwise from the positive x-axis. */
const SAMPLE_ANGLES = Array.from({ length: RADIAL_SAMPLES }, (_, i) => (i / RADIAL_SAMPLES) * TAU);
/** Interpolate the radius between the two nearest samples. */
function radiusAt(radii, angle) {
    const position = wrap(angle / TAU) * radii.length;
    const index = Math.floor(position);
    const from = radii[index % radii.length];
    const to = radii[(index + 1) % radii.length];
    return lerp(from, to, position - index);
}
function blendRadii(from, to, t) {
    if (from === to || t === 0) {
        return from;
    }
    if (t === 1) {
        return to;
    }
    return to.map((radius, i) => lerp(from[i], radius, t));
}
export { SAMPLE_ANGLES, radiusAt, blendRadii };
