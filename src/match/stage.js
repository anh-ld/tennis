// Where things on the court are on the screen. What is further away is smaller.
import { COURT_H } from './physics.js';

const OX = 300, OY = 300;
const SCALE = 60; // percent of a player's clip at the net
export const CLIP_TALL = 90; // how tall a player is, in a clip's own units
export const TALL = (CLIP_TALL * SCALE) / 100; // and in court units
export const FOOT = 9; // where a player's feet stand in their clip
export const NET_Y = OY;
export const PITCH = 0.42; // how far from above the court is seen
export const SCREEN = { x: OX, y: OY, far: COURT_H * 10 }; // the middle, and how far away everything would be a point
const depth = (vy) => 1 + vy / SCREEN.far;

export const on_screen = (vx, vy) => [OX + vx * depth(vy), OY + vy / 2];

export function place_player(mc) {
  const per = depth(mc.vy);
  mc._x = OX + mc.vx * per;
  mc._y = OY + mc.vy / 2;
  mc._yscale = SCALE * per * mc.build[1];
  mc._xscale = SCALE * per * mc.build[0] * mc.hand;
}

// Plays a cloud of dust or a spark at a place.
export function burst(clip, { _x, _y }, width = 100, height = width) {
  Object.assign(clip, { _x, _y, _xscale: width, _yscale: height });
  clip.gotoAndPlay(2);
}

export function place_ball(ball, shadow) {
  const per = depth(ball.vy);
  shadow._x = OX + ball.vx * per;
  shadow._y = OY + ball.vy / 2;
  ball._x = shadow._x;
  ball._y = shadow._y - ball.vh * per;
  ball._xscale = ball._yscale = 100 * per;
}
