import { TAU } from "../../../constants.js";
import { BYTE_MAX, FIELD_ZERO, FIELD_SPAN, COAT_EXTENT, COMB_RANGE, DENT_RANGE, EXTENT, } from "../constants.js";
/** Shared light direction in screen space, positive Y down. */
const lightDirection = /* glsl */ `
const vec2 LIGHT = vec2(-.55919, -.82904);
`;
/** Shared shader precision, angles in radians and lighting in body space. */
const header = /* glsl */ `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
const float TAU = ${TAU};
const float BORDER = ${COAT_EXTENT};
${lightDirection}
float sat(float x) { return clamp(x, 0., 1.); }
`;
/** All lengths are in body radii. */
const space = /* glsl */ `
const float MIN_RADIUS = 1e-5;
const float FIELD_EXTENT = ${EXTENT};
const float COMB_RANGE = ${COMB_RANGE};
const float DENT_RANGE = ${DENT_RANGE};
const float BYTE_MAX = ${BYTE_MAX}.;
const float FIELD_ZERO = ${FIELD_ZERO}.;
const float FIELD_SPAN = ${FIELD_SPAN}.;
uniform vec2 uScreen;
uniform vec4 uScene;
uniform vec2 uTurn;
uniform float uPixel;
uniform sampler2D uProfile;
uniform sampler2D uField;
uniform bool uContact;

mat2 rotation() {
  return mat2(uTurn.x, uTurn.y, -uTurn.y, uTurn.x);
}

vec2 world(vec2 p) {
  return uScene.xy + rotation() * (p * uScene.zw);
}

vec4 deformation(vec2 p) {
  if (!uContact) return vec4(0.);
  vec4 stamp = textureLod(uField, p / (2. * FIELD_EXTENT) + .5, 0.);
  return vec4((stamp.xyz * BYTE_MAX - FIELD_ZERO) * vec3(COMB_RANGE, COMB_RANGE, DENT_RANGE) / FIELD_SPAN, stamp.w);
}

vec4 profileAt(float turn) {
  int n = textureSize(uProfile, 0).x;
  float index = fract(turn) * float(n);
  int i = int(index);
  vec4 a = texelFetch(uProfile, ivec2(i & (n - 1), 0), 0);
  vec4 b = texelFetch(uProfile, ivec2((i + 1) & (n - 1), 0), 0);
  vec4 profile = mix(a, b, fract(index));
  profile.xz = max(vec2(MIN_RADIUS), profile.xz);
  return profile;
}
`;
/** Keep filtered texels inside the disk. Resolve subpixel fringe as a continuous edge. */
const pile = /* glsl */ `
const float NAP_COVERAGE = .25;
const float NAP_BIAS = -1.03;
const vec2 PIXEL_RANGE = vec2(.045, .22);
const float PILE_RADIUS = 1.055;
const float EDGE_AA = .81;
const float MIN_ALPHA = .001;
uniform sampler2D uCoat;

vec4 coatAt(vec2 disk, float pixel, float compact) {
  vec4 texel = texture(uCoat, .5 + disk / (2. * BORDER), NAP_BIAS * compact);
  float r = length(disk);
  float aa = max(pixel, length(vec2(dFdx(r), dFdy(r)))) * EDGE_AA;
  float coverage = 1. - smoothstep(-aa, aa, r - PILE_RADIUS);
  float alpha = r < BORDER ? texel.a : 0.;
  float blend = mix(compact * NAP_COVERAGE, 1., smoothstep(PIXEL_RANGE.x, PIXEL_RANGE.y, pixel));
  return vec4(texel.rgb / max(texel.a, MIN_ALPHA), mix(alpha, coverage, blend));
}
`;
export { header, lightDirection, pile, space };
