import { VIEW_EXTENT } from "../../constants.js";
import { ease, lerp } from "../../math.js";
import { createProgram } from "../../webgl/program.js";
import { quadVertex } from "../../webgl/shaders/quad.vert.js";
import { placeOutline } from "../outline.js";
import { bodyFragment } from "./body.frag.js";
import { eyeFragment } from "./eyes.frag.js";
/** Fraction of the body scale remaining inside the display casing. */
const BODY_SCALE = 0.972;
/** Maximum columns per reference diameter and minimum pitch in CSS pixels. */
const COLUMNS = 56;
const MIN_PITCH = 2.3;
/** Fade from a continuous eye to resolved emitters across this range of cells per radius. */
const ICON_GRID = 6;
const FULL_GRID = 16;
/** Minimum and full resolution in device pixels per cell. */
const MIN_PIXELS = 1.4;
const FULL_PIXELS = 3.1;
/** Eye bloom extent in body radii. Covers BLOOM_RADIUS in eyes.frag.ts. */
const EYE_PADDING = 0.12;
/** Cool white and ice blue diodes for black and white ink, in display RGB. */
const COOL_WHITE = [0.69, 0.84, 1];
const ICE = [0.32, 0.73, 1];
/** Distance from either end of the gray ramp to the silver finish, in display RGB. */
const INK_FADE = 0.34;
/** Silver diode intensity range, in display RGB. */
const SILVER_LOW = 0.66;
const SILVER_HIGH = 0.92;
/** RGB channel spreads where the cool finish ends and the dye takes over fully. */
const INK_CHROMA = 0.045;
const FULL_CHROMA = 0.08;
/** Channel spread in display RGB above which the bright core needs no tint compensation. */
const PASTEL_CHROMA = 0.16;
/** Minimum fractions of peak LED output and panel tint for dark pigments. */
const LIGHT_FLOOR = 0.68;
const PANEL_FLOOR = 0.4;
/** Keep dark hues luminous without erasing their intensity differences. */
function emission(color) {
    const peak = Math.max(...color);
    const low = Math.min(...color);
    const value = (peak + low) / 2;
    const spread = peak - low;
    const ink = 1 - ease(spread, 0, INK_CHROMA);
    const black = ink * (1 - ease(value, 0, INK_FADE));
    const white = ink * ease(value, 1 - INK_FADE, 1);
    const silver = (1 - black - white) * lerp(SILVER_LOW, SILVER_HIGH, value);
    const chroma = ease(spread, 0, FULL_CHROMA);
    const gain = peak === 0 ? 0 : lerp(LIGHT_FLOOR, 1, peak) / peak;
    const pastel = low * (1 - ease(spread, 0, PASTEL_CHROMA));
    function channel(i) {
        const neutral = COOL_WHITE[i] * black + ICE[i] * white + silver;
        const dye = color[i] * gain - (peak - color[i]) * pastel;
        return lerp(neutral, dye, chroma);
    }
    return [channel(0), channel(1), channel(2)];
}
/** Keep the lattice fixed in body space while the avatar squashes, turns or blinks. */
function gridPitch(size) {
    return Math.hypot(2 / COLUMNS, (MIN_PITCH * VIEW_EXTENT) / (size * BODY_SCALE));
}
function createMatrix(gl, primitives) {
    const body = createProgram(gl, quadVertex, bodyFragment);
    let eyes;
    try {
        eyes = createProgram(gl, quadVertex, eyeFragment);
    }
    catch (error) {
        body.dispose();
        throw error;
    }
    function drawBody(frame, colors, pixel, input) {
        const color = emission(colors.body);
        const tint = lerp(PANEL_FLOOR, 1, Math.max(...colors.body));
        const panel = [color[0] * tint, color[1] * tint, color[2] * tint];
        const { pose, localPixel } = placeOutline(primitives, body, frame, panel, pixel, BODY_SCALE);
        const pitch = gridPitch(input.size);
        const sampling = ease(pitch / localPixel, MIN_PIXELS, FULL_PIXELS);
        const detail = ease(1 / pitch, ICON_GRID, FULL_GRID) * sampling;
        body.set("uGrid", pitch, localPixel / pitch, sampling);
        body.set("uRoll", pose.roll);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        if (frame.eyes.length) {
            primitives.place(eyes, pose, pixel);
            eyes.set("uGrid", pitch, localPixel / pitch, detail);
            for (const eye of frame.eyes) {
                primitives.uploadPath(eyes, eye.points, EYE_PADDING + localPixel);
                eyes.set("tint", ...color);
                gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
            }
        }
    }
    function dispose() {
        eyes.dispose();
        body.dispose();
    }
    return { drawBody, dispose };
}
export { createMatrix };
