import { patchEye, patchGaze, validEye, validGaze } from "../catalog/expressions.js";
import { MAX_EYE_GAP } from "../constants.js";
import { blendEyes } from "../geometry/face.js";
import { checkDefinition, checkFields, checkNumber } from "../validation.js";
import { createClip } from "./define.js";
/** Opaque clip identity, independent of labels or preset names. */
const CLIP = Symbol("clip");
/** Default transition times in seconds. */
const ENTER = 0.3;
const HANDOFF = 0.2;
function clipOf(value, kind) {
    return value?.kind === kind ? value[CLIP] : undefined;
}
function eyeIndex(side) {
    if (side === "both") {
        return -1;
    }
    if (side === "left") {
        return 0;
    }
    if (side === "right") {
        return 1;
    }
    throw new TypeError("Invalid eye side");
}
function weight(n) {
    return checkNumber(n, "weight", 0, 1);
}
function checkMovement(fields) {
    checkFields(fields, ["x", "y", "turn", "squash", "scale", "ground"], "movement");
    const { squash = 0, scale = 1, ground = 0 } = fields;
    if (!Object.values(fields).every(Number.isFinite) ||
        squash <= -1 ||
        scale <= 0 ||
        ground < 0 ||
        ground > 1) {
        throw new RangeError("Invalid body movement in pose()");
    }
}
function source(duration, handler, extras) {
    checkNumber(duration, "duration", Number.MIN_VALUE);
    if (typeof handler !== "function") {
        throw new TypeError("Expected pose(progress, p)");
    }
    function pose(progress, frame) {
        let movement;
        const tools = {
            ...extras(frame),
            level: frame.level,
            input: frame.input,
            wave: frame.wave,
            bump: frame.bump,
            get gaze() {
                return frame.gaze;
            },
            get eyes() {
                return frame.eyes;
            },
            get gap() {
                return frame.gap;
            },
            set gap(value) {
                frame.gap = checkNumber(value, "gap", Number.MIN_VALUE, MAX_EYE_GAP);
            },
            move(fields) {
                checkMovement(fields);
                movement = { ...movement, ...fields };
            },
            aim(target, amount = 1) {
                const { yaw, pitch, roll } = patchGaze(frame.gaze, target);
                frame.aim(yaw, pitch, weight(amount), roll);
            },
            eye(side, patch, amount = 1) {
                const which = eyeIndex(side);
                const t = weight(amount);
                frame.changeEyes((e, i) => which === -1 || which === i ? blendEyes(e, patchEye(e, patch), t) : e);
            },
            close(side, amount) {
                frame.shut(weight(amount), eyeIndex(side));
            },
        };
        handler(progress, tools);
        if (!validGaze(frame.gaze) || !frame.eyes.every(validEye)) {
            throw new RangeError("Invalid gaze or eye in pose()");
        }
        if (movement) {
            // An explicit ground target is independent of body takeover.
            frame.move(movement, 1);
        }
    }
    return { id: "custom", duration, pose };
}
function defineState(options) {
    checkDefinition(options, ["name", "duration", "enter", "posterAt", "follow", "allowActions", "pose"], "state");
    const base = source(options.duration, options.pose, (frame) => ({ blink: frame.scheduleBlink }));
    const { enter = ENTER, posterAt = 0, follow = false, allowActions = true } = options;
    if (typeof follow !== "boolean" || typeof allowActions !== "boolean") {
        throw new TypeError("Invalid state flags");
    }
    checkNumber(posterAt, "posterAt", 0, base.duration);
    if (posterAt === base.duration) {
        throw new RangeError("posterAt must be inside the loop");
    }
    const clip = createClip({
        ...base,
        morph: checkNumber(enter, "enter", 0),
        poster: posterAt / base.duration,
        follow,
        allowActions,
    });
    return Object.freeze({ kind: "state", name: options.name ?? "custom", [CLIP]: clip });
}
function defineAction(options) {
    checkDefinition(options, ["name", "duration", "handoff", "takeover", "direction", "protectBlink", "adapt", "pose"], "action");
    const base = source(options.duration, options.pose, (frame) => ({ direction: frame.direction }));
    const { handoff = HANDOFF, takeover = 0, direction = "same", adapt = false, protectBlink, } = options;
    if ((direction !== "same" && direction !== "opposite") || typeof adapt !== "boolean") {
        throw new TypeError("Invalid action flags");
    }
    if (protectBlink !== undefined) {
        checkFields(protectBlink, ["until", "tail"], "protectBlink");
        checkNumber(protectBlink.until, "until", 0, 1);
        if (protectBlink.tail !== undefined) {
            checkNumber(protectBlink.tail, "tail", 0);
        }
    }
    const clip = createClip({
        ...base,
        loop: false,
        poster: 0,
        morph: checkNumber(handoff, "handoff", 0),
        direction,
        adapt,
        takeover: checkNumber(takeover, "takeover", 0, 1),
        ...(protectBlink ? { protectBlink: { ...protectBlink } } : {}),
    });
    return Object.freeze({ kind: "action", name: options.name ?? "custom", [CLIP]: clip });
}
export { defineState, defineAction, clipOf };
