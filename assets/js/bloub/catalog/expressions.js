import { MAX_EYE_GAP } from "../constants.js";
import { createFace, eye, eyePair, opticalFace } from "../geometry/face.js";
import { checkDefinition, checkFields, checkNumber } from "../validation.js";
import { createLookup } from "./lookup.js";
/** Eye properties accepted by patches and compared when updating the resting face. */
const EYE_FIELDS = ["width", "height", "tilt", "open", "bend", "dy", "oval"];
/** Resting gaze in degrees, center spacing and eye dimensions in reference radii. */
const expressions = [
    { id: "natural", ...createFace([12, 8, -4], 0.535, eyePair(0.216, 0.453)) },
    { id: "focus", ...createFace([0, -5, 0], 0.45, eyePair(0.245, 0.218, 0, 0, 0.005, 0.84)) },
    {
        id: "curious",
        ...createFace([11, 11, -7], 0.605, [
            eye(0.366, 0.51, 0, 0, 0, 0.66),
            eye(0.195, 0.245, 0, 0, -0.055, 0.78),
        ]),
    },
    {
        id: "unsure",
        ...createFace([-5, 0, 3], 0.584, [
            eye(0.397, 0.142, -18, 0, -0.109),
            eye(0.244, 0.382, 0, 0, 0.058, 0.25),
        ]),
    },
    { id: "smile", ...createFace([0, 3, 0], 0.674, eyePair(0.478, 0.134, 0, 0.108, -0.072)) },
    { id: "surprise", ...createFace([0, 3, 0], 0.762, eyePair(0.422, 0.422, 0, 0, 0.04, 1)) },
    { id: "concern", ...createFace([0, -12, 0], 0.588, eyePair(0.42, 0.15, -34, -0.022, 0.06)) },
    { id: "firm", ...createFace([0, 1, 0], 0.732, eyePair(0.422, 0.16, 33, 0, 0.03)) },
    { id: "drowsy", ...createFace([-5, -10, 5], 0.644, eyePair(0.42, 0.144, 0, -0.05, 0.115)) },
];
/** Fixed camera angles in degrees, shared by every expression using the same view. */
const views = {
    center: Object.freeze({ yaw: 0, pitch: 0, roll: 0 }),
    up: Object.freeze({ yaw: 28.49, pitch: 28.62, roll: -13 }),
    side: Object.freeze({ yaw: -30, pitch: 3, roll: 4 }),
};
/** Resting faces before view and size adjustments. */
const EXPRESSIONS = Object.freeze(expressions.map(freezeExpression));
/** Resting expression when none is selected. */
const DEFAULT_EXPRESSION = "natural";
/** Resolve a built-in expression by its catalog ID. */
const findExpression = createLookup(EXPRESSIONS);
/** Keep the style across view changes without treating a user-provided name as a preset. */
const STYLE = Symbol("expression");
/** Freeze only geometry created for a preset or a new custom definition. */
function freezeExpression(expression) {
    Object.freeze(expression.gaze);
    Object.freeze(expression.eyes[0]);
    Object.freeze(expression.eyes[1]);
    Object.freeze(expression.eyes);
    return Object.freeze(expression);
}
function styleOf(face) {
    return STYLE in face ? face[STYLE] : undefined;
}
function presetOf(face) {
    const preset = "id" in face && typeof face.id === "string" ? findExpression(face.id) : undefined;
    return preset?.id ?? DEFAULT_EXPRESSION;
}
function sameGaze(a, b) {
    return a === b || (a.yaw === b.yaw && a.pitch === b.pitch && a.roll === b.roll);
}
function sameEye(a, b) {
    return a === b || EYE_FIELDS.every((key) => a[key] === b[key]);
}
/** A new view can supply fresh eye objects even when only the gaze changed. */
function sameExpression(a, b) {
    if (a === b) {
        return true;
    }
    const first = styleOf(a);
    const second = styleOf(b);
    return (a.gap === b.gap &&
        sameEye(a.eyes[0], b.eyes[0]) &&
        sameEye(a.eyes[1], b.eyes[1]) &&
        (first?.preset ?? presetOf(a)) === (second?.preset ?? presetOf(b)) &&
        first?.blink === second?.blink &&
        first?.amplitude === second?.amplitude &&
        first?.durationScale === second?.durationScale);
}
function validEye(e) {
    return (!!e &&
        Number.isFinite(e.width) &&
        e.width > 0 &&
        Number.isFinite(e.height) &&
        e.height > 0 &&
        Number.isFinite(e.open) &&
        e.open >= 0 &&
        e.open <= 1 &&
        Number.isFinite(e.tilt) &&
        (e.bend === undefined || Number.isFinite(e.bend)) &&
        (e.dy === undefined || Number.isFinite(e.dy)) &&
        (e.oval === undefined || (Number.isFinite(e.oval) && e.oval >= 0 && e.oval <= 1)));
}
function validGaze(g) {
    return !!g && Number.isFinite(g.yaw) && Number.isFinite(g.pitch) && Number.isFinite(g.roll);
}
/** Check the requested geometry before a blend or a later override can mask bad input. */
function patchEye(base, ...patches) {
    let result = base;
    for (const patch of patches) {
        checkFields(patch, EYE_FIELDS, "eye");
        result = { ...result, ...patch };
        if (!validEye(result)) {
            throw new RangeError("Invalid eye geometry");
        }
    }
    return result;
}
function patchGaze(base, patch) {
    checkFields(patch, ["yaw", "pitch", "roll"], "gaze");
    const result = { ...base, ...patch };
    if (!validGaze(result)) {
        throw new RangeError("Expected finite gaze angles");
    }
    return result;
}
function resolveExpression(value) {
    if (typeof value === "string") {
        return findExpression(value);
    }
    return value &&
        Number.isFinite(value.gap) &&
        value.gap > 0 &&
        value.gap <= MAX_EYE_GAP &&
        validGaze(value.gaze) &&
        Array.isArray(value.eyes) &&
        value.eyes.length === 2 &&
        validEye(value.eyes[0]) &&
        validEye(value.eyes[1])
        ? value
        : undefined;
}
function defineExpression(options) {
    checkDefinition(options, ["name", "from", "gap", "gaze", "both", "left", "right", "motion", "blink"], "expression");
    const { from = DEFAULT_EXPRESSION, motion = {}, gaze = {}, both = {}, left = {}, right = {}, } = options;
    const base = resolveExpression(from);
    if (!base) {
        throw new TypeError("Invalid expression.from");
    }
    checkFields(motion, ["durationScale", "amplitude"], "motion");
    if (motion.durationScale !== undefined) {
        checkNumber(motion.durationScale, "durationScale", Number.MIN_VALUE);
    }
    if (motion.amplitude !== undefined) {
        checkNumber(motion.amplitude, "amplitude", 0);
    }
    if (options.blink !== undefined && typeof options.blink !== "function") {
        throw new TypeError("Expected a blink function");
    }
    const inherited = styleOf(base);
    const style = {
        ...inherited,
        preset: inherited?.preset ?? presetOf(base),
        ...motion,
        blink: options.blink ?? inherited?.blink,
    };
    const direction = patchGaze(base.gaze, gaze);
    const eyes = [
        patchEye(base.eyes[0], both, left),
        patchEye(base.eyes[1], both, right),
    ];
    const gap = checkNumber(options.gap === undefined ? base.gap : options.gap, "gap", Number.MIN_VALUE, MAX_EYE_GAP);
    return freezeExpression({
        name: options.name ?? "custom",
        [STYLE]: Object.freeze(style),
        gaze: direction,
        gap,
        eyes,
    });
}
/** The player applies optical sizing after sampling the animated pose. */
function expressionView(expression, view) {
    if (view === "auto") {
        return expression;
    }
    if (typeof view === "string" && !Object.hasOwn(views, view)) {
        throw new TypeError("Invalid view");
    }
    const gaze = typeof view === "string" ? views[view] : patchGaze(expression.gaze, view);
    // A Face can expose its geometry through getters. Spread preserves style metadata.
    return { ...expression, gaze, gap: expression.gap, eyes: expression.eyes };
}
/** Resolve a resting expression for headless use at a fixed size. */
function expressionAt(expression, view, size) {
    checkNumber(size, "size", Number.MIN_VALUE);
    return opticalFace(expressionView(expression, view), size);
}
export { EXPRESSIONS, DEFAULT_EXPRESSION, findExpression, expressionAt, expressionView, defineExpression, resolveExpression, styleOf, presetOf, sameExpression, sameGaze, patchEye, patchGaze, validEye, validGaze, };
