import { createPainter } from "../../webgl/paint.js";
function createFlat(gl, primitives) {
    const painter = createPainter(gl, primitives);
    return {
        drawBody(frame, colors, pixel) {
            const paint = painter.prepare(frame, pixel);
            paint.body(colors.body);
            paint.eyes(colors.eyes);
        },
        dispose: painter.dispose,
    };
}
export { createFlat };
