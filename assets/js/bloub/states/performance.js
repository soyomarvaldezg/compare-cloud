import { presetOf, styleOf } from "../catalog/expressions.js";
/** Action duration and travel multipliers, followed by combinations with softer accents. */
const profiles = {
    natural: { time: 1, energy: 1, soft: [] },
    focus: { time: 0.81, energy: 0.84, soft: ["startle", "hop"] },
    curious: { time: 1.08, energy: 1.11, soft: ["hop"] },
    unsure: { time: 1.09, energy: 0.88, soft: ["work", "startle", "stretch"] },
    smile: { time: 0.96, energy: 0.96, soft: ["think", "shake", "startle", "wink", "stretch"] },
    surprise: { time: 0.9, energy: 0.9, soft: ["idle", "think", "speak", "nod", "shake", "laugh"] },
    concern: { time: 1.18, energy: 0.78, soft: ["work", "startle", "laugh"] },
    firm: { time: 0.94, energy: 0.91, soft: [] },
    drowsy: { time: 1.24, energy: 0.76, soft: ["nod", "tilt"] },
};
/** Travel and time multipliers for a restrained performance. */
const SOFT_GAIN = 0.68;
const SOFT_TIME = 1.08;
function performanceFor(face, id, loop, adapt = true) {
    const style = styleOf(face);
    const expression = style?.preset ?? presetOf(face);
    const profile = profiles[expression];
    const soft = profile.soft.some((item) => item === id);
    return {
        expression,
        blink: style?.blink,
        gain: !adapt ? 1 : (loop ? 1 : (style?.amplitude ?? profile.energy)) * (soft ? SOFT_GAIN : 1),
        time: loop || !adapt ? 1 : (style?.durationScale ?? profile.time) * (soft ? SOFT_TIME : 1),
    };
}
export { performanceFor };
