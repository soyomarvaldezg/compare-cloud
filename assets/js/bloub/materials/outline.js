import { EDGE_MARGIN_PIXELS } from "../constants.js";
/** Extra reach in local radii for the die cut, casing and their shadows. */
const OUTLINE_PADDING = 0.28;
/** Scale the print and its eyes together, leaving the player's motion in canvas space. */
function placeOutline(primitives, program, frame, color, pixel, scale) {
    const { transform, body } = frame;
    const pose = {
        ...transform,
        scaleX: transform.scaleX * scale,
        scaleY: transform.scaleY * scale,
    };
    const localPixel = pixel / Math.min(pose.scaleX, pose.scaleY);
    const reach = Math.max(...body.radii) + OUTLINE_PADDING + EDGE_MARGIN_PIXELS * localPixel;
    primitives.place(program, pose, pixel);
    program.set("bounds", 0, 0, reach, reach);
    program.setArray("radii", body.radii, 4);
    program.set("uColor", ...color);
    program.set("uPixel", localPixel);
    return { pose, localPixel };
}
export { placeOutline };
