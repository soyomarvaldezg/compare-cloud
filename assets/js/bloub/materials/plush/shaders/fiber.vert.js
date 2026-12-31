import { header } from "./common.glsl.js";
import { fiber } from "./fiber.glsl.js";
/** Doubled angle in RG, loft in B, coverage in A. */
const strandVertex = header +
    fiber +
    /* glsl */ `
const vec2 OPACITY = vec2(.92, .29);
uniform float uTexel;
void main() {
  float t = section();
  vec2 p, tangent;
  float loft = strand(t, aGuide.xy, 1., p, tangent);
  float coverage = extrude(p, tangent, t, uTexel);
  vColor = vec4(axis(tangent) * .5 + .5, sat(loft), (OPACITY.x - OPACITY.y * t * t) * coverage);
  gl_Position = vec4((aRoot + p) / BORDER, 0., 1.);
}
`;
export { strandVertex };
