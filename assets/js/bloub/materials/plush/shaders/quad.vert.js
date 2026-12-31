import { header } from "./common.glsl.js";
/** Full triangle in clip space. Y increases downwards in the offscreen textures. */
const quad = header +
    /* glsl */ `
out vec2 vPoint;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vPoint = p * 2. - 1.;
  gl_Position = vec4(vPoint, 0., 1.);
}
`;
export { quad };
