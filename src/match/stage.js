// Court -> screen. Farther = smaller.
import { COURT_H } from "./physics.js";

const OX = 300,
  OY = 300;
const SCALE = 60; // % clip size at the net

// TALL and LIFT also weaken stretched shots in rules.js.
export const CLIP_TALL = 90; // player height, clip units
export const TALL = (CLIP_TALL * SCALE) / 100; // player height, court units
export const LIFT = 10; // ball height offset for figures, their units, so the racket meets it as drawn
export const FOOT = 9; // feet in the player clip
export const NET_Y = OY;
export const PITCH = 0.42; // view from above
export const SCREEN = { x: OX, y: OY, far: COURT_H * 10 }; // middle, vanishing distance
export const MARGIN = 120; // ground picture margin
export const SIZE = 2 * OX + 2 * MARGIN; // ground picture side
export const EVERYWHERE = [-1000, -700, 2600, 2000]; // past any window's edges
const depth = (vy) => 1 + vy / SCREEN.far;

// Same formula in turf.js's shader and court.js's blots.
export const on_screen = (vx, vy) => [OX + vx * depth(vy), OY + vy / 2];

export function place_player(mc) {
  const per = depth(mc.vy);

  [mc._x, mc._y] = on_screen(mc.vx, mc.vy);
  mc._yscale = SCALE * per * mc.build[1];
  mc._xscale = SCALE * per * mc.build[0] * mc.hand;
}

export function burst(clip, { _x, _y }, width = 100, height = width) {
  Object.assign(clip, { _x, _y, _xscale: width, _yscale: height });
  clip.gotoAndPlay(2);
}

export function place_ball(ball, shadow) {
  const per = depth(ball.vy);

  [shadow._x, shadow._y] = on_screen(ball.vx, ball.vy);
  ball._x = shadow._x;
  ball._y = shadow._y - ball.vh * per;
  ball._xscale = ball._yscale = 100 * per;
}
