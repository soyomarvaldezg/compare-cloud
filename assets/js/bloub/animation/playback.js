import { sameExpression, sameGaze } from "../catalog/expressions.js";
import { APPEARANCE_DURATION } from "../constants.js";
import { footOffset } from "../geometry/body.js";
import { blendGaze } from "../geometry/face.js";
import { blendShapes } from "../geometry/shape.js";
import { ease, ramp } from "../math.js";
import { NATURAL_LOOK } from "../states/gaze.js";
import { resolveAction } from "../states/index.js";
import { createLoop } from "./loop.js";
import { blendPoses, capturePose, renderFrame } from "./snapshot.js";
import { appearanceWeight, createTween } from "./tween.js";
/** Shared timeline for validated inputs from the player and the headless engine. */
function createPlaybackEngine(options) {
    const { shape, face, idleOffset = 0 } = options;
    const shapes = createTween(shape, blendShapes);
    const gaze = createTween(face.gaze, blendGaze);
    let character = face;
    let expressionFade;
    let look = NATURAL_LOOK;
    let targetX = 0;
    let lean;
    let active = createLoop(options.state, options.now ?? 0, idleOffset);
    let departure;
    let gesture;
    function outgoingAt(now) {
        return now < active.morphEnd ? departure : undefined;
    }
    function hasCapturedGesture(outgoing) {
        return !!outgoing && "snapshot" in outgoing && outgoing.hasGesture;
    }
    function gestureAt(now) {
        return gesture && (gesture.audioTime ?? now) < gesture.startedAt + gesture.duration
            ? gesture
            : undefined;
    }
    function fadeAt(now) {
        return expressionFade && now < expressionFade.start + APPEARANCE_DURATION
            ? expressionFade
            : undefined;
    }
    function appearanceAt(now, rest = character) {
        return { character: rest, eyes: rest.eyes, gap: rest.gap, gaze: gaze.at(now), look };
    }
    function stateAt(now, rest, previous, voice = active.voiceAt(now)) {
        const input = appearanceAt(now, rest);
        const arriving = active.pose(now, input, voice);
        if (!previous) {
            return arriving;
        }
        const leaving = "snapshot" in previous ? previous.snapshot(arriving.gaze) : previous.pose(now, input);
        return blendPoses(leaving, arriving, ease(now, active.startedAt, active.morphEnd));
    }
    function loopAt(now, previous, voice = active.voiceAt(now)) {
        const arriving = stateAt(now, character, previous, voice);
        const fade = fadeAt(now);
        if (!fade) {
            return arriving;
        }
        const { from } = fade;
        const interrupted = typeof from === "function";
        const leaving = interrupted ? from(arriving.gaze) : stateAt(now, from, previous, voice);
        return blendPoses(leaving, arriving, appearanceWeight(now, fade.start, interrupted));
    }
    function baseAt(now) {
        const voice = active.voiceAt(now);
        const base = loopAt(now, outgoingAt(now), voice);
        return { base, voice, silhouette: shapes.at(now) };
    }
    function visibleAt(now, { base, voice, silhouette } = baseAt(now)) {
        const action = gestureAt(now);
        if (!action) {
            return base;
        }
        // Pose the action on the live eyes and stance. Only authored channels change.
        const { clip, duration, interrupted, direction } = action;
        const elapsed = (action.audioTime ?? now) - action.startedAt;
        const phase = elapsed / duration;
        const accent = clip.pose(phase * clip.duration, {
            ...base,
            footOffset: () => footOffset(silhouette, base.stance, lean),
            look,
            direction,
            character: action.character,
            ...voice,
        });
        if (interrupted && elapsed < interrupted.duration) {
            // Cubic easing limits the peak speed of the handoff.
            const u = ramp(elapsed, 0, interrupted.duration);
            return blendPoses(interrupted.pose(base.gaze), accent, u * u * (3 - 2 * u));
        }
        return accent;
    }
    function fixedDirection(clip, side) {
        if (!clip.direction) {
            return 1;
        }
        if (side) {
            return side === "left" ? -1 : 1;
        }
        if (active.state.follow && targetX !== 0) {
            return targetX < 0 ? -1 : 1;
        }
    }
    function play(clip, now, side, audio) {
        if (!active.state.allowActions) {
            return;
        }
        const playing = gestureAt(now);
        // Repeated speech beats must let the head rise before the next dip.
        if (active.state.id === "speak" && clip.id === "nod" && playing?.clip === clip) {
            return;
        }
        const duration = clip.durationFor(character);
        if (!Number.isFinite(duration) || duration <= 0) {
            throw new RangeError("Invalid action duration");
        }
        const previous = outgoingAt(now);
        const releasing = hasCapturedGesture(previous);
        const handoff = clip.morph > 0 && (releasing || !!playing);
        let direction = fixedDirection(clip, side);
        let frame;
        let interrupted;
        if (!direction || handoff) {
            frame = baseAt(now);
            const visible = visibleAt(now, frame);
            const facingLeft = visible.gaze.yaw < 0;
            const turnLeft = clip.direction === "opposite" ? !facingLeft : facingLeft;
            direction ??= turnLeft ? -1 : 1;
            if (releasing) {
                frame.base = loopAt(now, undefined, frame.voice);
            }
            if (handoff) {
                const remaining = releasing ? active.morphEnd - now : 0;
                interrupted = {
                    pose: capturePose(visible, frame.base.gaze),
                    duration: Math.min(Math.max(clip.morph, remaining), duration * clip.handoffLimit),
                };
            }
        }
        // A captured gesture must blend out only once.
        if (releasing) {
            departure = undefined;
        }
        const protection = clip.protectBlink;
        const until = protection ? now + duration * protection.until + (protection.tail ?? 0) : now;
        active.protect(now, until);
        if (previous && "protect" in previous) {
            previous.protect(now, until);
        }
        gesture = {
            clip,
            duration,
            direction,
            character,
            interrupted,
            startedAt: audio?.start ?? now,
            audioTime: audio?.time,
        };
        return frame;
    }
    function syncAccent(now, time, onset) {
        if (gesture?.audioTime !== undefined) {
            if (time === undefined) {
                const elapsed = gesture.audioTime - gesture.startedAt;
                gesture = { ...gesture, startedAt: now - elapsed, audioTime: undefined };
            }
            else if (time < gesture.audioTime) {
                gesture = undefined;
            }
            else {
                gesture.audioTime = time;
            }
        }
        if (time !== undefined && onset !== undefined && !gestureAt(now)) {
            play(resolveAction("nod"), now, undefined, { start: onset, time });
        }
    }
    function setState(next, now, level) {
        const incoming = createLoop(next, now, idleOffset, level);
        const previous = outgoingAt(now);
        const playing = gestureAt(now);
        // Only live expressions can follow a new loop. A snapshot owns the whole stance.
        if (playing || previous || typeof fadeAt(now)?.from === "function") {
            const visible = next.morph > 0 ? visibleAt(now) : undefined;
            departure = visible && {
                snapshot: capturePose(visible, incoming.pose(now, appearanceAt(now)).gaze),
                hasGesture: !!playing || hasCapturedGesture(previous),
            };
            expressionFade = undefined;
        }
        else {
            departure = next.morph > 0 ? active.leave(now) : undefined;
        }
        gesture = undefined;
        active = incoming;
    }
    function setLook(next, horizontal = next.mix > 0 ? next.yaw : 0, tilt) {
        look = next;
        targetX = horizontal;
        lean = tilt;
    }
    function setFace(next, now) {
        if (next === character) {
            return;
        }
        if (!sameExpression(character, next)) {
            expressionFade =
                now === undefined ? undefined : { start: now, from: previousExpression(next, now) };
        }
        if (!sameGaze(character.gaze, next.gaze)) {
            gaze.redirect(next.gaze, now);
        }
        character = next;
    }
    function previousExpression(next, now) {
        if (!fadeAt(now)) {
            return character;
        }
        const previous = outgoingAt(now);
        return capturePose(loopAt(now, previous), stateAt(now, next, previous).gaze);
    }
    function setLevel(next, now) {
        active.setLevel(next, now);
    }
    function sample(now, size, action, side) {
        // A player trigger and its first frame share one sample of the live loop.
        const frame = (action && play(action, now, side)) ?? baseAt(now);
        return renderFrame(visibleAt(now, frame), frame.silhouette, size, lean);
    }
    return {
        syncAccent,
        setState,
        play,
        setShape: shapes.redirect,
        setFace,
        setLook,
        setLevel,
        sample,
    };
}
export { createPlaybackEngine };
