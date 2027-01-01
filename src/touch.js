// Touch joystick and button, usable together.
import { DOWN, LEFT, RIGHT, SPACE, UP } from "./keys.js";

const DEADZONE = 14,
  MAX_RADIUS = 44, // max knob distance, by index.html sizes
  AXIS_RATIO = 0.42; // short side / long side to count both

// Joystick offset (dx, dy) -> arrow key codes.
export function joystick_directions(dx, dy) {
  const dist = Math.hypot(dx, dy);
  const dirs = new Set();

  if (dist < DEADZONE) return dirs;
  const ax = Math.abs(dx),
    ay = Math.abs(dy);
  const limit = Math.max(ax, ay) * AXIS_RATIO;

  if (ax >= limit) dirs.add(dx < 0 ? LEFT : RIGHT);
  if (ay >= limit) dirs.add(dy < 0 ? UP : DOWN);

  return dirs;
}

// Finger = main pointer? Touch laptops get controls at 1st touch, via enable().
export function detect_touch_device(env = globalThis) {
  return Boolean(env.matchMedia?.("(pointer: coarse)")?.matches);
}

export function create_touch_controls({
  container,
  stick,
  knob,
  action,
  onPress,
  onRelease,
  isReady,
  getActionLabel,
}) {
  let enabled = detect_touch_device();
  let stickId = null;
  let actionId = null;
  const activeDirs = new Set();
  let actionDown = false;
  let visible = false;

  const setKnob = (dx, dy) => {
    knob.style.transform = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)`;
  };

  function applyDirs(next) {
    for (const code of [...activeDirs]) {
      if (!next.has(code)) {
        activeDirs.delete(code);
        onRelease(code);
      }
    }

    for (const code of next) {
      if (!activeDirs.has(code)) {
        activeDirs.add(code);
        onPress(code);
      }
    }
  }

  function releaseStick() {
    stickId = null;
    setKnob(0, 0);
    applyDirs(new Set());
  }

  function releaseAction() {
    actionId = null;

    if (actionDown) {
      actionDown = false;
      action.classList.remove("pressed");
      onRelease(SPACE);
    }
  }

  function releaseAll() {
    releaseStick();
    releaseAction();
  }

  function updateStickFromEvent(event) {
    const rect = stick.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const rawX = event.clientX - cx;
    const rawY = event.clientY - cy;
    const dist = Math.hypot(rawX, rawY);
    const scale = dist > MAX_RADIUS ? MAX_RADIUS / dist : 1;

    setKnob(rawX * scale, rawY * scale);
    applyDirs(joystick_directions(rawX, rawY));
  }

  const onStickDown = (event) => {
    if (stickId !== null) return;
    event.preventDefault();
    event.stopPropagation();
    stickId = event.pointerId;
    stick.setPointerCapture?.(event.pointerId);
    updateStickFromEvent(event);
  };

  const onStickMove = (event) => {
    if (event.pointerId !== stickId) return;
    event.preventDefault();
    updateStickFromEvent(event);
  };

  const onStickUp = (event) => {
    if (event.pointerId !== stickId) return;
    event.preventDefault();
    releaseStick();
  };

  const onActionDown = (event) => {
    if (actionId !== null) return;
    event.preventDefault();
    event.stopPropagation();
    actionId = event.pointerId;
    action.setPointerCapture?.(event.pointerId);
    actionDown = true;
    action.classList.add("pressed");
    onPress(SPACE);
  };

  const onActionUp = (event) => {
    if (event.pointerId !== actionId) return;
    event.preventDefault();
    releaseAction();
  };

  stick.addEventListener("pointerdown", onStickDown);
  stick.addEventListener("pointermove", onStickMove);
  stick.addEventListener("pointerup", onStickUp);
  stick.addEventListener("pointercancel", onStickUp);
  action.addEventListener("pointerdown", onActionDown);
  action.addEventListener("pointerup", onActionUp);
  action.addEventListener("pointercancel", onActionUp);

  function enable() {
    enabled = true;
  }

  function sync(show) {
    const nextVisible = enabled && show;

    if (nextVisible !== visible) {
      visible = nextVisible;
      container.hidden = !visible;
      if (!visible) releaseAll();
    }

    if (visible) {
      const label = getActionLabel();

      if (action.textContent !== label) action.textContent = label;
      action.classList.toggle("ready", isReady());
    }
  }

  return {
    active: () => enabled,
    enable,
    sync,
    releaseAll,
  };
}
