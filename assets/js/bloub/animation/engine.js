import { DEFAULT_EXPRESSION, findExpression, resolveExpression } from "../catalog/expressions.js";
import { DEFAULT_SHAPE, findShape } from "../catalog/shapes.js";
import { fitShape } from "../geometry/shape.js";
import { NATURAL_LOOK } from "../states/gaze.js";
import { DEFAULT_STATE, resolveAction, resolveState } from "../states/index.js";
import { checkFields, checkNumber } from "../validation.js";
import { createPlaybackEngine } from "./playback.js";
function checkFace(face) {
    if (typeof face !== "object" || !resolveExpression(face)) {
        throw new TypeError("Expected a face with gaze, gap and two eyes");
    }
    return face;
}
function createEngine(options = {}) {
    checkFields(options, ["state", "face", "shape", "now"], "engine");
    const { state = DEFAULT_STATE, shape = findShape(DEFAULT_SHAPE), face = findExpression(DEFAULT_EXPRESSION), now = 0, } = options;
    let sampledAt = checkNumber(now, "time");
    const engine = createPlaybackEngine({
        state: resolveState(state),
        face: checkFace(face),
        shape: fitShape(shape),
        now,
    });
    // A headless clock keeps its last input until the next setLevel call.
    let level;
    return {
        setState: (value, time) => engine.setState(resolveState(value), checkNumber(time, "time"), level),
        play(id, time, direction) {
            engine.play(resolveAction(id, direction), checkNumber(time, "time"), direction);
        },
        setShape: (value, time) => engine.setShape(fitShape(value), checkNumber(time, "time")),
        setFace: (value, time) => engine.setFace(checkFace(value), checkNumber(time, "time")),
        setLook(fields = {}) {
            checkFields(fields, Object.keys(NATURAL_LOOK), "look");
            const look = { ...NATURAL_LOOK, ...fields };
            checkNumber(look.yaw, "yaw");
            checkNumber(look.pitch, "pitch");
            checkNumber(look.spin, "spin");
            checkNumber(look.mix, "mix", 0, 1);
            checkNumber(look.wander, "wander", 0, 1);
            checkNumber(look.blink, "blink", 0, 1);
            engine.setLook(look);
        },
        setLevel(value, time = sampledAt) {
            if (value !== undefined) {
                checkNumber(value, "level", 0, 1);
            }
            engine.setLevel(value, checkNumber(time, "time"));
            level = value;
        },
        sample(time, size) {
            if (size !== undefined) {
                checkNumber(size, "size", Number.MIN_VALUE);
            }
            sampledAt = checkNumber(time, "time");
            return engine.sample(time, size);
        },
    };
}
export { createEngine };
