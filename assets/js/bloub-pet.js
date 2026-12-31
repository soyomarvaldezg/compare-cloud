/**
 * Bloub matrix mascots: upgrade the `> o_o` prompt pet to a WebGL avatar.
 *
 * Every root marked `[data-vd-bloub-pet]` is wired independently. The swap
 * only happens after the player reports its first `ready` frame, so the prompt
 * pet stays visible while modules load and remains the fallback when motion is
 * reduced, WebGL 2 is missing, or a material chunk fails to load.
 *
 * Sizing comes from `data-vd-bloub-size` and `data-vd-bloub-compact-size`
 * (viewport at or below 700px); both default to the hero sizes.
 */
const COLOR = "#08829C"; // ValdezData Fiber LEDs, matching the logo teal.
const SHAPE = "squircle";
const MATERIAL = "matrix";
/** Hero click gestures, in order, matching the old prompt pet's three reactions. */
const HERO_GESTURES = ["wink", "nod", "tilt"];
/** Rare hero-only idle gestures; `peek` and `glance` stay subtle at 96px. */
const IDLE_GESTURES = ["peek", "glance"];
/** Randomized gap between idle gestures, in milliseconds (14 to 24 s). */
const IDLE_GESTURE_MIN = 14000;
const IDLE_GESTURE_MAX = 24000;
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const compact = window.matchMedia("(max-width: 700px)");

/** Read a positive pixel size from a data attribute, falling back to `fallback`. */
function readSize(root, key, fallback) {
  const value = Number(root.dataset[key]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** Wire one mascot slot: hero pet or TOC rail pet. */
function setupMascot(root) {
  const canvas = root.querySelector("[data-vd-bloub-canvas]");
  if (!canvas) return;

  // The hero owns a dedicated button; the rail pet sits inside the TOC trigger.
  const ownTrigger = root.querySelector("[data-vd-bloub-trigger]");
  const trigger = ownTrigger || root.closest("button");
  const hero = Boolean(ownTrigger);
  const size = readSize(root, "vdBloubSize", 96);
  const compactSize = readSize(root, "vdBloubCompactSize", 72);

  /** @type {ReturnType<typeof import("./bloub/player/index.js").mountAvatar> | null} */
  let avatar = null;
  /** Generation counter cancels in-flight imports after a teardown. */
  let generation = 0;
  /** Next hero click gesture index; cycles wink, nod, tilt. */
  let clickIndex = 0;
  /** Next idle gesture index; alternates peek and glance. */
  let idleIndex = 0;
  /** Pending hero idle-gesture timer, cleared on teardown. */
  let idleTimer = 0;

  /** Stop the hero idle-gesture timer so hidden/fallback states stay still. */
  function stopIdleGesture() {
    window.clearTimeout(idleTimer);
    idleTimer = 0;
  }

  /** Schedule the next rare hero idle gesture with a random 14-24 s gap. */
  function scheduleIdleGesture() {
    if (!hero || !avatar || idleTimer) return;
    const delay =
      IDLE_GESTURE_MIN +
      Math.random() * (IDLE_GESTURE_MAX - IDLE_GESTURE_MIN);
    idleTimer = window.setTimeout(() => {
      idleTimer = 0;
      if (!avatar) return;
      // Hidden tabs skip the gesture but keep the cadence alive.
      if (!document.hidden) {
        avatar.play(IDLE_GESTURES[idleIndex % IDLE_GESTURES.length]);
        idleIndex += 1;
      }
      scheduleIdleGesture();
    }, delay);
  }

  /** Restore the prompt pet and release the WebGL context. */
  function teardown() {
    generation += 1;
    stopIdleGesture();
    root.classList.remove("is-bloub");
    avatar?.destroy();
    avatar = null;
  }

  /** Reveal the canvas only once the avatar has actually drawn. */
  function showBloub() {
    root.classList.add("is-bloub");
    scheduleIdleGesture();
  }

  /** Failed material or context falls back to the prompt pet instead of an empty slot. */
  function onRenderStatus(status) {
    if (status === "ready") showBloub();
    else if (status === "error" || status === "unavailable") teardown();
  }

  /** A failed material chunk also restores the prompt pet. */
  function onMaterialError() {
    teardown();
  }

  /**
   * Avatar options for the current viewport. `update()` replaces the whole
   * configuration, so callers must spread these fields on every update.
   */
  function options() {
    return {
      shape: SHAPE,
      material: MATERIAL,
      color: COLOR,
      theme: "dark",
      state: "idle",
      follow: true,
      size: compact.matches ? compactSize : size,
      onRenderStatus,
      onMaterialError,
    };
  }

  /** Import the player on demand and mount it on the hidden canvas. */
  async function mount() {
    if (!canvas || avatar || reduceMotion.matches) return;
    const mine = ++generation;
    let mountAvatar;
    try {
      ({ mountAvatar } = await import("./bloub/player/index.js"));
    } catch {
      // Import failure (offline, blocked module) keeps the prompt pet.
      return;
    }
    // A preference change or teardown may have happened while importing.
    if (mine !== generation || reduceMotion.matches) return;

    try {
      avatar = mountAvatar(canvas, options());
    } catch {
      teardown();
    }
  }

  // Hero clicks cycle wink -> nod -> tilt; rail clicks glance toward the
  // contents panel when opening it and nod when closing. Native button
  // activation (Enter/Space) fires the same click event.
  if (trigger && hero) {
    trigger.addEventListener("click", () => {
      if (!avatar) return;
      avatar.play(HERO_GESTURES[clickIndex % HERO_GESTURES.length]);
      clickIndex += 1;
    });
  } else if (trigger) {
    trigger.addEventListener("click", () => {
      // Wait one microtask so toc-rail.js has toggled the panel's hidden state.
      queueMicrotask(() => {
        if (!avatar) return;
        const panelId = trigger.getAttribute("aria-controls");
        const panel = panelId ? document.getElementById(panelId) : null;
        if (panel && !panel.hidden) avatar.play("glance", "right");
        else avatar.play("nod");
      });
    });
  }

  // Update the canvas side when crossing the mobile breakpoint.
  compact.addEventListener("change", () => {
    if (!avatar) return;
    avatar.update(options());
  });

  // Honor live changes to the motion preference without a reload.
  reduceMotion.addEventListener("change", () => {
    if (reduceMotion.matches) teardown();
    else mount();
  });

  mount();
}

for (const root of document.querySelectorAll("[data-vd-bloub-pet]")) {
  setupMascot(root);
}
