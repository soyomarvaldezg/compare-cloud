import { STANDARD_TRAVEL } from "../constants.js";
import { lerp } from "../math.js";
import { radialProfile } from "./profiles.js";
import { blendRadii } from "./silhouette.js";
/** Normalize each immutable shape only once, including fully sampled presets. */
const fittedShapes = new WeakMap();
/** Share one read-only outline per cached shape without exposing the fitting buffers. */
const outlines = new WeakMap();
function frameRadii(shape) {
    return outlines.get(shape) ?? shape.radii;
}
function validateRadii(name, values) {
    if (!Array.isArray(values)) {
        throw new TypeError("Expected an array for " + name);
    }
    if (values.length === 0) {
        throw new RangeError(`${name} must contain at least one radius`);
    }
    for (const value of values) {
        if (!Number.isFinite(value) || value < 0) {
            throw new RangeError(`${name} must contain finite, nonnegative radii`);
        }
    }
}
function fitShape(shape) {
    const cached = fittedShapes.get(shape);
    if (cached) {
        return cached;
    }
    const { radii, safeRadii, zoom, shiftY, faceY = 0, travel = STANDARD_TRAVEL } = shape;
    validateRadii("radii", radii);
    if (safeRadii !== undefined) {
        validateRadii("safeRadii", safeRadii);
    }
    if (!Array.isArray(travel) || travel.length !== 2) {
        throw new TypeError("Expected a travel pair");
    }
    if (![zoom, shiftY, faceY, travel[0], travel[1]].every(Number.isFinite)) {
        throw new RangeError("Shape zoom, shiftY, faceY and travel must be finite");
    }
    if (zoom <= 0) {
        throw new RangeError("Shape must have positive zoom");
    }
    const fitted = { ...radialProfile(radii, safeRadii), zoom, shiftY, faceY, travel };
    const outline = radii.length === fitted.radii.length && Object.isFrozen(radii)
        ? radii
        : Object.freeze([...fitted.radii]);
    outlines.set(fitted, outline);
    fittedShapes.set(shape, fitted);
    return fitted;
}
function blendShapes(from, to, t) {
    if (from === to || t === 0) {
        // An interrupted transition can retain an intermediate blend as its starting shape.
        if (!outlines.has(from)) {
            outlines.set(from, Object.freeze([...from.radii]));
        }
        return from;
    }
    if (t === 1) {
        return to;
    }
    return {
        radii: blendRadii(from.radii, to.radii, t),
        safeRadii: blendRadii(from.safeRadii, to.safeRadii, t),
        faceY: lerp(from.faceY, to.faceY, t),
        travel: [lerp(from.travel[0], to.travel[0], t), lerp(from.travel[1], to.travel[1], t)],
        zoom: lerp(from.zoom, to.zoom, t),
        shiftY: lerp(from.shiftY, to.shiftY, t),
    };
}
export { fitShape, blendShapes, frameRadii };
