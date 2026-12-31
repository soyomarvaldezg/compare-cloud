import { DESIGN_RADIUS } from "../constants.js";
import { sampleCubics } from "./curves.js";
import { pathControls, roundSample } from "./path.js";
import { SAMPLE_ANGLES, radiusAt } from "./silhouette.js";
/** Target point count along the SVG path before measuring radii. */
const TARGET_SAMPLE_COUNT = 740;
/** Minimum samples per cubic curve. */
const MIN_STEPS_PER_SEGMENT = 10;
/** Inset from the body edge used to fit the eyes, in design units. */
const EYE_CLEARANCE = 20.2;
/** Eye inset in reference radii for custom shapes. */
const NORMALIZED_CLEARANCE = roundSample(EYE_CLEARANCE / DESIGN_RADIUS);
/** Nearest position on a ray where an eye would touch this outline point. */
function eyeLimit(along, across, clearance) {
    if (along <= 0 || Math.abs(across) >= clearance) {
        return Infinity;
    }
    return along - Math.sqrt(clearance ** 2 - across ** 2);
}
/** Measure the outermost edge and the innermost eye limit along each shader direction. */
function pathProfile(path, unitCircle) {
    const controls = pathControls(path);
    const segments = (controls.length - 1) / 3;
    const steps = Math.max(MIN_STEPS_PER_SEGMENT, Math.ceil(TARGET_SAMPLE_COUNT / segments));
    const points = sampleCubics(controls, steps);
    const radii = [];
    const safeRadii = [];
    for (const angle of SAMPLE_ANGLES) {
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        let radius = 0;
        let safe = Infinity;
        for (let i = 0; i < points.length; i++) {
            const { x, y } = points[i];
            const next = points[(i + 1) % points.length];
            const along = x * dx + y * dy;
            const across = x * dy - y * dx;
            const nextAcross = next.x * dy - next.y * dx;
            if (across * nextAcross <= 0 && across !== nextAcross) {
                const t = across / (across - nextAcross);
                radius = Math.max(radius, along + t * ((next.x - x) * dx + (next.y - y) * dy));
            }
            safe = Math.min(safe, eyeLimit(along, across, EYE_CLEARANCE));
        }
        // The reference circle has an exact unit radius. Its eye limits still follow the path.
        radii.push(unitCircle ? 1 : roundSample(radius / DESIGN_RADIUS));
        safeRadii.push(roundSample(safe / DESIGN_RADIUS));
    }
    return { radii, safeRadii };
}
/** Keep fitting buffers independent of the caller, even for a complete sample grid. */
function resample(radii) {
    return radii.length === SAMPLE_ANGLES.length
        ? [...radii]
        : SAMPLE_ANGLES.map((angle) => radiusAt(radii, angle));
}
/** Custom outlines and optional clearance samples use reference radii. */
function radialProfile(radii, clearance) {
    const samples = resample(radii);
    if (!samples.some((radius) => radius > 0)) {
        throw new RangeError("Shape must have a positive radius after resampling");
    }
    if (clearance !== undefined) {
        return { radii: samples, safeRadii: resample(clearance) };
    }
    const points = samples.map((r, i) => ({
        x: r * Math.cos(SAMPLE_ANGLES[i]),
        y: r * Math.sin(SAMPLE_ANGLES[i]),
    }));
    const safeRadii = SAMPLE_ANGLES.map((angle, i) => {
        const dx = Math.cos(angle);
        const dy = Math.sin(angle);
        let safe = samples[i];
        for (const point of points) {
            const along = point.x * dx + point.y * dy;
            const across = point.x * dy - point.y * dx;
            safe = Math.min(safe, eyeLimit(along, across, NORMALIZED_CLEARANCE));
        }
        return Math.max(0, safe);
    });
    return { radii: samples, safeRadii };
}
export { pathProfile, radialProfile };
