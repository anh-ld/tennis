// The computer player's decisions: where to hit, where to stand, when to come to the net. It sees only what you can
// see and runs and hits by the same rules as you. Its strength is choosing well. src/match.js carries the choices out.
import { COURTS } from './players.js';

const COURT_W = 180, COURT_H = 360, SERVE_H = 200;
const GRAVITY = 0.8, NEUTRAL = 6;
const SWING = 3; // steps from starting a swing to the hit
const ARM = 50; // how far to the side a player reaches
const HIT_Z = 120; // the highest ball that can be hit

// react: steps before it runs to your shot. blur: how loosely it picks between good and bad ideas.
// serve_blur: the same for serves, which would otherwise all be aces. edge: how near the side lines it aims.
// reads: how much it uses your habits. errors: how much being stretched, rushed or tired costs its aim.
// guess: the reaction it expects of you, in steps. A lower one makes it look for better shots.
const LADDER = {
  1: { react: 16, blur: 0.45, serve_blur: 2, edge: 0.3, reads: 0.3, errors: 1.5, guess: 9 },
  3: { react: 11, blur: 0.19, serve_blur: 1.4, edge: 0.24, reads: 0.7, errors: 1.05, guess: 8 },
  4: { react: 9, blur: 0.13, serve_blur: 1.2, edge: 0.22, reads: 0.85, errors: 0.9, guess: 7 },
  6: { react: 8, blur: 0.12, serve_blur: 1, edge: 0.21, reads: 1, errors: 0.9, guess: 7 },
  8: { react: 6, blur: 0.07, serve_blur: 0.7, edge: 0.18, reads: 1, errors: 0.7, guess: 7 },
  10: { react: 4, blur: 0.04, serve_blur: 0.4, edge: 0.15, reads: 1, errors: 0.5, guess: 7 },
};
// The strengths with a name. Auto moves over all ten, and Easy is the original computer, without a brain.
const LEVELS = { normal: 4, hard: 6, legend: 8 };
export const level_of = ({ opponent, level }) => (opponent === 'auto' ? level : LEVELS[opponent]);

// How the computer plays at a level from 1 to 10. Between two steps of the ladder it is a mix of both.
export function strength(level) {
  const low = Math.max(...Object.keys(LADDER).filter((n) => n <= level));
  const high = Math.min(...Object.keys(LADDER).filter((n) => n >= level));
  const part = high > low ? (level - low) / (high - low) : 0;
  return Object.fromEntries(Object.entries(LADDER[low]).map(([key, value]) => [key, value + (LADDER[high][key] - value) * part]));
}

// The next level on Auto. A clear result counts double.
export function next_level(level, [you, them]) {
  const step = Math.sign(you - them) * (Math.min(you, them) === 0 ? 2 : 1);
  return Math.min(10, Math.max(1, level + step));
}

// Where the ball will be after each of the next steps, as move_ball in src/match.js moves it, up to its second bounce.
export function flight(ball, court, steps = 70) {
  let { vx, vy, vh, ax, ay, up, down, bound = 0, moving = 1, spin, kick } = ball;
  const { wind } = court;
  const path = [{ vx, vy, vh, bound }];
  while (path.length < steps && moving && bound < 2) {
    vh += up - down;
    if (vh < 0) {
      const first = bound === 0;
      const { height, speed } = first ? court : COURTS.hard;
      const turn = first ? spin - NEUTRAL : 0;
      up = (((down - up) * height[0]) / height[1]) * (1 + 0.03 * turn) * (first ? kick : 1);
      if (up < 1.3) moving = 0;
      down = vh = 0;
      ax = ((ax * speed[0]) / speed[1]) * (1 + 0.02 * turn);
      ay = ((ay * speed[0]) / speed[1]) * (1 + 0.02 * turn);
      bound++;
    } else {
      down += GRAVITY;
      if (wind) {
        ax += wind.x;
        ay += wind.y;
      }
    }
    vx += ax;
    vy += ay;
    path.push({ vx, vy, vh, bound, bounce: bound === 1 && path.at(-1).bound === 0 });
  }
  return path;
}

// The easiest place for a player to take the ball, and how many steps they have to spare there (below 0: too late).
// With enough, it takes the first place that has that many to spare. toward is -1 for the player at the top and 1 for the one at the bottom.
export function best_take(path, { vx, vy, foot, react, toward, volley = true, reach = ARM, front = 110, back = 70, enough = Infinity }) {
  let best = { spare: -99, vx: path.at(-1).vx, vy: path.at(-1).vy };
  for (let k = SWING; k < path.length; k++) {
    const p = path[k];
    if (p.bound > 1) break;
    if (p.vh > HIT_Z || p.vy * toward < 20 || (p.bound === 0 && !volley)) continue;
    const run_x = Math.max(0, Math.abs(p.vx - vx) - reach);
    const ahead = (vy - p.vy) * toward; // the ball is this far in front of the player
    const run_y = Math.max(0, ahead - front, -back - ahead);
    const spare = k - SWING - react - Math.max(run_x, run_y) / foot;
    if (spare > best.spare) best = { spare, vx: p.vx, vy: p.vy };
    if (spare > enough) break;
  }
  return best;
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
// The share of an even spread of +-half around x that lies between low and high.
const share_in = (x, half, low, high) => clamp((Math.min(high, x + half) - Math.max(low, x - half)) / (2 * half), 0, 1);

export function createBrain({ level, style = {}, court, random }) {
  const { react, blur, serve_blur, edge, reads, errors, guess } = strength(level);
  const { net = 0, backhand = 0, risk = 0, drop = 0, deep = 0 } = style;
  // How often you hit left, middle or right: from each third of the court, and on serve from each side.
  const habits = Array.from({ length: 5 }, () => [1, 1, 1]);
  // Points won and lost after its shots to each third of your court.
  const results = Array.from({ length: 3 }, () => ({ won: 1, played: 2 }));
  let last = null; // its last shot

  const third = (x) => (x < -60 ? 0 : x > 60 ? 2 : 1);
  const chances = (from) => {
    const sum = habits[from].reduce((a, b) => a + b);
    return habits[from].map((n) => (1 - reads) / 3 + (reads * n) / sum);
  };
  const place = (you, serve_pos) => (serve_pos ? (serve_pos > 0 ? 3 : 4) : third(you.vx));

  // You hit to x. Older shots count for less, so a change of plan is noticed. Returns whether it saw that coming.
  function watch(you, x, serve_pos = 0) {
    const from = place(you, serve_pos);
    const to = third(serve_pos ? (x + Math.sign(serve_pos) * COURT_W / 2) * 2 : x);
    const expected = chances(from)[to] > 0.5;
    habits[from] = habits[from].map((n, i) => 1 + (n - 1) * 0.85 + (i === to ? 1.5 : 0));
    return expected;
  }

  // Being stretched, rushed or tired widens its shots. This is how you make it miss.
  const strain = ({ stretch, late, tired }) => 1 + errors * (0.5 * stretch + 0.4 * late + 0.6 * tired);

  // Picks a shot by its chance to win the point. try_shot(x, y, pace) gives the ball as that shot would leave.
  // you: { vx, vy, moving (-1, 0, 1), foot, weak (-1 or 1: the side of your weaker stroke, or 0) }
  function aim({ you, spread, serve_pos = 0, second_serve = false, volleying = false, try_shot }) {
    const serve = !!serve_pos;
    // A shot lands evenly within a third of the target area around its aim, times the spread, as yours do.
    const half_x = (serve ? 30 : 60) * spread, half_y = (serve ? 50 / 3 : 40) * spread;
    const [x1, x2] = !serve ? [-COURT_W, COURT_W] : serve_pos > 0 ? [0, COURT_W] : [-COURT_W, 0];
    const depth = serve ? SERVE_H : COURT_H;
    const parts = serve ? [1 / 6, 1 / 2, 5 / 6] : [edge, 0.25, 0.4, 0.5, 0.6, 0.75, 1 - edge];
    const xs = parts.map((part) => x1 + (x2 - x1) * part);
    const deep = serve ? [350 / 3, 150, 550 / 3] : [200, 260, 300, 320];
    const ideas = xs.flatMap((x) => deep.map((y) => ({ x, y, pace: 1 })));
    if (!serve && !volleying) {
      for (const x of [xs[0], xs[1], xs[5], xs[6]]) ideas.push({ x, y: 110, pace: 0.55, kind: 'drop' });
      if (you.vy < 230) for (const x of [xs[1], xs[3], xs[5]]) ideas.push({ x, y: 310, pace: 0.5, kind: 'lob' });
    }
    for (const idea of ideas) {
      const { x, y, kind } = idea;
      const path = flight(try_shot(x, y, idea.pace), court);
      const falls = (court.wind && path.find((p) => p.bounce)) || { vx: x, vy: y }; // the wind carries it on
      const lands = share_in(falls.vx, half_x, x1, x2) * share_in(falls.vy, half_y, 0, depth);
      // Someone already running one way needs longer to turn back.
      const turn = you.moving && Math.sign(x - you.vx) === -you.moving ? 3 : 0;
      const take = best_take(path, { ...you, react: guess + turn, toward: 1, volley: !serve });
      const wins = sigmoid(-take.spare / 2.5);
      const pulled = Math.min(1, Math.abs(take.vx) / 200); // out of the middle: the next shot has an open court
      const hurried = clamp(1 - take.spare / 14, 0, 1);
      const to_weak = you.weak && Math.sign(take.vx - you.vx) === you.weak ? 1 : 0;
      const { won, played } = results[third(x)];
      let next = 0.38 + 0.2 * pulled + 0.14 * hurried + (0.05 + 0.14 * backhand) * to_weak + reads * 0.25 * (won / played - 0.5);
      if (kind === 'drop') next += 0.16 * (drop - 0.8);
      if (kind === 'lob') next += 0.05;
      // risk above 0 minds a miss less.
      const missing = second_serve ? 1 : serve ? 0.25 : 1 - 0.4 * risk;
      idea.value = (wins + (1 - wins) * next) * (1 - (1 - lands) * missing);
      Object.assign(idea, { take, pressing: wins + 0.5 * hurried + 0.3 * pulled });
    }
    // Usually one of the best, and never quite the same one.
    const top = Math.max(...ideas.map((idea) => idea.value));
    const weights = ideas.map((idea) => Math.exp((idea.value - top) / (serve ? serve_blur : blur)));
    let pick = random() * weights.reduce((a, b) => a + b);
    last = ideas[Math.max(0, weights.findIndex((weight) => (pick -= weight) <= 0))];
    const [rx, ry] = [random(), random()];
    return { ...last, x: last.x + (rx - 0.5) * 2 * half_x, y: last.y + (ry - 0.5) * 2 * half_y };
  }

  // A good shot is worth following in, more so for those who like the net.
  const attack = (net_skill) => !!last && last.kind !== 'lob' && last.pressing + 0.05 * (net_skill - NEUTRAL) + 0.85 * net > 1.12;

  // Where to wait for your next shot: the middle if that covers everything, or else nearer to where you like to hit.
  // shortcut: it never leans further than it must, because anyone who then aims the other way beats it easily.
  function stand({ you, foot, speed, at_net }) {
    const y = at_net ? -150 : -COURT_H - 10 - 55 * deep;
    const from = last?.take ?? you;
    const odds = chances(third(from.vx));
    // It counts on only 0.6 of its run, because arriving early beats just reaching the ball.
    const shots = [-120, 0, 120].map((x, i) => {
      const part = (from.vy - y) / (from.vy + 280); // the ball flies on past where it lands
      const time = Math.hypot(x - from.vx, from.vy + 280) / speed * part * (at_net ? 1 : 1.25);
      return { x: from.vx + (x - from.vx) * part, chance: odds[i], covers: ARM + 0.6 * foot * Math.max(0, time - react - SWING) };
    });
    let best = { x: 0, cost: Infinity };
    for (let x = -120; x <= 120; x += 10) {
      const cost = shots.reduce((sum, s) => sum + s.chance * Math.max(0, Math.abs(s.x - x) - s.covers) ** 2, 0) + 0.02 * x * x;
      if (cost < best.cost) best = { x, cost };
    }
    return { x: best.x, y };
  }

  // How far to lean from the usual place when you serve, towards where you like to serve.
  function lean(serve_pos) {
    const odds = chances(serve_pos > 0 ? 3 : 4);
    return clamp((odds[2] - odds[0]) * 60, -35, 35);
  }

  // Where to run for your shot. Taken early if that is easy, or else wherever there is most time.
  function chase({ ball, me, foot, fore, reach }) {
    const path = flight(ball, court);
    const landing = path.find((p) => p.bounce);
    const at = { vx: me.vx, vy: me.vy, foot, react: 0, toward: -1, volley: me.vy > -250, reach, front: 20, back: 20 };
    const take = best_take(path, { ...at, enough: 6 });
    // With time to spare it runs round the ball to its better stroke.
    const side = take.spare > 8 ? fore : Math.sign(me.vx - take.vx) || fore;
    return { x: take.vx + side * 25, y: clamp(take.vy - 15, -450, -60), landing, spare: take.spare };
  }

  // The point is over.
  function learn(won) {
    if (!last) return;
    const result = results[third(last.x)];
    result.won = 1 + (result.won - 1) * 0.9 + (won ? 1 : 0);
    result.played = 2 + (result.played - 2) * 0.9 + 1;
    last = null;
  }

  return { react, watch, strain, aim, attack, stand, lean, chase, learn };
}
