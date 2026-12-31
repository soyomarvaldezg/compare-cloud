import { EDGE_MARGIN_PIXELS } from "../constants.js";
import { createProgram } from "./program.js";
import { bodyFragment } from "./shaders/body.frag.js";
import { quadVertex } from "./shaders/quad.vert.js";
/** Multiplier on the largest sampled radius to avoid clipping the body. */
const BODY_BOUNDS_SCALE = 1.125;
function createPainter(gl, primitives) {
    let program;
    const { place, path, drawPath } = primitives;
    function prepare(frame, pixel, bind) {
        const { transform, eyes, body: { radii }, } = frame;
        const margin = (EDGE_MARGIN_PIXELS * pixel) / Math.min(transform.scaleX, transform.scaleY);
        function unbind() {
            if (bind) {
                gl.bindVertexArray(null);
            }
        }
        return {
            body(color) {
                bind?.();
                program ??= createProgram(gl, quadVertex, bodyFragment);
                const body = program;
                const reach = Math.max(...radii) * BODY_BOUNDS_SCALE + margin;
                place(body, transform, pixel);
                body.set("bounds", 0, 0, reach, reach);
                body.setArray("radii", radii, 4);
                body.set("ink", ...color);
                gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
                unbind();
            },
            eyes(color) {
                if (eyes.length) {
                    bind?.();
                    place(path, transform, pixel);
                    for (const eye of eyes) {
                        drawPath(eye.points, color, margin);
                    }
                    unbind();
                }
            },
        };
    }
    return { prepare, dispose: () => program?.dispose() };
}
export { createPainter };
