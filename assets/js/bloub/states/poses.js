import { validEye } from "../catalog/expressions.js";
import { TAU } from "../constants.js";
import { blendEyes, eye, eyePair } from "../geometry/face.js";
import { lerp, pulse } from "../math.js";
import { checkFields, checkNumber } from "../validation.js";
/** Fractions of a blink before its peak, held shut, and after the peak. */
const BLINK_CLOSE = 0.36;
const BLINK_HOLD = 0.09;
const BLINK_OPEN = 1 - BLINK_CLOSE;
/** Clip fractions at full takeover and the start of release. */
const TAKEOVER_PEAK = 0.23;
const TAKEOVER_RELEASE = 0.64;
/** Proportional changes at full eye lift, plus separation in body radii. */
const LIFT = { smileBend: 0.08, smileWidth: 0.06, round: 0.14, height: 0.22, gap: 0.035 };
/** Blink dimensions in body radii and fractions of resting width and tilt. */
const BLINK = { minWidth: 0.283, height: 0.092, widthScale: 0.98, tiltScale: 0.22 };
/** Fractions of a smiling eye's dimensions and curvature when closed. */
const SMILE_BLINK = { scale: 0.94, bend: 0.89 };
/** Closed lids in body radii with tilt in degrees. */
const DROWSY = eye(0.417, 0.108, 0, -0.08, 0.019);
const WINK = eyePair(0.404, 0.1, 8, 0.071, 0.044);
const NARROW_WINK = eyePair(0.29, 0.086, 5, 0.012, 0.052);
/** Neutral stance in body radii, degrees and unitless weights. */
const NEUTRAL = { x: 0, y: 0, turn: 0, squash: 0, scale: 1, ground: 0 };
/** Sleeping eye spacing and lid dimensions in body radii. */
const SLEEP_GAP = 0.582;
const SLEEP_EYES = eyePair(0.433, 0.106, 0, -0.097, 0.018);
/** Fixed lid shapes in body radii for action peaks. */
const LIDS = {
    reach: eye(0.405, 0.105, 0, -0.028, 0.021),
    grin: eye(0.411, 0.11, 0, 0.083, 0.007),
    peek: eye(0.336, 0.096, 0, -0.026, 0.04),
};
function createPose(appearance, profile, time) {
    const { look } = appearance;
    const { expression, gain } = profile;
    const { progress, duration, elapsed, takeover } = time;
    const bump = (start, peak, release, end) => pulse(progress, start, peak, release, end);
    const wave = (phase = 0, cycles = 1) => (1 - Math.cos(TAU * (cycles * progress + phase))) / 2;
    const base = appearance.stance ?? NEUTRAL;
    const strength = appearance.stance ? bump(0, TAKEOVER_PEAK, TAKEOVER_RELEASE, 1) : 1;
    const displacement = takeover * strength;
    const keep = 1 - displacement;
    /** Numeric ground targets ease back to the live loop. Plant locks the current foot. */
    function move({ x = 0, y = 0, turn = 0, squash = 0, scale = 1, ground = base.ground }, groundWeight = appearance.stance ? takeover : 1) {
        const planted = ground === "plant";
        if (planted && progress === 0) {
            return;
        }
        const offset = planted ? (appearance.footOffset?.() ?? 0) : base.y * keep;
        frame.stance = {
            x: x * gain + base.x * keep,
            y: y * gain + offset,
            turn: turn * gain + base.turn * keep,
            squash: squash * gain + base.squash * keep,
            scale: lerp(1, scale, gain) * lerp(base.scale, 1, displacement),
            ground: planted ? 1 : lerp(base.ground, ground, groundWeight * strength),
        };
    }
    function aim(yaw, pitch, weight = 1, roll = frame.gaze.roll) {
        const { gaze } = frame;
        frame.gaze = {
            yaw: lerp(gaze.yaw, yaw, weight),
            pitch: lerp(gaze.pitch, pitch, weight),
            roll: lerp(gaze.roll, roll, weight),
        };
    }
    function changeEyes(change) {
        const { eyes } = frame;
        frame.eyes = [change(eyes[0], 0), change(eyes[1], 1)];
    }
    function liftEyes(amount, widen = 0) {
        changeEyes((shape) => {
            if (expression === "smile") {
                return {
                    ...shape,
                    bend: (shape.bend ?? 0) * (1 + LIFT.smileBend * amount),
                    width: shape.width * (1 + LIFT.smileWidth * amount),
                };
            }
            const round = expression === "surprise";
            return {
                ...shape,
                width: shape.width * (1 + (round ? LIFT.round : widen) * amount),
                height: shape.height * (1 + (round ? LIFT.round : LIFT.height) * amount),
            };
        });
        frame.gap += LIFT.gap * amount;
    }
    function closedEye(shape, index, mode) {
        if (mode === "wink") {
            if (expression === "smile" || expression === "drowsy" || expression === "unsure") {
                const lid = NARROW_WINK[index];
                return { ...lid, dy: (shape.dy ?? 0) + (lid.dy ?? 0) };
            }
            return WINK[index];
        }
        if (mode !== "blink") {
            return LIDS[mode];
        }
        if (profile.blink) {
            const target = profile.blink(shape, index === 0 ? "left" : "right");
            if (!validEye(target)) {
                throw new RangeError("Invalid blink target");
            }
            return target;
        }
        if (expression === "smile") {
            return {
                ...shape,
                width: shape.width * SMILE_BLINK.scale,
                height: shape.height * SMILE_BLINK.scale,
                bend: (shape.bend ?? 0) * SMILE_BLINK.bend,
            };
        }
        if (expression === "drowsy") {
            return { ...DROWSY, dy: (shape.dy ?? 0) + (DROWSY.dy ?? 0) };
        }
        return eye(Math.max(BLINK.minWidth, shape.width * BLINK.widthScale), BLINK.height, shape.tilt * BLINK.tiltScale, 0, shape.dy);
    }
    function shut(amount, which = -1, mode = "blink") {
        if (amount > 0) {
            changeEyes((shape, index) => which === -1 || index === which
                ? blendEyes(shape, closedEye(shape, index, mode), amount)
                : shape);
        }
    }
    function blink(peak, blinkDuration, period = duration) {
        const clock = elapsed % period;
        const start = peak - BLINK_CLOSE * blinkDuration;
        // Skip a whole competing blink. A blink already in flight can finish opening.
        if (appearance.suppressBlink?.(start - clock)) {
            return 0;
        }
        return (pulse(clock, start, peak, peak + BLINK_HOLD * blinkDuration, peak + BLINK_OPEN * blinkDuration) * look.blink);
    }
    const frame = {
        gaze: appearance.gaze,
        eyes: appearance.eyes,
        gap: appearance.gap,
        stance: base,
        look,
        expression,
        get direction() {
            if (appearance.direction === undefined) {
                throw new TypeError("Only actions have a direction");
            }
            return appearance.direction;
        },
        level: appearance.level,
        input: appearance.input ?? 0,
        idleOffset: appearance.idleOffset ?? 0,
        gain,
        bump,
        wave,
        move,
        aim,
        changeEyes,
        liftEyes,
        shut,
        blink,
        scheduleBlink(timing) {
            checkFields(timing, ["at", "duration"], "blink");
            const blinkDuration = checkNumber(timing.duration, "blink duration", Number.MIN_VALUE, duration);
            const peak = checkNumber(timing.at, "blink peak", blinkDuration * BLINK_CLOSE, duration - blinkDuration * BLINK_OPEN);
            shut(blink(peak, blinkDuration));
        },
        rest() {
            frame.eyes = SLEEP_EYES;
            frame.gap = SLEEP_GAP;
        },
    };
    return frame;
}
export { createPose };
