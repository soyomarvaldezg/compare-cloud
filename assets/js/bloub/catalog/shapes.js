import { STANDARD_TRAVEL } from "../constants.js";
import { pathProfile } from "../geometry/profiles.js";
import { fitShape } from "../geometry/shape.js";
import { SAMPLE_ANGLES } from "../geometry/silhouette.js";
import { checkDefinition } from "../validation.js";
import { DEFAULT_COLOR, resolveColor } from "./colors.js";
import { contours } from "./contours.js";
import { createLookup } from "./lookup.js";
/** Body shape when none is selected. */
const DEFAULT_SHAPE = "circle";
function presetShape(id, color, faceY = 0, travel = STANDARD_TRAVEL) {
    let profile;
    function geometry() {
        if (!profile) {
            // Frames and catalog consumers share these samples across all avatars.
            profile = pathProfile(contours[id], id === "circle");
            Object.freeze(profile.radii);
            Object.freeze(profile.safeRadii);
        }
        return profile;
    }
    return Object.freeze({
        id,
        color,
        faceY,
        travel: Object.freeze(travel),
        zoom: 1,
        shiftY: 0,
        get radii() {
            return geometry().radii;
        },
        get safeRadii() {
            return geometry().safeRadii;
        },
    });
}
/** Built-in shapes. Each outline is sampled on first use. */
const SHAPES = [
    presetShape("circle", DEFAULT_COLOR),
    presetShape("triangle", "orange", 0.09, [0.51, 0.51]),
    presetShape("diamond", "green", 0, [0.64, 0.57]),
    presetShape("squircle", "purple"),
    presetShape("capsule", "pink", 0, [0.74, 0.52]),
    presetShape("hexagon", "turquoise"),
    presetShape("pebble", "brown"),
    presetShape("cloud", "blue", 0, [0.67, 0.61]),
    presetShape("droplet", "turquoise", 0.06, [0.57, 0.53]),
    presetShape("ghost", "purple", -0.05, [0.67, 0.64]),
    presetShape("spark", "red", 0, [0.45, 0.41]),
    presetShape("pentagon", "pink", 0.04, [0.69, 0.63]),
    presetShape("octopus", "orange", -0.06, [0.61, 0.62]),
    presetShape("flower", "amber", 0.01, [0.4, 0.35]),
];
/** Resolve built-in IDs without sampling unused contours. */
const findShape = createLookup(SHAPES);
function defineShape(options) {
    checkDefinition(options, ["name", "radius", "radii", "color", "zoom", "shiftY", "faceY", "travel", "safeRadii"], "shape");
    const { radius, radii, zoom = 1, shiftY = 0, faceY = 0, travel = STANDARD_TRAVEL, safeRadii, color = DEFAULT_COLOR, } = options;
    if ((radius === undefined) === (radii === undefined) ||
        (radius !== undefined && typeof radius !== "function") ||
        (radii !== undefined && !Array.isArray(radii))) {
        throw new TypeError("Provide either radii or radius(angle)");
    }
    if (!resolveColor(color, "light")) {
        throw new TypeError("Invalid shape color");
    }
    const geometry = fitShape({
        radii: radius ? SAMPLE_ANGLES.map((angle) => radius(angle)) : radii,
        zoom,
        shiftY,
        faceY,
        travel,
        ...(safeRadii === undefined ? {} : { safeRadii }),
    });
    return Object.freeze({
        ...geometry,
        radii: Object.freeze([...geometry.radii]),
        safeRadii: Object.freeze([...geometry.safeRadii]),
        travel: Object.freeze([...geometry.travel]),
        color,
        name: options.name ?? "custom",
    });
}
function resolveShape(value) {
    const body = typeof value === "string" ? findShape(value) : value;
    if (!body || typeof body !== "object") {
        throw new TypeError("Invalid shape");
    }
    return { shape: fitShape(body), color: body.color ?? DEFAULT_COLOR };
}
export { SHAPES, DEFAULT_SHAPE, findShape, defineShape, resolveShape };
