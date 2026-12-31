import { createLookup } from "../catalog/lookup.js";
import { clipOf } from "./author.js";
import { glance } from "./glance.js";
import { hop } from "./hop.js";
import { idle } from "./idle.js";
import { laugh } from "./laugh.js";
import { listen } from "./listen.js";
import { nod } from "./nod.js";
import { peek } from "./peek.js";
import { shake } from "./shake.js";
import { sleep } from "./sleep.js";
import { speak } from "./speak.js";
import { startle } from "./startle.js";
import { stretch } from "./stretch.js";
import { think } from "./think.js";
import { tilt } from "./tilt.js";
import { wink } from "./wink.js";
import { work } from "./work.js";
/** Continuous behaviors are selected by state. One-shots run only on an explicit trigger. */
const behaviors = [idle, listen, think, work, speak, sleep];
const gestures = [nod, shake, tilt, glance, startle, hop, laugh, wink, peek, stretch];
/** Public timing metadata. The engine owns the clip callbacks and transition policy. */
const STATES = Object.freeze(behaviors.map(({ id, duration, posterFor, follow }) => Object.freeze({ id, duration, poster: posterFor(), follow })));
/** Action duration depends on the expression at the start of each gesture. */
const ACTIONS = Object.freeze(gestures.map(({ id, duration, posterFor, durationFor }) => Object.freeze({ id, duration, posterFor, durationFor })));
/** Default continuous behavior. */
const DEFAULT_STATE = "idle";
/** Index private clips by their built-in IDs. */
const findAction = createLookup(gestures);
const findState = createLookup(behaviors);
function resolveState(value) {
    const clip = typeof value === "string" ? findState(value) : clipOf(value, "state");
    if (!clip) {
        throw new TypeError("Expected a behavior or built-in state ID");
    }
    return clip;
}
function resolveAction(value, direction) {
    if (direction !== undefined && direction !== "left" && direction !== "right") {
        throw new TypeError("Expected left or right");
    }
    const clip = typeof value === "string" ? findAction(value) : clipOf(value, "action");
    if (!clip) {
        throw new TypeError("Expected a gesture or built-in action ID");
    }
    return clip;
}
export { STATES, ACTIONS, DEFAULT_STATE, resolveState, resolveAction };
