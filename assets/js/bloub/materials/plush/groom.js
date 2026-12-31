import { TAU } from "../../constants.js";
import { STRIDE } from "./constants.js";
/** Repeatable random seed and relative guide length and width for each layer. */
const LAYERS = {
    underfur: { seed: 562, length: 0.455, width: 1.38 },
    pile: { seed: 8955, length: 0.93, width: 1 },
    guard: { seed: 17348, length: 1.11, width: 0.76 },
};
/** Fraction of guards that grow past the groom and their length and width ratios. */
const FLYAWAY = { chance: 0.035, length: 1.34, width: 0.47 };
/** Root loft, strand variation and tip highlights in normalized texture units. */
const ROOT_LOFT = 0.427;
const SHADE_GAIN = 0.49;
const GLINT_GAIN = 0.096;
/** Angular variation of regular and stray strands, in radians. */
const SPREAD = { regular: 0.55, stray: 1.28 };
/** Angular offsets from the long flow and the local tuft, in radians. */
const WAVE = { flow: 0.245, tuft: 0.14 };
/** Relative length variation along the same flow. */
const LOFT = { flow: 0.05, tuft: 0.11 };
/** Lateral bend in fractions of guide length. */
const BEND = { tuft: 0.058, flow: 0.049, variation: 0.16 };
/** Contributions to normalized fiber relief, from broad locks down to individual strands. */
const RELIEF = { flow: 0.05, locks: 0.055, wisps: 0.024, loft: 0.38, variation: 0.333 };
/** Irrational step in turns so every prefix spans the whole depth range. */
const DEPTH_STEP = (Math.sqrt(5) - 1) / 2;
function random(seed) {
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
}
// Cloud plush groom adapted from meowsora/bloub-plush. Corresponding fibers
// share their random sequence across shapes, so guard hairs can morph root to root.
function roots(count, layer) {
    const traits = LAYERS[layer];
    const live = layer === "guard";
    const rand = random(traits.seed);
    const output = new Float32Array(count * STRIDE);
    const { sin, cos, sqrt } = Math;
    let offset = 0;
    for (let i = 0; i < count; i++) {
        // Composite the backing from rim to center. The live layer can draw any prefix.
        const t = live ? ((i + 0.5) * DEPTH_STEP) % 1 : (i + rand()) / count;
        const depth = t * (live ? 0.235 + 0.765 * t : 0.46 + 0.54 * t);
        const z = sqrt(depth);
        const r = sqrt(1 - depth);
        const turn = 1 - rand();
        const angleOnDisk = turn * TAU;
        const x = cos(angleOnDisk) * r;
        const y = sin(angleOnDisk) * r;
        // Warp the flow field at three scales so nearby fibers gather in distinct locks.
        const m = x + 0.063 * sin(3 * x - 4 * y) + 0.019 * cos(15 * y + 6 * x);
        const n = -y + 0.054 * cos(5 * x + y) + 0.018 * sin(11 * x - 12 * y);
        const flow = 0.52 * sin(9 * m - 6 * n) + 0.33 * cos(14 * n + 5 * m) + 0.18 * sin(22 * m + 17 * n);
        const locks = 0.62 * cos(32 * m - 15 * n + 3 * flow) + 0.38 * sin(51 * n + 23 * m + 2 * flow);
        const wisps = sin(83 * m + 17 * n + 4 * locks) * cos(61 * n - 39 * m) + 0.43 * cos(133 * m + 94 * n);
        const tuft = 0.74 * locks + 0.26 * wisps;
        const wave = WAVE.flow * flow + WAVE.tuft * tuft;
        const loft = LOFT.flow * flow + LOFT.tuft * tuft;
        const vx = x * (0.46 + 0.54 * r) + (0.24 + 0.48 * flow) * z;
        const vy = y * r * r + (1.22 + 0.18 * cos(3 * x)) * z;
        const flyaway = live && rand() < FLYAWAY.chance;
        const scale = flyaway ? FLYAWAY : traits;
        const spread = flyaway ? SPREAD.stray : SPREAD.regular;
        const angle = Math.atan2(vy, vx) - wave - (rand() - 0.5) * spread;
        const bend = BEND.tuft * tuft + BEND.flow * flow + (rand() - 0.5) * BEND.variation;
        const length = (0.068 + 0.088 * rand() + 0.047 * rand()) * (0.766 + 0.294 * r * r);
        const reach = length * (1 + loft) * scale.length;
        const width = (0.00119 + 0.00248 * rand()) * scale.width;
        const shade = RELIEF.flow * flow +
            RELIEF.locks * locks +
            RELIEF.wisps * wisps +
            RELIEF.loft * loft +
            RELIEF.variation * (rand() - 0.5);
        const phase = rand();
        const flex = rand();
        // Disk position, guide, then loft, width, flex and angle.
        output[offset++] = x;
        output[offset++] = y;
        output[offset++] = reach * cos(angle);
        output[offset++] = reach * sin(angle);
        output[offset++] = bend;
        output[offset++] = phase;
        output[offset++] = ROOT_LOFT + SHADE_GAIN * shade + GLINT_GAIN * flex ** 7;
        output[offset++] = width;
        output[offset++] = flex;
        output[offset++] = turn;
    }
    return output;
}
export { roots };
