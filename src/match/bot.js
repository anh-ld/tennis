import { create_app } from "../app.js";
import { DOWN, LEFT, RIGHT, SPACE, UP } from "../keys.js";
import { Movie } from "../movie.js";
import { pick } from "../util.js";
import { MATCH, match_scripts } from "./match.js";
import {
  can_hit,
  COURT_H,
  COURT_W,
  flight,
  SERVE_FROM,
  SERVE_H,
  SWING,
} from "./physics.js";
import { PS_SERVE, PS_STROKE, PS_TOSS } from "./states.js";

// Runs to the ball, taps Space in reach, aims away from the opponent. Call once a step. key(code, down). slowness:
// average steps of delay.
export function create_bot(t, court, random, key, slowness) {
  let waited = 0,
    reaction;
  let serve_keys = [];
  const held = new Set();

  const hold = (...codes) => {
    for (const code of [LEFT, UP, RIGHT, DOWN]) {
      if (codes.includes(code) === held.has(code)) continue;
      held[codes.includes(code) ? "add" : "delete"](code);
      key(code, codes.includes(code));
    }
  };

  const tap = () => key(SPACE, true);

  return () => {
    key(SPACE, false); // tap = 1 step
    const { mcBall: ball, mcPlayer0: me, mcPlayer1: com } = t;
    const away = com.vx > 0 ? LEFT : RIGHT;

    if (t.between_games || me.stat === PS_SERVE) return tap();

    if (me.stat === PS_TOSS) {
      if (me.cnt === 1) serve_keys = pick([[LEFT], [RIGHT], []], random);
      hold(...serve_keys);
      if (me.cnt === SERVE_FROM) tap();

      return;
    }

    if (me.stat === PS_STROKE) return hold(away);
    const coming = ball.side === 1 && ball.moving && t.rally_cnt > 0;

    waited = coming ? waited + 1 : 0;
    let goal = { x: 0, y: 370 };

    if (coming) {
      if (waited === 1) reaction = Math.floor(slowness + random());
      if (waited <= reaction) return hold();
      const path = flight(ball, court, 60);
      const first = path.find((p) => p.bounce);
      const out =
        first &&
        (Math.abs(first.vx) > COURT_W ||
          first.vy > (t.rally_cnt === 1 ? SERVE_H : COURT_H));

      if (!out && path[SWING]?.bound === 1 && can_hit(me, ball, path)) tap();

      // First reachable place after the bounce, else the last.
      for (let k = SWING; k < path.length; k++) {
        const p = path[k];

        if (p.bound !== 1 || p.vh > 110) continue;
        goal = { x: p.vx - me.hand * 20, y: Math.min(420, Math.max(40, p.vy)) };
        if (
          Math.max(Math.abs(goal.x - me.vx), Math.abs(goal.y - me.vy)) <=
          me.footwork * (k - 2)
        )
          break;
      }
    }

    const near = me.footwork / 2;
    const keys = [];

    if (me.vx > goal.x + near) keys.push(LEFT);
    if (me.vx < goal.x - near) keys.push(RIGHT);
    if (me.vy > goal.y + near) keys.push(UP);
    if (me.vy < goal.y - near) keys.push(DOWN);
    hold(...keys);
  };
}

// Automatic match, bot near. Call step once a step. random: the bot's own.
export function bot_match(game, fixture, { random, slowness, app }) {
  const movie = new Movie(game, MATCH, {
    scripts: match_scripts(() => ({ on_end() {}, ...fixture })),
    app: create_app(app),
  });
  const act = create_bot(
    movie.root,
    fixture.court,
    random,
    (code, down) => (down ? movie.key_down(code) : movie.key_up(code)),
    slowness,
  );

  return {
    movie,
    step() {
      act();
      movie.step();
    },
    end: () => movie.root._remove(), // frees its pictures
  };
}
