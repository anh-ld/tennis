// Ball flight, bounce and hits, shared by match, computer and figures.
import { COURTS } from "../courts.js";

export const COURT_W = 180,
  COURT_H = 360,
  SERVE_H = 200,
  NET_H = 40;
export const NEUTRAL = 6; // skill with no effect
// Service half: [left, right].
const service_half = (serve_pos, side) =>
  (side === 0) === serve_pos > 0 ? [-COURT_W, 0] : [0, COURT_W];

// Target: [left, right, near, far], near and far from the net.
export const target_area = (serve, serve_pos, side) =>
  serve
    ? [...service_half(serve_pos, side), SERVE_H / 2, SERVE_H]
    : [-COURT_W, COURT_W, COURT_H / 3, COURT_H];
// Valid landing: [left, right, far from net]. side: hitter.
export const landing_box = (serve, serve_pos, side) =>
  serve
    ? [...service_half(serve_pos, side), SERVE_H]
    : [-COURT_W, COURT_W, COURT_H];
// Distance past the net for `side`'s ball. < 0 = not crossed.
export const past_net = (side, vy) => (side === 0 ? -vy : vy);

// On the line = in.
export function is_out({ vx, vy }, side, serve, serve_pos) {
  const [x1, x2, far] = landing_box(serve, serve_pos, side);
  const forward = past_net(side, vy);

  return vx < x1 || vx > x2 || forward < 0 || forward > far;
}

export const NEAREST = 20; // min distance to the net
const LINE = 7; // counts as on the line

export function on_line({ vx, vy }, serve) {
  const near = (a, b) => Math.abs(a - b) < LINE;

  return (
    near(Math.abs(vy), serve ? SERVE_H : COURT_H) ||
    near(Math.abs(vx), COURT_W) ||
    (serve && near(vx, 0))
  );
}

const GRAVITY = 0.8;
const HEIGHT_PER_SPIN = 0.03,
  SPEED_PER_SPIN = 0.02;

export const SWING = 3; // steps, swing start to hit
export const TOSS_AT = 7; // toss step when the ball leaves the hand
export const SERVE_FROM = TOSS_AT + 1; // toss steps before Space serves

export const FORE = 1,
  BACK = 2,
  SMASH = 3;
export const WIDEST = 60; // sideways racket reach
const ZONES = {
  [FORE]: [-10, WIDEST],
  [BACK]: [-WIDEST, 10],
  [SMASH]: [-30, 50],
}; // contact x of each

export const HIT_Y1 = -120,
  HIT_Y2 = 80,
  HIT_Z = 120;
const SMASH_H = 70;

// Moves the ball 1 step. Returns whether it bounced.
export function move(ball, court) {
  ball.vh += ball.up - ball.down;
  const bounced = ball.vh < 0;

  if (bounced) {
    // Surface and spin: 1st bounce only. Later = hard court.
    const first = ball.bound === 0;
    const {
      height: [hn, hd],
      speed: [sn, sd],
    } = first ? court : COURTS.hard;
    const spin = first ? ball.spin - NEUTRAL : 0;
    const kick = (1 + HEIGHT_PER_SPIN * spin) * (first ? ball.kick : 1);
    const jump = 1 + SPEED_PER_SPIN * spin;

    if (first) ball.lift = ((hn * 3) / (hd * 2)) * kick;
    ball.up = (((ball.down - ball.up) * hn) / hd) * kick;
    if (ball.up < 1.3) ball.moving = 0;
    ball.down = 0;
    ball.vh = 0;
    ball.ax = ((ball.ax * sn) / sd) * jump;
    ball.ay = ((ball.ay * sn) / sd) * jump;
    ball.bound++;
  } else {
    ball.down += GRAVITY;

    if (court.wind && ball.bound < 2) {
      ball.ax += court.wind.x;
      ball.ay += court.wind.y;
    }
  }

  ball.vx += ball.ax;
  ball.vy += ball.ay;

  return bounced;
}

// Ball places per step, to the 2nd bounce.
export function flight(
  { vx, vy, vh, ax, ay, up, down, bound = 0, moving = 1, spin, kick, lift = 1 },
  court,
  steps = 70,
) {
  const ball = {
    vx,
    vy,
    vh,
    ax,
    ay,
    up,
    down,
    bound,
    moving,
    spin,
    kick,
    lift,
  };
  const path = [{ vx, vy, vh, bound, lift }];

  while (path.length < steps && ball.moving && ball.bound < 2) {
    const bounce = move(ball, court) && ball.bound === 1;

    path.push({
      vx: ball.vx,
      vy: ball.vy,
      vh: ball.vh,
      bound: ball.bound,
      bounce,
      lift: ball.lift,
    });
  }

  return path;
}

// Higher bounce = higher smash. Height ~ bounce speed².
const smash_height = (ball) =>
  ball.bound > 0 ? SMASH_H * ball.lift ** 2 : SMASH_H;

// Stroke and zone if swung now at x. side: 1 = racket arm to +x, -1 mirrors.
export function stroke_at(ball, x, side) {
  const zone = (stroke) =>
    side > 0 ? ZONES[stroke] : [-ZONES[stroke][1], -ZONES[stroke][0]];
  const ahead = ball.vx + ball.ax * 2,
    [smash1, smash2] = zone(SMASH);
  const smash =
    ball.vh > smash_height(ball) && ahead > x + smash1 && ahead < x + smash2;
  const stroke_type = smash
    ? SMASH
    : side * (ball.vx + ball.ax * SWING - x) < 0
      ? BACK
      : FORE;
  const [hit_x1, hit_x2] = zone(stroke_type);

  return { stroke_type, hit_x1, hit_x2 };
}

// Racket meets ball now? reach: added on both sides.
export const meets = (
  ball,
  { vx, vy, hit_x1, hit_x2, hit_y1, hit_y2 },
  reach,
) =>
  ball.vx >= vx + hit_x1 - reach &&
  ball.vx <= vx + hit_x2 + reach &&
  ball.vy >= vy + hit_y1 &&
  ball.vy <= vy + hit_y2 &&
  ball.vh <= HIT_Z;

// Would a swing now hit? path: flight.
export const can_hit = (me, ball, path) =>
  !!path[SWING] &&
  meets(
    path[SWING],
    {
      vx: me.vx,
      vy: me.vy,
      ...stroke_at(ball, me.vx, me.hand),
      hit_y1: HIT_Y1,
      hit_y2: HIT_Y2,
    },
    me.trait.reach ?? 0,
  );

// Still in the air when a swing now would hit?
export const airborne_at_hit = (ball) =>
  ball.vh + SWING * (ball.up - ball.down - GRAVITY) >= 0;

const fall_in = (steps) => (steps * (steps - 1) * GRAVITY) / 2;

function clears_net(ball, sy, speed, distance, side) {
  const steps = distance / speed;
  const ay = sy / steps;
  const up = (fall_in(steps) - ball.vh) / steps;
  let down = 0;
  let { vy, vh } = ball;

  while (true) {
    vh += up - down;
    down += GRAVITY;
    vy += ay;
    if (vh < 0) return false;
    if ((side === 0 && vy < 0) || (side === 1 && vy > 0))
      return vh > NET_H + 10;
  }
}

// Speed to clear the net. factor > 1 never slows, < 1 never speeds up.
function clearing_speed(clears, max_speed, factor, serve) {
  // Max 5 tries.
  const original = (max) => {
    let speed;

    for (let i = 0; i < 5; i++) {
      speed = Math.max(max - i * 4, 4);
      if (clears(speed)) break;
    }

    return speed;
  };

  const plain = original(max_speed);

  if (factor === 1) return plain;
  if (factor < 1) return Math.min(plain, original(max_speed * factor));
  // Serves are too flat to clear at any speed; the search would drop the boost.
  if (serve) return plain * factor;
  let speed = max_speed * factor;

  while (speed > plain && !clears(speed)) speed--;

  return Math.max(speed, plain);
}

// Ball leaving for (dx, dy), hit by `side`.
export function launch(ball, dx, dy, { side, max_speed, factor, serve, wind }) {
  const sx = dx - ball.vx;
  const sy = dy - ball.vy;
  const distance = Math.sqrt(sx * sx + sy * sy);
  const speed = clearing_speed(
    (it) => clears_net(ball, sy, it, distance, side),
    max_speed,
    factor,
    serve,
  );
  const steps = distance / speed;
  // Players correct for 1/2 the wind.
  const { x, y } = wind ?? { x: 0, y: 0 };
  const allow = (steps + 1) / 4;

  return {
    ax: sx / steps - x * allow,
    ay: sy / steps - y * allow,
    up: (fall_in(steps) - ball.vh) / steps,
    speed,
  };
}
