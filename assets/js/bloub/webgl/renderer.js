import { MAX_PATH_POINTS, RADIAL_SAMPLES, VIEW_EXTENT } from "../constants.js";
import { createPrimitives } from "./primitives.js";
import { SurfaceInitError } from "./surface.js";
function checkCapacity(frame) {
    if (frame.body.radii.length !== RADIAL_SAMPLES) {
        throw new RangeError("Expected " + RADIAL_SAMPLES + " radii");
    }
    for (const eye of frame.eyes) {
        if (eye.points.length === 0 || eye.points.length > MAX_PATH_POINTS) {
            throw new RangeError("Expected 1 to " + MAX_PATH_POINTS + " eye points");
        }
    }
}
function createRenderer(gl) {
    const primitives = createPrimitives(gl);
    const surfaces = new Map();
    function acquire(input) {
        const { create, owner, onCleanupError } = input;
        let entry = surfaces.get(create);
        if (!entry) {
            try {
                entry = { surface: create(gl, primitives), owners: new Map(), releaseDepth: 0 };
            }
            catch (error) {
                throw new SurfaceInitError(error);
            }
            surfaces.set(create, entry);
        }
        // Register before drawing so a partially initialized instance can be released.
        entry.owners.set(owner, onCleanupError);
        return entry.surface;
    }
    function release({ create, owner }) {
        const entry = surfaces.get(create);
        const report = entry?.owners.get(owner);
        if (!entry || !report) {
            return;
        }
        entry.owners.delete(owner);
        if (entry.owners.size === 0) {
            surfaces.delete(create);
        }
        // A nested release can remove the last owner while an outer callback still needs the surface.
        entry.releaseDepth++;
        try {
            entry.surface.release?.(owner);
        }
        catch (cause) {
            report("release", cause);
        }
        finally {
            entry.releaseDepth--;
            if (entry.releaseDepth === 0 && entry.owners.size === 0) {
                try {
                    entry.surface.dispose();
                }
                catch (cause) {
                    report("dispose", cause);
                }
            }
        }
    }
    function dispose() {
        for (const [create, entry] of surfaces) {
            for (const owner of entry.owners.keys()) {
                release({ create, owner });
            }
        }
        primitives.dispose();
    }
    function draw(frame, colors, input) {
        checkCapacity(frame);
        const surface = acquire(input);
        const { drawingBufferWidth, drawingBufferHeight } = gl;
        const pixel = VIEW_EXTENT / Math.min(drawingBufferWidth, drawingBufferHeight);
        primitives.bind();
        gl.viewport(0, 0, drawingBufferWidth, drawingBufferHeight);
        gl.clear(gl.COLOR_BUFFER_BIT);
        surface.drawBody(frame, colors, pixel, input);
    }
    return { draw, dispose, release };
}
export { createRenderer };
