import { checkFields } from "../validation.js";
import { factoryOf } from "./custom.js";
import { createFlat } from "./flat/index.js";
/** Default finish for avatars without a material selection. */
const DEFAULT_MATERIAL = "flat";
/** Reusable settings for the default finish. */
const FLAT = { type: DEFAULT_MATERIAL };
/** Stable settings let the player skip unchanged frames. Pointer contact defaults to off. */
const PRESETS = {
    flat: FLAT,
    plush: { type: "plush", brush: false },
    sticker: { type: "sticker" },
    matrix: { type: "matrix" },
};
/** Plush finish with combing and pressing enabled. */
const INTERACTIVE_PLUSH = { type: "plush", brush: true };
/** Only optional finishes need a separate download. */
const LOADERS = {
    plush: () => import("./plush/index.js").then((module) => module.createPlush),
    sticker: () => import("./sticker/index.js").then((module) => module.createSticker),
    matrix: () => import("./matrix/index.js").then((module) => module.createMatrix),
};
/** Reuse loaded code synchronously. GPU resources remain local to the device. */
const factories = new Map();
function resolveMaterial(value) {
    if (typeof value === "string") {
        return Object.hasOwn(PRESETS, value) ? PRESETS[value] : undefined;
    }
    if (value?.type === "custom" && typeof factoryOf(value) === "function") {
        return value;
    }
    if (value?.type === "plush") {
        checkFields(value, ["type", "brush"], "plush");
        if (value.brush !== undefined && typeof value.brush !== "boolean") {
            throw new TypeError("Expected a boolean for plush.brush");
        }
        return value.brush ? INTERACTIVE_PLUSH : PRESETS.plush;
    }
    return undefined;
}
/** The player only needs to know whether to track surface contact. */
function usesContact(settings) {
    if (settings.type === "custom") {
        return settings.contact;
    }
    return settings.type === "plush" && settings.brush;
}
function loadMaterial(settings) {
    if (settings.type === "custom") {
        return factoryOf(settings);
    }
    const { type } = settings;
    if (type === "flat") {
        return createFlat;
    }
    return (factories.get(type) ??
        LOADERS[type]().then((factory) => {
            factories.set(type, factory);
            return factory;
        }));
}
function sameMaterial(a, b) {
    if (a === b) {
        return true;
    }
    if (a.type !== "custom" || b.type !== "custom" || factoryOf(a) !== factoryOf(b)) {
        return false;
    }
    const left = a.options;
    const right = b.options;
    return Object.keys(left).every((key) => Object.is(Reflect.get(left, key), Reflect.get(right, key)));
}
export { sameMaterial, DEFAULT_MATERIAL, FLAT, loadMaterial, resolveMaterial, usesContact };
