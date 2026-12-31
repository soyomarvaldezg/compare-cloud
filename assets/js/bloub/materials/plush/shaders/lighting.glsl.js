/**
 * The coat and live strands share the same lighting in display RGB.
 * For smoothed radius R and q = |p|²/R², the squared height in units of
 * CROWN_HEIGHT is (1 - q) / (1 + |p|² - q). Soften the normal at the rim.
 */
const lighting = /* glsl */ `
const vec3 KEY = normalize(vec3(LIGHT, 1.12));
const float WRAP = .48;
const float MID_LIGHT = .639;
const float MID_HEIGHT = .525;
const vec2 BODY_CONTRAST = vec2(1.185, .896);
const vec2 SHEEN = vec2(.073, .039);

const vec3 LUMA = vec3(.2126, .7152, .0722);
const vec2 DARK_RANGE = vec2(-.06, .42);
const float LIGHT_GAIN = .37;
const float MIN_LIGHT_GAIN = .24;
const float HIGHLIGHT_RANGE = .46;
const float TONE_RESERVE = .06;
const float SHOULDER = .12;
const float SPREAD_START = .6;
const float CONTRAST_GAIN = .30;
const float SHADOW_START = .87;
const vec2 SHADOW_CHROMA = vec2(1.7, .8);
const float RECOVERY_BASE = .4;
const float RECOVERY_GAIN = 3.;
const float RECOVERY_LIMIT = .95;
const float CUBIC_WEIGHT = .7;
const float EPSILON = 1e-6;
uniform vec3 uColor;
uniform float uTime;
uniform vec2 uDrift;
uniform float uCompact;
const vec3 HALF_VECTOR = normalize(KEY + vec3(0., 0., 1.));
const vec3 FILL = normalize(vec3(-LIGHT, -.16));
const float GLOSS_POWER = 12.;
const float RIM_POWER = 2.4;
const float RIM_BASE = .44;
const vec2 FIBER_CONTRAST = vec2(1.78, 1.6);
const vec2 RIM_LIGHT = vec2(.44, .32);
const float COMB_SHADE = .025;
const float DENT_SHADE = .09;
const float DENT_SCATTER = .24;
const float RIM_SOFTNESS = .09;
const float CROWN_HEIGHT = 1.26;
const vec2 OCCLUSION = vec2(.209, .125);
const float DRIFT_GAIN = .095;
const vec2 WIND = vec2(.004, .003);
const vec3 WIND_RATE = vec3(2.3, 1.7, 2.1);
const vec3 WIND_PHASE = vec3(-4., -8., 9.);

float wrappedLight(vec3 normal) {
  return sat((dot(normal, KEY) + WRAP) / (1. + WRAP));
}

float rollOff(float delta, float span) {
  return delta * span * inversesqrt(max(EPSILON, span * span + delta * delta));
}

float fiberTone(float luma, float white, float light, float detail) {
  float center = max(TONE_RESERVE, luma - TONE_RESERVE * white * white * white * white);
  float gain = max(MIN_LIGHT_GAIN, LIGHT_GAIN * smoothstep(DARK_RANGE.x, DARK_RANGE.y, luma));
  float span = light > 0. ? HIGHLIGHT_RANGE * (1. - center) : center;
  float tone = center + rollOff(gain * light, span) + gain * detail;
  float mid = clamp(tone, SHOULDER, 1. - SHOULDER);
  return mid + rollOff(tone - mid, SHOULDER);
}

vec3 dyeFiber(vec3 color, float light, float detail) {
  float luma = dot(color, LUMA);
  float low = min(min(color.r, color.g), color.b);
  float high = max(max(color.r, color.g), color.b);
  float weight = smoothstep(SPREAD_START, 1., high - low);
  float contrast = 1. + CONTRAST_GAIN * weight;
  float tone = fiberTone(luma, low, light * contrast, detail * contrast);

  float shadow = max(0., luma - tone) * smoothstep(SHADOW_START, 1., high);
  float chroma = 1. + mix(SHADOW_CHROMA.x, SHADOW_CHROMA.y, weight) * shadow;
  float limit = min(tone / max(luma - low, EPSILON), (1. - tone) / max(high - luma, EPSILON));
  vec3 rgb = tone + (color - luma) * min(chroma, limit);

  float room = dot(LUMA, color * (1. - color));
  float recovery = weight * min(RECOVERY_LIMIT, RECOVERY_BASE + RECOVERY_GAIN * room);
  vec3 axis = clamp(2. * color - luma - .5 * (high + low), -1., 1.);
  vec3 bend = mix(axis, axis * axis * axis, CUBIC_WEIGHT);
  return rgb + recovery * bend * rgb * (1. - rgb);
}

vec2 shift(vec2 p) {
  vec3 phase = uTime * WIND_RATE + p.yyx * WIND_PHASE;
  float r = min(1., dot(p, p));
  vec2 wind = vec2(WIND.x * sin(phase.x) + WIND.y * sin(phase.y),
                   -WIND.x * cos(phase.z));
  return (wind + uDrift * DRIFT_GAIN) * r;
}

float optical(vec2 weights) {
  return mix(weights.x, weights.y, uCompact);
}

vec4 volume(vec2 p, vec4 profile) {
  float radius = profile.z;
  float r2 = dot(p, p);
  float q = sat(r2 / (radius * radius));
  float d = mix(1., radius * radius, q);
  vec2 slope = p + vec2(p.y, -p.x) * (q * profile.y / radius);
  float z = sqrt((1. - q) * d * d * d + RIM_SOFTNESS * r2);
  return vec4(normalize(vec3(CROWN_HEIGHT * slope, z)), profile.w * q * (2. - q));
}

vec3 lit(vec4 surface, vec2 tangent, float height, float thin, vec2 touch) {
  mat2 turn = rotation();
  vec2 slope = surface.xy * (sqrt(uScene.z * uScene.w) / uScene.zw);
  vec3 normal = normalize(vec3(turn * slope, surface.z));
  float broad = wrappedLight(normal) - MID_LIGHT;
  float rim = pow(sat(1. - normal.z), RIM_POWER);
  float back = sat(dot(normal, FILL));
  float nh = dot(HALF_VECTOR, normal);
  vec2 h = transpose(turn) * (HALF_VECTOR.xy - normal.xy * ((nh + HALF_VECTOR.z) / (1. + normal.z)));
  vec2 angle = vec2(h.x * h.x - h.y * h.y, 2. * h.x * h.y);
  float parallel2 = .5 * (dot(h, h) + dot(tangent, angle));
  float glint = pow(sat(1. - parallel2), GLOSS_POWER) * sat(nh) * sat(nh);

  float relief = (height - MID_HEIGHT) * (1. - DENT_SCATTER * touch.x);
  float shade = optical(OCCLUSION) * surface.w + DENT_SHADE * touch.x + COMB_SHADE * touch.y;
  float scatter = mix(RIM_BASE, 1., back) * (rim + thin * (1. - uCompact));
  float light = broad * optical(BODY_CONTRAST) - shade;
  light += glint * optical(SHEEN) + scatter * optical(RIM_LIGHT);
  return dyeFiber(uColor, light, relief * optical(FIBER_CONTRAST));
}
`;
export { lighting };
