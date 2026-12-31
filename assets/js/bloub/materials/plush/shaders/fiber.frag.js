import { header } from "./common.glsl.js";
const strandFragment = header +
    /* glsl */ `
in vec4 vColor;
in float vEdge;
out vec4 frag;
void main() {
  float a = vColor.a * (1. - smoothstep(.48, 1.04, abs(vEdge)));
  frag = vec4(vColor.rgb * a, a);
}
`;
export { strandFragment };
