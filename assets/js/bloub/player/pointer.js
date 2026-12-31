import { VIEW_EXTENT } from "../constants.js";
/** Scales pointer offsets from the center to ±SENSITIVITY / 2 at the canvas edges. */
const SENSITIVITY = 1.7;
/** Read layout once for gaze and contact, which use different coordinate scales.
 * ValdezData patch: listen on the window and clamp gaze offsets at the canvas
 * edges so the mascot's eyes follow the cursor across the whole page instead of
 * only while the pointer is over the canvas. See PATCHES.md. */
function trackPointer(canvas) {
    const win = canvas.ownerDocument.defaultView;
    let tracking;
    let contactEnabled = false;
    let gaze = null;
    let position = null;
    let tap = null;
    function updatePosition(event) {
        const x = event.clientX;
        const y = event.clientY;
        const touch = event.pointerType === "touch";
        if (!touch && event.type === "pointermove") {
            gaze = { x, y };
        }
        if (!contactEnabled || !event.isPrimary) {
            return;
        }
        const pressed = (event.buttons & 1) !== 0;
        position = touch && !pressed ? null : { x, y, pressed };
        // Keep short clicks between animation frames.
        if (event.type === "pointerdown") {
            tap = position;
        }
    }
    function onLeave(event) {
        if (event.pointerType !== "touch") {
            gaze = null;
        }
        if (event.isPrimary) {
            position = null;
            if (event.type === "pointercancel") {
                tap = null;
            }
        }
    }
    function start(contact) {
        contactEnabled = contact;
        if (!contact) {
            position = null;
            tap = null;
        }
        if (tracking) {
            return;
        }
        tracking = new AbortController();
        const { signal } = tracking;
        // Window-level moves keep gaze alive outside the canvas; contact still
        // filters to points inside the canvas in read().
        for (const event of ["pointermove", "pointerdown", "pointerup"]) {
            win.addEventListener(event, updatePosition, { signal });
        }
        win.addEventListener("pointercancel", onLeave, { signal });
        // Leaving the window clears gaze so the eyes return to their idle drift.
        canvas.ownerDocument.documentElement.addEventListener("pointerleave", onLeave, { signal });
    }
    function stop() {
        tracking?.abort();
        tracking = undefined;
        position = null;
        tap = null;
        gaze = null;
    }
    function read(follow) {
        const target = follow ? gaze : null;
        const point = position?.pressed ? position : (tap ?? position);
        tap = null;
        if (!target && !point) {
            return null;
        }
        const { left, top, right, bottom, width, height } = canvas.getBoundingClientRect();
        function inside({ x, y }) {
            return x >= left && x < right && y >= top && y < bottom;
        }
        const scale = VIEW_EXTENT / Math.min(width, height);
        // Clamp each axis to the canvas edge so far-away pointers hold the
        // strongest gaze instead of overshooting the eye rig.
        function gazeAxis(value, start, extent) {
            const centered = (value - start) / extent - 0.5;
            return Math.max(-0.5, Math.min(0.5, centered)) * SENSITIVITY;
        }
        return {
            gaze: target
                ? {
                    x: gazeAxis(target.x, left, width),
                    y: gazeAxis(target.y, top, height),
                }
                : null,
            contact: point && inside(point)
                ? {
                    x: (point.x - left - width / 2) * scale,
                    y: (point.y - top - height / 2) * scale,
                    pressed: point.pressed,
                }
                : null,
        };
    }
    return { start, stop, read };
}
export { trackPointer };
