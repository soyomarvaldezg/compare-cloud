import { VIEW_EXTENT } from "../constants.js";
import { checkDefinition, checkFields, checkObject } from "../validation.js";
import { createBoundary } from "../webgl/boundary.js";
import { createPainter } from "../webgl/paint.js";
/** Hidden factory identity is shared by all parameter selections of one definition. */
const FACTORY = Symbol("material");
function customFactory(create) {
    return (gl, primitives) => {
        const boundary = createBoundary(gl, primitives);
        const painter = createPainter(gl, primitives);
        const cleanups = [painter.dispose];
        function cleanup() {
            const errors = [];
            for (const fn of cleanups.reverse()) {
                try {
                    fn();
                }
                catch (error) {
                    errors.push(error);
                }
            }
            cleanups.length = 0;
            if (errors.length) {
                throw new AggregateError(errors, "Material cleanup failed");
            }
        }
        const renderer = boundary.run(() => {
            try {
                const result = create({
                    gl,
                    onDispose(fn) {
                        if (typeof fn !== "function") {
                            throw new TypeError("Expected a material cleanup function");
                        }
                        cleanups.push(fn);
                    },
                });
                if (typeof result?.dispose === "function") {
                    cleanups.push(() => result.dispose?.());
                }
                if (typeof result?.drawBody !== "function") {
                    throw new TypeError("Expected create() to return a renderer with drawBody()");
                }
                for (const key of ["dispose", "release"]) {
                    if (result[key] !== undefined && typeof result[key] !== "function") {
                        throw new TypeError(`Expected a material ${key} function`);
                    }
                }
                return result;
            }
            catch (error) {
                try {
                    cleanup();
                }
                catch (failure) {
                    throw new AggregateError([error, failure], "Material creation and cleanup failed");
                }
                throw error;
            }
        });
        const surface = {
            drawBody(frame, colors, pixel, input) {
                const { settings, owner, clock, size, still, contact } = input;
                if (settings.type !== "custom") {
                    throw new Error("Expected custom material settings");
                }
                boundary.run(() => renderer.drawBody({
                    instance: owner,
                    options: settings.options,
                    clock,
                    size,
                    still,
                    pixel,
                    contact,
                    viewExtent: VIEW_EXTENT,
                    frame,
                    colors,
                    paint: painter.prepare(frame, pixel, boundary.target),
                }));
            },
            release(instance) {
                if (renderer.release) {
                    boundary.run(() => renderer.release?.(instance));
                }
            },
            dispose() {
                boundary.run(cleanup);
            },
        };
        return surface;
    };
}
function defineMaterial(definition) {
    checkDefinition(definition, ["name", "defaults", "create", "contact"], "material");
    const { name = "custom", contact = false, defaults, create } = definition;
    if (typeof contact !== "boolean" || typeof create !== "function") {
        throw new TypeError("Expected a material create function and optional contact flag");
    }
    const factory = customFactory(create);
    const base = { type: "custom", name, contact, [FACTORY]: factory };
    if (defaults === undefined) {
        return Object.freeze({ ...base, options: Object.freeze({}) });
    }
    checkObject(defaults, "material defaults");
    const keys = Object.keys(defaults);
    function select(options) {
        return Object.freeze({
            ...base,
            options: Object.freeze(options),
            with(patch) {
                checkFields(patch, keys, "material options");
                return select({ ...options, ...patch });
            },
        });
    }
    return select({ ...defaults });
}
function factoryOf(material) {
    return material[FACTORY];
}
export { defineMaterial, factoryOf };
