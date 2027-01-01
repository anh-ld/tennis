// How the ball flies, bounces and is hit. The match, the computer player and the figures all go by it.
import { COURTS } from "../courts.js";

export const COURT_W = 180,
  COURT_H = 360,
  SERVE_H = 200,
  NET_H = 40;
export const NEUTRAL = 6; // the skill that changes nothing
// The half a serve must land in: [left, right].
const service_half = (serve_pos, side) =>
  (side === 0) === serve_pos > 0 ? [-COURT_W, 0] : [0, COURT_W];

// What a shot is aimed at: [left, right, near, far], the last two from the net.
export const target_area = (serve, serve_pos, side) =>
  serve
    ? [...service_half(serve_pos, side), SERVE_H / 2, SERVE_H]
    : [-COURT_W, COURT_W, COURT_H / 3, COURT_H];
// Where a shot has to come down: [left, right, far], the last from the net. side is who hit it.
export const landing_box = (serve, serve_pos, side) =>
  serve
    ? [...service_half(serve_pos, side), SERVE_H]
    : [-COURT_W, COURT_W, COURT_H];
// How far past the net a place is for a ball hit by `side`. Below 0 the ball did not cross it.
export const past_net = (side, vy) => (side === 0 ? -vy : vy);

// A ball on a line is in.
export function is_out({ vx, vy }, side, serve, serve_pos) {
  const [x1, x2, far] = landing_box(serve, serve_pos, side);
  const forward = past_net(side, vy);

  return vx < x1 || vx > x2 || forward < 0 || forward > far;
}

export const NEAREST = 20; // how near the net a player can stand
const LINE = 7; // how near a line counts as on it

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

export const SWING = 3; // steps from starting a swing to the hit
export const TOSS_AT = 7; // the step of a toss at which the ball leaves the hand
export const SERVE_FROM = TOSS_AT + 1; // the steps of a toss that pass before Space serves

export const FORE = 1,
  BACK = 2,
  SMASH = 3;
export const WIDEST = 60; // how far to the side a racket reaches
const ZONES = {
  [FORE]: [-10, WIDEST],
  [BACK]: [-WIDEST, 10],
  [SMASH]: [-30, 50],
}; // where each meets the ball, across

export const HIT_Y1 = -120,
  HIT_Y2 = 80,
  HIT_Z = 120;
const SMASH_H = 70;

// Moves the ball by one step. Returns whether it bounced.
export function move(ball, court) {
  ball.vh += ball.up - ball.down;
  const bounced = ball.vh < 0;

  if (bounced) {
    // Surface and spin act at the first bounce. Later ones are as on a hard court.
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

// Where the ball will be after each of the next steps, up to its second bounce.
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

// A ball that bounces higher needs more height to be smashed. Height grows with the square of the bounce speed.
const smash_height = (ball) =>
  ball.bound > 0 ? SMASH_H * ball.lift ** 2 : SMASH_H;

// The stroke that a swing started now at x will be, and its zone. side is 1 when the racket arm is towards +x, and -1 mirrors the zones.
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

// Whether the racket meets the ball where it is now. reach is added on both sides.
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

// Would a swing that you start now meet the ball? path is its flight.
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

// Whether a ball in the air is still in it when a swing started now would meet it.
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

// The speed at which a shot clears the net. A factor above 1 never slows it, and one below 1 never speeds it up.
function clearing_speed(clears, max_speed, factor, serve) {
  // After 5 tries it goes anyway.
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
  // A serve is nearly always too flat to clear the net at any speed, so the search below would drop its boost.
  if (serve) return plain * factor;
  let speed = max_speed * factor;

  while (speed > plain && !clears(speed)) speed--;

  return Math.max(speed, plain);
}

// How the ball leaves for (dx, dy), hit by the player on `side`.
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
  // Players allow for half of the wind.
  const { x, y } = wind ?? { x: 0, y: 0 };
  const allow = (steps + 1) / 4;

  return {
    ax: sx / steps - x * allow,
    ay: sy / steps - y * allow,
    up: (fall_in(steps) - ball.vh) / steps,
    speed,
  };
}
