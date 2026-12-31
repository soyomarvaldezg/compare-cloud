import { VIEW_EXTENT } from "../../constants.js";
import { clamp, ease, lerp } from "../../math.js";
import { ATTRIBUTES, COAT_EXTENT, STRIDE } from "./constants.js";
import { roots } from "./groom.js";
import { createResources } from "./resources.js";
import { undercoat } from "./shaders/bake.frag.js";
import { strandFragment } from "./shaders/fiber.frag.js";
import { strandVertex } from "./shaders/fiber.vert.js";
import { quad } from "./shaders/quad.vert.js";
/** Side of the common coat texture, in texels including the fringe. */
const COAT_SIZE = 832;
/** Strand counts from the backing towards the surface. */
const UNDERFUR = 9664;
const PILE = 20536;
const GUARDS = 10800;
/** Number of segments per cached and animated strand. */
const BAKED_SEGMENTS = 5;
const LIVE_SEGMENTS = 8;
/** Width relative to the groom's base strand width. */
const BAKED_WIDTH = 1.59;
const LIVE_WIDTH = 1.1;
/** Projected size in device pixels where all guard hairs become visible. */
const FULL_DETAIL = 880;
/** Growth of visible guard count between linear and area scaling. */
const DENSITY_POWER = 1.36;
/** Minimum nominal half-width for fine fibers, in device pixels. */
const NAP_WIDTH = 0.45;
/** Dimensionless exponent for the smooth maximum of optical and geometric strand widths. */
const WIDTH_POWER = 4;
/** Nominal half-width of a guard strand in radii, before tapering. */
const GUARD_WIDTH = 0.00185;
/** Size range where individual tips become resolvable, in device pixels. */
const MIN_DETAIL = 18;
/** One groom per device. Smaller avatars sample the same fibers through the mip chain. */
function createCoat(gl, primitives, resources) {
    const texture = resources.texture(COAT_SIZE, COAT_SIZE, gl.RGBA8, true);
    const ribbons = resources.array();
    const buffer = resources.buffer();
    function draw(program, count, segments, width) {
        gl.bindVertexArray(ribbons);
        program.set("uGroom", width, 1 / segments, count);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 2 * (segments + 1), Math.ceil(count));
    }
    // Reuse the vertex layout and replace the two baked layers with the live roots.
    gl.bindVertexArray(ribbons);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    const bytes = Float32Array.BYTES_PER_ELEMENT;
    let offset = 0;
    for (const [i, width] of ATTRIBUTES.entries()) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, width, gl.FLOAT, false, STRIDE * bytes, offset);
        offset += width * bytes;
        gl.vertexAttribDivisor(i, 1);
    }
    const bake = createResources(gl);
    try {
        const base = bake.program(quad, undercoat);
        const fibers = bake.program(strandVertex, strandFragment);
        primitives.bind();
        gl.bindFramebuffer(gl.FRAMEBUFFER, bake.target());
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
            throw new Error("Incomplete plush framebuffer");
        }
        gl.viewport(0, 0, COAT_SIZE, COAT_SIZE);
        gl.clear(gl.COLOR_BUFFER_BIT);
        base.use();
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        fibers.use();
        fibers.set("uTexel", (2 * COAT_EXTENT) / COAT_SIZE);
        gl.bufferData(gl.ARRAY_BUFFER, roots(UNDERFUR, "underfur"), gl.STATIC_DRAW);
        draw(fibers, UNDERFUR, BAKED_SEGMENTS, BAKED_WIDTH);
        gl.bufferData(gl.ARRAY_BUFFER, roots(PILE, "pile"), gl.STATIC_DRAW);
        draw(fibers, PILE, BAKED_SEGMENTS, BAKED_WIDTH);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.bufferData(gl.ARRAY_BUFFER, roots(GUARDS, "guard"), gl.STATIC_DRAW);
    }
    finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        primitives.bind();
        bake.dispose();
    }
    function drawGuards(program, pixels, compact) {
        if (pixels <= MIN_DETAIL) {
            return;
        }
        const projected = clamp(pixels / FULL_DETAIL);
        // At icon scale silhouette length matters more than surface area.
        const density = projected ** lerp(DENSITY_POWER, 1, compact);
        const count = GUARDS * density * ease(pixels, MIN_DETAIL, 2 * MIN_DETAIL);
        // A smooth maximum prevents the strand width from dipping as the nap gives way to long fur.
        const minimum = (NAP_WIDTH * VIEW_EXTENT) / (GUARD_WIDTH * pixels);
        const width = (LIVE_WIDTH ** WIDTH_POWER + minimum ** WIDTH_POWER) ** (1 / WIDTH_POWER);
        draw(program, count, LIVE_SEGMENTS, width);
    }
    return { texture, drawGuards };
}
export { createCoat };
