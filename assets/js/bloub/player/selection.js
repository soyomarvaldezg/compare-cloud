import { FLAT, loadMaterial, usesContact } from "../materials/index.js";
import { SurfaceInitError } from "../webgl/surface.js";
function createSelection(device, listener) {
    let requested;
    let current;
    let pending;
    function selected() {
        return pending && "create" in pending ? pending : current;
    }
    function error(settings, phase, cause) {
        const material = settings.type === "custom" || settings.type === "plush" ? settings : settings.type;
        listener.report({ material, phase, cause });
    }
    /** Keep a working fallback across restores. Retry an empty selection even if the request is unchanged. */
    function select(settings, restart = false) {
        if (restart) {
            device.renew();
        }
        else if (requested === settings && (current || pending)) {
            return;
        }
        requested = settings;
        load(settings);
    }
    function load(settings) {
        if (pending?.settings === settings) {
            return;
        }
        if (current?.settings === settings) {
            pending = undefined;
            return;
        }
        function loaded(create) {
            pending = {
                create,
                settings,
                onCleanupError: (phase, cause) => error(settings, phase, cause),
            };
        }
        const factory = loadMaterial(settings);
        if (typeof factory === "function") {
            loaded(factory);
            return;
        }
        const request = { settings };
        pending = request;
        void factory.then((create) => {
            if (pending === request && !listener.destroyed) {
                loaded(create);
                listener.refresh();
            }
        }, (cause) => {
            if (pending !== request || listener.destroyed) {
                return;
            }
            pending = undefined;
            error(settings, "load", cause);
            if (!current) {
                load(FLAT);
                listener.refresh();
            }
        });
    }
    /** Only a presented frame can replace the last successful choice. */
    function draw(frame, scene, clock, contact) {
        while (!listener.destroyed) {
            const choice = selected();
            if (!choice) {
                return "loading";
            }
            const { settings } = choice;
            try {
                const presented = device.draw(frame, scene.colors, {
                    ...choice,
                    clock,
                    size: scene.size,
                    still: scene.paused,
                    contact: usesContact(settings) ? contact : null,
                });
                if (!presented) {
                    return "lost";
                }
                if (choice === pending) {
                    current = choice;
                    pending = undefined;
                }
                return "ready";
            }
            catch (cause) {
                if (cause instanceof SurfaceInitError) {
                    error(settings, "create", cause.cause);
                }
                else {
                    error(settings, "draw", cause);
                }
                if (choice === pending) {
                    pending = undefined;
                }
                else {
                    current = undefined;
                    device.release();
                }
                if (!current && !pending && !listener.destroyed) {
                    if (settings.type === "flat") {
                        throw cause;
                    }
                    load(FLAT);
                }
            }
        }
    }
    return {
        get drawable() {
            return selected() !== undefined;
        },
        get contact() {
            const choice = selected();
            return choice !== undefined && usesContact(choice.settings);
        },
        select,
        draw,
    };
}
export { createSelection };
