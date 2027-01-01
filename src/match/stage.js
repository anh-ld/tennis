// Where things on the court are on the screen. What is further away is smaller.
import { COURT_H } from "./physics.js";

const OX = 300,
  OY = 300;
const SCALE = 60; // percent of a player's clip at the net

// src/match/rules.js also weakens stretched shots by TALL and LIFT.
export const CLIP_TALL = 90; // how tall a player is, in a clip's own units
export const TALL = (CLIP_TALL * SCALE) / 100; // and in court units
export const LIFT = 10; // the height added to a ball for the figures, in their units, so that the racket meets it where it is drawn
export const FOOT = 9; // where a player's feet stand in their clip
export const NET_Y = OY;
export const PITCH = 0.42; // how far from above the court is seen
export const SCREEN = { x: OX, y: OY, far: COURT_H * 10 }; // the middle, and how far away everything would be a point
export const MARGIN = 120; // around the stage in a picture of the ground
export const SIZE = 2 * OX + 2 * MARGIN; // and that picture's side
export const EVERYWHERE = [-1000, -700, 2600, 2000]; // past the edges of any window
const depth = (vy) => 1 + vy / SCREEN.far;

// The shader of src/match/turf.js and the blots of src/match/court.js go by the same formula.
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
