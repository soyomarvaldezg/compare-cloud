import { resolveAction } from "../states/index.js";
import { checkFields, checkNumber } from "../validation.js";
/** Timestamped emphasis uses the nod's expression-specific peak. */
const NOD = resolveAction("nod");
/** Ignore backward clock corrections up to one 30 fps frame, in seconds. */
const CLOCK_TOLERANCE = 1 / 30;
function resolveSpeech(input, previous) {
    checkFields(input, ["time", "accents", "ended"], "speech");
    const { time, accents, ended = false } = input;
    checkNumber(time, "speech time", 0);
    if (typeof ended !== "boolean") {
        throw new TypeError("Expected a boolean speech end flag");
    }
    if (!Array.isArray(accents)) {
        throw new TypeError("Expected an array of accent times");
    }
    if (accents !== previous?.accents) {
        let last = 0;
        for (const at of accents) {
            last = checkNumber(at, "accent time", last);
        }
    }
    return { time, accents, ended };
}
/** Keep a stable clock through jitter. A deliberate rewind starts a new pass. */
function advanceSpeech(input, face, previous) {
    if (!input || input.ended) {
        return undefined;
    }
    const { accents } = input;
    const continuing = previous && input.time >= previous.time - CLOCK_TOLERANCE;
    const time = continuing ? Math.max(previous.time, input.time) : input.time;
    const consumed = continuing ? previous.consumed : -1;
    const lead = NOD.posterFor(face);
    let low = 0;
    let high = accents.length;
    while (low < high) {
        const mid = Math.floor((low + high) / 2);
        const at = accents[mid];
        if (at < time || at <= consumed) {
            low = mid + 1;
        }
        else {
            high = mid;
        }
    }
    const next = accents[low];
    if (next !== undefined && next - lead <= time) {
        // A new utterance or a late cue must begin at rest, even without a full lead-in.
        const onset = next - lead;
        const start = previous && previous.time <= onset ? onset : time;
        return { time, consumed: next, start };
    }
    return { time, consumed, start: undefined };
}
export { advanceSpeech, resolveSpeech };
