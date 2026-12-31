import { ease } from "../math.js";
/** Filter rates in inverse seconds. Speaking follows syllables, listening follows phrases. */
const SPEAK_RATE = 26;
const DEFAULT_RATE = 11;
/** Maximum time in seconds to replace a running preview with live input. */
const HANDOFF = 0.75;
/** A single handoff per loop. Once live, missing samples target silence. */
function createEnvelope(origin, speaking, initial) {
    const rate = speaking ? SPEAK_RATE : DEFAULT_RATE;
    let liveAt = initial === undefined ? undefined : origin;
    let level = initial;
    let changedAt = origin;
    let first = 0;
    let second = 0;
    let third = 0;
    /** Exact response of three cascaded filters, independent of the rendering clock. */
    function integrate(now) {
        const target = level ?? 0;
        const t = rate * Math.max(0, now - changedAt);
        if (t === 0) {
            return [first, second, third];
        }
        const decay = Math.exp(-t);
        if (decay === 0) {
            return [target, target, target];
        }
        const a = first - target;
        const b = second - target;
        return [
            target + a * decay,
            target + (b + a * t) * decay,
            target + (third - target + (b + (a * t) / 2) * t) * decay,
        ];
    }
    function set(value, now) {
        if (value === level) {
            return;
        }
        if (value !== undefined) {
            liveAt ??= now;
        }
        [first, second, third] = integrate(now);
        if (value === undefined) {
            // Release from the visible level, even if the signal was still rising.
            first = third;
            second = third;
        }
        level = value;
        changedAt = now;
    }
    function at(now) {
        if (liveAt === undefined) {
            return {};
        }
        const duration = Math.min(HANDOFF, liveAt - origin);
        const input = duration <= 0 ? 1 : ease(now - liveAt, 0, duration);
        return input === 0 ? {} : { level: integrate(now)[2], input };
    }
    return { at, set };
}
export { createEnvelope };
