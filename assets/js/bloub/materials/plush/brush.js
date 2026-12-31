import { clamp } from "../../math.js";
import { BYTE_MAX, FIELD_ZERO, FIELD_SPAN, COMB_RANGE, DENT_RANGE, EXTENT, RESOLUTION, } from "./constants.js";
// Adapted from MeowSora/bloub-plush motion.mjs (MIT). Texel centers are in
// body radii, with the first row at the top and positive y down.
/** Spring stiffness in s⁻² and damping in s⁻¹ for combing, pressing and body lag. */
const COMB = { stiffness: 156, damping: 17.5 };
const PRESS = { stiffness: 545, damping: 26 };
const LAG = { stiffness: 205, damping: 14 };
/** Maximum lateral travel in radii and speed in radii per second. */
const MAX_TRAVEL = 0.21;
const MAX_SPEED = 2.9;
/** Squared distance range for a continuous brush stroke, in radii squared. */
const MIN_STROKE = 1e-7;
const MAX_STROKE = 1.15;
/** Time in seconds to discard a settled field and maximum time step for a stroke. */
const FIELD_TTL = 1.2;
const STROKE_STEP = 0.055;
/** Fraction of pressure released per second. */
const RELEASE_RATE = 7;
/** Stroke normalization distance in radii and full brush speed in radii per second. */
const STROKE_EPSILON = 0.001;
const FULL_SPEED = 4.4;
/** Stroke acceleration in radii per second squared and attenuation per radius traveled. */
const STROKE_ACCELERATION = 49;
const STROKE_ATTENUATION = 1.88;
/** Squared stroke radius in radii² and Gaussian falloff in inverse radii². */
const STROKE_RADIUS_SQUARED = 0.27;
const STROKE_FALLOFF = 23;
const PRESS_FALLOFF = 10.8;
/** Unitless stroke weights along the sweep and into the coat. */
const SWEEP_GAIN = 1.25;
const DENT_GAIN = 0.9;
/** Lateral impulse and comb opacity per radius of displacement. */
const SPREAD_GAIN = 6.4;
const OPACITY_GAIN = 5.6;
/** Fraction of radial displacement applied under pressure. */
const PRESS_SPREAD = 0.63;
/** Coat drift in radii per radian of roll, travel limit and rest threshold in radii. */
const ROLL_LEVER = 0.8;
const DRIFT_LIMIT = 0.38;
const DRIFT_EPSILON = 0.0001;
/** Initial and maximum simulation steps in seconds. */
const INITIAL_STEP = 1 / 60;
const MAX_STEP = 2;
/** Position and velocity components per spring node. */
const NODE_STRIDE = 6;
/** Distance between grid samples, in reference radii. */
const CELL = (2 * EXTENT) / RESOLUTION;
/** Spring nodes per brush. */
const COUNT = RESOLUTION * RESOLUTION;
/** No displacement or velocity. */
const IDLE = { field: null, drift: [0, 0] };
// Exact displacement/velocity update for a damped spring with a fixed target.
// All nodes share the coefficients, even at low frame rates or after a stall.
function spring({ stiffness, damping }, dt) {
    const decay = damping / 2;
    const frequency = Math.sqrt(stiffness - decay * decay);
    const envelope = Math.exp(-decay * dt);
    const c = envelope * Math.cos(frequency * dt);
    const s = (envelope * Math.sin(frequency * dt)) / frequency;
    return { xx: c + decay * s, xv: s, vx: -stiffness * s, vv: c - decay * s };
}
function pack(value) {
    return clamp(Math.round(value * FIELD_SPAN) + FIELD_ZERO, 0, BYTE_MAX);
}
function advance({ state, field }, dt, x, y, dx, dy, force) {
    const comb = spring(COMB, dt);
    const dent = spring(PRESS, dt);
    const distance = dx * dx + dy * dy;
    const length = Math.sqrt(distance);
    const speed = Math.min(1, length / (STROKE_EPSILON + dt * FULL_SPEED));
    const direction = (SWEEP_GAIN * speed) / Math.sqrt(STROKE_EPSILON ** 2 + distance);
    const strength = (STROKE_ACCELERATION * dt) / (1 + STROKE_ATTENUATION * length);
    for (let i = 0; i < COUNT; i++) {
        const px = ((i % RESOLUTION) + 0.5) * CELL - EXTENT - x;
        const py = (Math.floor(i / RESOLUTION) + 0.5) * CELL - EXTENT - y;
        const j = i * NODE_STRIDE;
        let vx = state[j + 3];
        let vy = state[j + 4];
        let vz = state[j + 5];
        // Deposit one impulse along the whole stroke, including between pointer samples.
        if (distance > 0) {
            const t = clamp(-(px * dx + py * dy) / distance);
            const rx = px + t * dx;
            const ry = py + t * dy;
            const radiusSquared = rx * rx + ry * ry;
            if (radiusSquared < STROKE_RADIUS_SQUARED) {
                const influence = Math.exp(-radiusSquared * STROKE_FALLOFF) * strength;
                vx += (dx * direction + rx * speed * SPREAD_GAIN) * influence;
                vy += (dy * direction + ry * speed * SPREAD_GAIN) * influence;
                vz += DENT_GAIN * influence * speed;
            }
        }
        const depth = force > 0 ? force * Math.exp(-(px * px + py * py) * PRESS_FALLOFF) : 0;
        const tx = PRESS_SPREAD * px * depth;
        const ty = PRESS_SPREAD * py * depth;
        const a = state[j] - tx;
        const b = state[j + 1] - ty;
        const z = state[j + 2] - depth;
        const nextX = clamp(tx + a * comb.xx + vx * comb.xv, -MAX_TRAVEL, MAX_TRAVEL);
        const nextY = clamp(ty + b * comb.xx + vy * comb.xv, -MAX_TRAVEL, MAX_TRAVEL);
        const nextZ = depth + z * dent.xx + vz * dent.xv;
        state[j] = nextX;
        state[j + 1] = nextY;
        state[j + 2] = nextZ;
        state[j + 3] = clamp(a * comb.vx + vx * comb.vv, -MAX_SPEED, MAX_SPEED);
        state[j + 4] = clamp(b * comb.vx + vy * comb.vv, -MAX_SPEED, MAX_SPEED);
        state[j + 5] = z * dent.vx + vz * dent.vv;
        // RGB stores signed displacement. Alpha stores comb strength.
        const k = i * 4;
        field[k] = pack(nextX / COMB_RANGE);
        field[k + 1] = pack(nextY / COMB_RANGE);
        field[k + 2] = pack(nextZ / DENT_RANGE);
        field[k + 3] = Math.round(BYTE_MAX * clamp(Math.sqrt(nextX * nextX + nextY * nextY) * OPACITY_GAIN));
    }
}
/** Per-avatar coat inertia and a lazily allocated RGBA8 comb and pressure texture. */
function createBrush() {
    let lattice;
    let previous = null;
    let clock;
    let touched = -Infinity;
    let pressed = -Infinity;
    let goalX = 0;
    let goalY = 0;
    let vx = 0;
    let vy = 0;
    let frame = IDLE;
    function lag(scene, dt) {
        const x = scene.x + scene.roll * ROLL_LEVER;
        const y = scene.y;
        const a = frame.drift[0] + (goalX - x);
        const b = frame.drift[1] + (goalY - y);
        goalX = x;
        goalY = y;
        if (!dt || !(a || b || vx || vy)) {
            return IDLE.drift;
        }
        const inertia = spring(LAG, dt);
        const dx = clamp(a * inertia.xx + vx * inertia.xv, -DRIFT_LIMIT, DRIFT_LIMIT);
        const dy = clamp(b * inertia.xx + vy * inertia.xv, -DRIFT_LIMIT, DRIFT_LIMIT);
        vx = a * inertia.vx + vx * inertia.vv;
        vy = b * inertia.vx + vy * inertia.vv;
        if (Math.abs(dx) + Math.abs(dy) + (Math.abs(vx) + Math.abs(vy)) / LAG.damping < DRIFT_EPSILON) {
            vx = 0;
            vy = 0;
            return IDLE.drift;
        }
        return [dx, dy];
    }
    function sample(input, scene) {
        if (input.still) {
            previous = null;
            return frame;
        }
        if (input.clock === clock) {
            return frame;
        }
        const dt = clock === undefined ? INITIAL_STEP : Math.min(input.clock - clock, MAX_STEP);
        const drift = lag(scene, clock === undefined ? 0 : dt);
        clock = input.clock;
        // A captured pointer can leave the field. Do not join the ends of two strokes.
        const point = input.contact;
        const x = point?.x ?? 0;
        const y = point?.y ?? 0;
        const dx = point && previous ? x - previous.x : 0;
        const dy = point && previous ? y - previous.y : 0;
        const distance = dx * dx + dy * dy;
        const sweep = distance > MIN_STROKE && distance < MAX_STROKE;
        if (point?.pressed) {
            pressed = clock;
        }
        previous = point;
        const force = point ? Math.max(0, 1 - (clock - pressed) * RELEASE_RATE) : 0;
        if (clock - touched >= FIELD_TTL) {
            lattice = undefined;
        }
        if (force || sweep) {
            touched = clock;
            lattice ??= {
                state: new Float32Array(COUNT * NODE_STRIDE),
                field: new Uint8Array(COUNT * 4),
            };
        }
        if (lattice) {
            advance(lattice, sweep ? Math.min(dt, STROKE_STEP) : dt, x, y, sweep ? dx : 0, sweep ? dy : 0, force);
        }
        frame = lattice || drift !== IDLE.drift ? { field: lattice?.field ?? null, drift } : IDLE;
        return frame;
    }
    return sample;
}
/** Keep contact history local to each avatar using the shared coat. */
function createBrushes() {
    const brushes = new WeakMap();
    return (input, scene) => {
        const { owner, settings } = input;
        if (settings.type !== "plush") {
            throw new Error("Expected plush settings");
        }
        if (!settings.brush) {
            brushes.delete(owner);
            return IDLE;
        }
        let sample = brushes.get(owner);
        if (!sample) {
            sample = createBrush();
            brushes.set(owner, sample);
        }
        return sample(input, scene);
    };
}
export { createBrushes };
