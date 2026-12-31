function attachShader(gl, handle, type, source) {
    const shader = gl.createShader(type);
    if (!shader) {
        throw new Error("Unable to allocate a shader");
    }
    try {
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
            throw new Error(gl.getShaderInfoLog(shader) ?? "Shader compilation failed");
        }
        gl.attachShader(handle, shader);
    }
    finally {
        // The program keeps an attached shader alive until it is deleted itself.
        gl.deleteShader(shader);
    }
}
function linkProgram(gl, vertex, fragment) {
    const handle = gl.createProgram();
    if (!handle) {
        throw new Error("Unable to allocate a shader program");
    }
    try {
        attachShader(gl, handle, gl.VERTEX_SHADER, vertex);
        attachShader(gl, handle, gl.FRAGMENT_SHADER, fragment);
        gl.linkProgram(handle);
        if (!gl.getProgramParameter(handle, gl.LINK_STATUS)) {
            throw new Error(gl.getProgramInfoLog(handle) ?? "Shader linking failed");
        }
    }
    catch (error) {
        gl.deleteProgram(handle);
        throw error;
    }
    return handle;
}
function createProgram(gl, vertex, fragment) {
    const handle = linkProgram(gl, vertex, fragment);
    const locations = new Map();
    function locate(name) {
        let location = locations.get(name);
        if (location === undefined) {
            location = gl.getUniformLocation(handle, name);
            locations.set(name, location);
        }
        return location;
    }
    function set(name, ...values) {
        const location = locate(name);
        const [x = 0, y = 0, z = 0, w = 0] = values;
        switch (values.length) {
            case 1:
                gl.uniform1f(location, x);
                break;
            case 2:
                gl.uniform2f(location, x, y);
                break;
            case 3:
                gl.uniform3f(location, x, y, z);
                break;
            default:
                gl.uniform4f(location, x, y, z, w);
        }
    }
    function setArray(name, values, components) {
        const location = locate(`${name}[0]`);
        if (components === 2) {
            gl.uniform2fv(location, values);
        }
        else {
            gl.uniform4fv(location, values);
        }
    }
    return {
        use: () => gl.useProgram(handle),
        set,
        setInt: (name, value) => gl.uniform1i(locate(name), value),
        setArray,
        dispose: () => gl.deleteProgram(handle),
    };
}
export { createProgram };
