// Teaches what to press, when, where to stand. The match never knows: main.js asks for the pace.
import { board, key, LABEL, lettering, start, write } from "../ink.js";
import { DOWN, LEFT, RIGHT, SPACE, UP } from "../keys.js";
import { gliding } from "../movie.js";
import { clamp } from "../util.js";
import { ENOUGH, knows, knows_all } from "./lesson.js";
import {
  can_hit,
  flight,
  HIT_Z,
  is_out,
  NEAREST,
  SERVE_FROM,
  SMASH,
  stroke_at,
  SWING,
} from "./physics.js";
import { on_screen } from "./stage.js";
import { PS_SERVE, PS_TOSS, PS_WAIT, RESULT_MISS } from "./states.js";
import { NIGHT, YELLOW } from "../palette.js";

const GREEN = "#39ff6a";
const REACT = 8; // steps before a new player runs
const PLENTY = 15; // steps to press in; more adds nothing
const BEFORE_AIM = 3; // good hits before aim tips
const MIDDLE = { x: 0, y: 380 }; // reaches most balls
const GOODBYE = 100; // steps of the last words
const SLOWEST = 0.5; // pace of first rallies
const CODES = {
  space: [SPACE],
  arrows: [LEFT, UP, RIGHT, DOWN],
  sides: [LEFT, RIGHT],
};

export function create_tips(t, app, court) {
  const { mcBall: ball, mcPlayer0: me } = t,
    { lesson } = app;
  let spot = null; // where to stand for this or the next ball, null = anywhere
  let out = false; // ball going out
  let ready = false; // Space now hits
  let wait = 0; // steps until it does, if placed well
  let time = 0;
  let over = false,
    goodbye = 0; // steps left of the last words
  let waiting = null; // keys the match waits for, or null

  // Steps when a swing from (vx, vy) hits: [first, last], or null.
  function chance(path, vx, vy) {
    let first = -1,
      last = -1;

    for (let k = 0; k + SWING < path.length; k++) {
      // Stroke depends only on the ball's flight.
      const now = {
        ...path[k],
        ax: path[k + 1].vx - path[k].vx,
        lift: ball.lift ?? 1,
      };

      if (
        path[k + SWING].bound !== 1 ||
        !can_hit(
          { vx, vy, hand: me.hand, trait: me.trait },
          now,
          path.slice(k, k + SWING + 1),
        )
      ) {
        if (first >= 0) break;
        continue;
      }

      if (first < 0) first = k;
      last = k;
    }

    return first < 0 ? null : [first, last];
  }

  // Place with most time to press, or here if fine.
  function find_spot(path) {
    let best = null;

    const consider = (x, y) => {
      const found = chance(path, x, y);

      if (!found) return;
      const far = Math.max(Math.abs(x - me.vx), Math.abs(y - me.vy));
      const left = Math.min(
        PLENTY,
        found[1] - Math.max(found[0], far ? REACT + far / me.footwork : 0),
      );

      if (!best || left > best.left || (left === best.left && far < best.far))
        best = { x, y, left, far };
    };

    consider(me.vx, me.vy);
    for (const at of path)
      if (at.bound === 1 && at.vh <= HIT_Z)
        consider(at.vx - me.hand * 25, clamp(at.vy + 20, 40, 420));

    return best;
  }

  function lands_out(path) {
    const at = path.find(({ bounce }) => bounce);

    return !!at && is_out(at, 1, t.rally_cnt === 1, t.serve_pos);
  }

  // Arrow + Space moves 1 more step before the swing; must still hit.
  const sure = (path) =>
    [
      [0, 0],
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].every(([x, y]) =>
      can_hit(
        {
          vx: me.vx + x * me.footwork,
          vy: Math.max(NEAREST, me.vy + y * me.footwork),
          hand: me.hand,
          trait: me.trait,
        },
        ball,
        path,
      ),
    );

  const coming = () =>
    ball.side === 1 && t.rally_cnt > 0 && !t.play_result && ball.moving === 1;
  const there = () =>
    !!spot &&
    Math.max(Math.abs(spot.x - me.vx), Math.abs(spot.y - me.vy)) <=
      me.footwork + 4;

  function learn(what, by) {
    if (over) return;
    lesson[what] = Math.max(0, lesson[what] + by);
    if (knows_all(lesson)) finish();
  }

  function finish() {
    over = true;
    goodbye = GOODBYE;
    waiting = spot = null;
    app.settings.tips = false; // settings switch restarts them
    app.on_settings();
  }

  // First time: wait for the key, time to read.
  function wait_for_reader() {
    const { keys, text, stops } = words() ?? {};

    if (!stops || lesson.seen.includes(text)) return;
    lesson.seen.push(text);
    waiting = CODES[keys];
  }

  function look() {
    ready = false;

    if (me.stat === PS_TOSS) {
      const stroke = stroke_at(ball, me.vx, me.hand).stroke_type;

      ready =
        me.cnt >= SERVE_FROM &&
        stroke === SMASH &&
        can_hit(me, ball, flight(ball, court, SWING + 1));
      wait = ready ? 0 : 3;
    } else if (coming() && !out) {
      const path = flight(ball, court);

      ready = me.stat === PS_WAIT && path[SWING]?.bound === 1 && sure(path);
      const found = ready
        ? [0]
        : (chance(path, me.vx, me.vy) ??
          (spot && chance(path, spot.x, spot.y)));

      wait = found ? found[0] : 99;
    }
  }

  // Bottom board: { keys, text, lit, stops }, or null. stops: waits for keys the first time.
  function words() {
    if (over)
      return goodbye
        ? {
            text: knows_all(lesson)
              ? "You got it! Tips are in Settings"
              : "Tips are in Settings",
          }
        : null;
    if (t.between_games || t.play_result) return null;
    const aim = !knows(lesson, "aim") &&
      lesson.hit >= BEFORE_AIM && {
        keys: "sides",
        text: "Hold one while you hit, to aim",
      };

    if (me.stat === PS_SERVE)
      return knows(lesson, "serve")
        ? aim || null
        : { keys: "space", text: "Throw the ball up" };
    if (me.stat === PS_TOSS)
      return knows(lesson, "serve")
        ? null
        : { keys: "space", text: "Now hit it!", lit: ready, stops: ready };
    if (ball.side === 0 && t.rally_cnt)
      return aim || knows(lesson, "hit") || there()
        ? aim
          ? { ...aim, stops: true }
          : null
        : { keys: "arrows", text: "Back to the middle" };
    if (knows(lesson, "hit")) return null;
    if (t.server === 1 && !t.rally_cnt)
      return { keys: "arrows", text: "Get ready to run" };
    if (!coming() || me.stat !== PS_WAIT) return null;
    if (out) return { text: "Going out: let it go!" };
    if (ready) return { keys: "space", text: "Now!", lit: true, stops: true };
    if (!there())
      return (
        spot && { keys: "arrows", text: "Run to the yellow spot", stops: true }
      );

    return { keys: "space", text: "Wait for the green ring" };
  }

  const ringed = () =>
    !over &&
    (me.stat === PS_TOSS
      ? !knows(lesson, "serve") && ball._visible
      : !knows(lesson, "hit") && coming() && !out && me.stat === PS_WAIT);

  return {
    running: () => !over,
    // Pace: 1 = real, returns hit by hit. 0 = waits for a key.
    pace() {
      if (over) return 1;
      if (waiting) return 0;
      if (t.play_result || t.between_games) return 1;
      if (me.stat === PS_TOSS) return knows(lesson, "serve") ? 1 : SLOWEST;

      return t.rally_cnt
        ? Math.min(1, SLOWEST + ((1 - SLOWEST) * lesson.hit) / ENOUGH.hit)
        : 1;
    },
    pressed(code) {
      if (waiting?.includes(code)) waiting = null;
    },
    skip: finish,
    now: () => ({ spot, ready, out, words: words() }),
    new_point() {
      spot = null;
      out = ready = false;
    },
    struck({ side, aimed }) {
      spot = null;
      if (over) return;

      if (side === 1) {
        const path = flight(ball, court);

        out = lands_out(path);
        if (!out) spot = find_spot(path);

        return;
      }

      if (lesson.hit >= BEFORE_AIM) learn("aim", aimed ? 1 : 0.2); // stops nagging
      if (t.rally_cnt === 1) learn("serve", 1);
      else learn("hit", 1);
      spot = MIDDLE;
    },
    // Misses keep tips longer.
    result(res) {
      if (res === RESULT_MISS && ball.side === 1)
        learn(t.rally_cnt ? "hit" : "serve", -1);
    },
    moved() {
      time++;
      goodbye = Math.max(0, goodbye - 1);
      look();
      if (!over) wait_for_reader();
    },
    // On the ground, below players.
    paint_spot(ctx, world) {
      if (
        over ||
        !spot ||
        !t.rally_cnt ||
        t.play_result ||
        knows(lesson, "hit")
      )
        return;
      start(ctx, world);
      const [x, y] = on_screen(spot.x, spot.y),
        grow = 1 + 0.08 * Math.sin(time * 0.5);

      for (const [color, width, r] of [
        [NIGHT, 7, 25],
        [YELLOW, 4, 25],
      ]) {
        Object.assign(ctx, { strokeStyle: color, lineWidth: width });
        ctx.beginPath();
        ctx.ellipse(x, y + 5, r * grow, r * 0.5 * grow, 0, 0, 7);
        ctx.stroke();
      }

      ctx.globalAlpha = 0.35;
      ctx.fillStyle = YELLOW;
      ctx.fill();
      ctx.globalAlpha = 1;
    },
    paint(ctx, world, part) {
      start(ctx, world);

      if (ringed()) {
        const [, , , , x, y] = gliding(ball, part);
        const r = 13 + 3 * Math.min(12, wait);

        for (const [color, width] of [
          [NIGHT, 7],
          [ready ? GREEN : "#ffffff", 4],
        ]) {
          Object.assign(ctx, { strokeStyle: color, lineWidth: width });
          ctx.beginPath();
          ctx.arc(x, y - 3, r, 0, 7);
          ctx.stroke();
        }

        if (ready)
          lettering(
            ctx,
            [{ c: "Space!", x: clamp(x, 60, 540), y: y - 26 }],
            24,
          );
      }

      const say = words();

      if (say) strip(ctx, say);
      if (waiting)
        lettering(ctx, [{ c: "The game waits for you", x: 300, y: 335 }], 24);
    },
  };
}

function strip(ctx, { keys, text, lit }) {
  const wide = { space: 84, arrows: 66, sides: 43 }[keys] ?? 0,
    gap = keys ? 14 : 0;

  ctx.font = `17px ${LABEL}`;
  const width = wide + gap + ctx.measureText(text.toUpperCase()).width,
    x = 300 - width / 2;

  board(ctx, x - 16, 538, width + 32, 48);
  if (keys === "space")
    key(ctx, x, 550, wide, 22, "Space", lit ? GREEN : undefined);
  else if (keys === "sides")
    for (const [at, turn] of [
      [0, 3],
      [23, 1],
    ])
      key(ctx, x + at, 552, 20, 17, turn);
  else if (keys === "arrows")
    for (const [at, y, turn] of [
      [23, 542, 0],
      [0, 562, 3],
      [23, 562, 2],
      [46, 562, 1],
    ])
      key(ctx, x + at, y, 20, 16, turn);
  write(ctx, text, x + wide + gap, 568, {
    size: 17,
    color: lit ? GREEN : "#ffffff",
  });
}
