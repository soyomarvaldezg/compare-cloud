import { APPEARANCE_DURATION } from "../constants.js";
import { ease, ramp } from "../math.js";
/** Repeated retargets need a nonzero initial velocity to follow a moving input. */
function appearanceWeight(now, start, redirected) {
    const end = start + APPEARANCE_DURATION;
    return redirected ? 1 - (1 - ramp(now, start, end)) ** 3 : ease(now, start, end);
}
function createTween(initial, blend) {
    let from = initial;
    let to = initial;
    let startedAt;
    let redirected = false;
    function moving(now) {
        return startedAt !== undefined && now < startedAt + APPEARANCE_DURATION;
    }
    function at(now) {
        if (startedAt === undefined || !moving(now)) {
            return to;
        }
        return blend(from, to, appearanceWeight(now, startedAt, redirected));
    }
    /** Omit time to apply a paused edit immediately. */
    function redirect(target, now) {
        if (target === to) {
            return;
        }
        from = now === undefined ? target : at(now);
        redirected = now !== undefined && moving(now);
        to = target;
        startedAt = now;
    }
    return { at, redirect };
}
export { appearanceWeight, createTween };
