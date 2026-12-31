import { resolveColor, sameColors } from "../catalog/colors.js";
import { DEFAULT_EXPRESSION, expressionView, resolveExpression, sameExpression, sameGaze, } from "../catalog/expressions.js";
import { DEFAULT_SHAPE, resolveShape } from "../catalog/shapes.js";
import { DEFAULT_MATERIAL, resolveMaterial, sameMaterial } from "../materials/index.js";
import { DEFAULT_STATE, resolveState } from "../states/index.js";
import { checkFields, checkNumber } from "../validation.js";
import { resolveSpeech } from "./speech.js";
/** Keep the runtime allowlist exhaustive as public options change. */
const FIELDS = Object.keys({
    state: true,
    shape: true,
    expression: true,
    view: true,
    theme: true,
    color: true,
    material: true,
    size: true,
    paused: true,
    follow: true,
    level: true,
    speech: true,
    onMaterialError: true,
    onRenderStatus: true,
});
/** Default canvas side in CSS pixels. */
const DEFAULT_SIZE = 320;
function resolveScene(options, previous) {
    const { state = DEFAULT_STATE, shape = DEFAULT_SHAPE, expression = DEFAULT_EXPRESSION, material = DEFAULT_MATERIAL, theme = "light", color, size = DEFAULT_SIZE, paused = false, follow = false, view = "auto", } = options;
    if (theme !== "light" && theme !== "dark") {
        throw new TypeError("Expected a light or dark theme");
    }
    if (typeof paused !== "boolean" || typeof follow !== "boolean") {
        throw new TypeError("Expected boolean paused and follow options");
    }
    checkNumber(size, "size", Number.MIN_VALUE);
    const body = resolveShape(shape);
    const rest = resolveExpression(expression);
    const finish = resolveMaterial(material);
    if (!rest) {
        throw new TypeError("Invalid expression");
    }
    if (!finish) {
        throw new TypeError("Invalid material");
    }
    const colors = resolveColor(color === undefined ? body.color : color, theme);
    if (!colors) {
        throw new TypeError("Invalid color");
    }
    const face = expressionView(rest, view);
    const sameFace = previous && sameGaze(previous.face.gaze, face.gaze) && sameExpression(previous.face, face);
    return {
        state: resolveState(state),
        shape: body.shape,
        face: sameFace ? previous.face : face,
        material: previous && sameMaterial(previous.material, finish) ? previous.material : finish,
        colors: previous && sameColors(previous.colors, colors) ? previous.colors : colors,
        size,
        paused,
        follow,
    };
}
function resolveOptions(options, previous) {
    checkFields(options, FIELDS, "avatar");
    const { level, speech, onRenderStatus, onMaterialError } = options;
    if (onRenderStatus !== undefined && typeof onRenderStatus !== "function") {
        throw new TypeError("Expected an onRenderStatus function");
    }
    if (onMaterialError !== undefined && typeof onMaterialError !== "function") {
        throw new TypeError("Expected an onMaterialError function");
    }
    if (level !== undefined) {
        checkNumber(level, "level", 0, 1);
    }
    return {
        scene: resolveScene(options, previous?.scene),
        level,
        speech: speech === undefined ? undefined : resolveSpeech(speech, previous?.speech),
        onRenderStatus,
        onMaterialError,
    };
}
/** A held frame ignores changes to audio, pointer tracking and listeners. */
function sameHeldFrame(a, b) {
    return (a.paused &&
        b.paused &&
        a.state === b.state &&
        a.face === b.face &&
        a.shape === b.shape &&
        a.colors === b.colors &&
        a.material === b.material &&
        a.size === b.size);
}
export { DEFAULT_SIZE, resolveOptions, sameHeldFrame };
