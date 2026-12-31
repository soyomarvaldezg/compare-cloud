import { MAX_PATH_POINTS } from "../constants.js";
import { createProgram } from "./program.js";
import { pathFragment } from "./shaders/path.frag.js";
import { quadVertex } from "./shaders/quad.vert.js";
function createPrimitives(gl) {
    const vertexArray = gl.createVertexArray();
    if (!vertexArray) {
        throw new Error("Unable to allocate a vertex array");
    }
    const coordinates = new Float32Array(MAX_PATH_POINTS * 2);
    let path;
    try {
        path = createProgram(gl, quadVertex, pathFragment);
    }
    catch (error) {
        gl.deleteVertexArray(vertexArray);
        throw error;
    }
    function dispose() {
        gl.useProgram(null);
        gl.deleteVertexArray(vertexArray);
        path.dispose();
    }
    function bind() {
        gl.bindVertexArray(vertexArray);
        gl.enable(gl.BLEND);
        gl.blendEquation(gl.FUNC_ADD);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    function place(program, { scaleX, scaleY, x, y, roll }, pixel) {
        const cos = Math.cos(roll);
        const sin = Math.sin(roll);
        program.use();
        program.set("model", cos * scaleX, sin * scaleX, -sin * scaleY, cos * scaleY);
        program.set("view", x, y, 2 / (pixel * gl.drawingBufferWidth), -2 / (pixel * gl.drawingBufferHeight));
    }
    function uploadPath(program, points, margin) {
        let left = Infinity;
        let right = -Infinity;
        let top = Infinity;
        let bottom = -Infinity;
        for (let i = 0; i < points.length; i++) {
            const { x, y } = points[i];
            coordinates[i * 2] = x;
            coordinates[i * 2 + 1] = y;
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
        }
        // Limit the distance calculation to the bounding box of this eye.
        program.use();
        program.set("bounds", (left + right) / 2, (top + bottom) / 2, (right - left) / 2 + margin, (bottom - top) / 2 + margin);
        // Each point maps to one vec2 in path.frag.ts.
        const valid = points.length === MAX_PATH_POINTS ? coordinates : coordinates.subarray(0, points.length * 2);
        program.setArray("points", valid, 2);
        program.set("count", points.length);
    }
    function drawPath(points, color, margin) {
        uploadPath(path, points, margin);
        path.set("tint", ...color);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    return { bind, dispose, place, drawPath, uploadPath, path };
}
export { createPrimitives };
