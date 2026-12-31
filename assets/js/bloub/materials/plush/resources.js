import { createProgram } from "../../webgl/program.js";
/** Resources owned by one WebGL context. Also unwinds partial shader initialization. */
function createResources(gl) {
    const releases = [];
    function dispose() {
        gl.useProgram(null);
        for (const release of releases.splice(0)) {
            release();
        }
    }
    function own(resource, release) {
        if (!resource) {
            throw new Error("WebGL could not allocate a plush resource");
        }
        releases.push(() => release(resource));
        return resource;
    }
    function program(vertex, fragment) {
        return own(createProgram(gl, vertex, fragment), (item) => item.dispose());
    }
    function texture(width, height, format, mips = false) {
        const handle = own(gl.createTexture(), (item) => gl.deleteTexture(item));
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, handle);
        const filter = format === gl.RGBA32F ? gl.NEAREST : gl.LINEAR;
        gl.texStorage2D(gl.TEXTURE_2D, mips ? 1 + Math.floor(Math.log2(width)) : 1, format, width, height);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        return handle;
    }
    function buffer() {
        return own(gl.createBuffer(), (item) => gl.deleteBuffer(item));
    }
    function array() {
        return own(gl.createVertexArray(), (item) => gl.deleteVertexArray(item));
    }
    function target() {
        return own(gl.createFramebuffer(), (item) => gl.deleteFramebuffer(item));
    }
    return { program, texture, buffer, array, target, dispose };
}
export { createResources };
