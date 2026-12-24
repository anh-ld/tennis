import { flight } from './brain.js';
import { Movie } from './player.js';
import {
  COURT_H, COURT_W, DOWN, GAME_WON, HIT_X1_BACK, HIT_X1_FORE, HIT_X1_SMASH, HIT_X2_BACK, HIT_X2_FORE, HIT_X2_SMASH, HIT_Y1, HIT_Y2, HIT_Z,
  LEFT, PS_SERVE, PS_STROKE, PS_TOSS, RIGHT, SERVE_H, SMASH_H, SPACE, SWING, UP,
} from './rules.js';

// Would a swing started now meet the ball? The hit comes three steps later.
function meets(me, ball, path) {
  const { hand } = me;
  const reach = me.trait.reach ?? 0; // net reach is for volleys, and the bot plays none
  const at = path[SWING];
  if (!at || at.bound !== 1 || at.vh > HIT_Z || at.vy < me.vy + HIT_Y1 || at.vy > me.vy + HIT_Y2) return false;
  const nx = ball.vx + ball.ax * 2;
  const zone = (x1, x2) => (hand > 0 ? [x1, x2] : [-x2, -x1]);
  const smash = zone(HIT_X1_SMASH, HIT_X2_SMASH);
  const smash_height = ball.bound > 0 ? SMASH_H * ball.lift ** 2 : SMASH_H;
  const [x1, x2] = ball.vh > smash_height && nx > me.vx + smash[0] && nx < me.vx + smash[1] ? smash
    : hand * (ball.vx + ball.ax * SWING - me.vx) < 0 ? zone(HIT_X1_BACK, HIT_X2_BACK) : zone(HIT_X1_FORE, HIT_X2_FORE);
  return at.vx >= me.vx + x1 - reach && at.vx <= me.vx + x2 + reach;
}

// Runs to where the ball will be, taps Space when it can reach, and aims away from the opponent. Call the result once a step.
// key(code, down) presses and lets go. slowness is how many steps it waits before it runs to a new shot, on average.
export function createBot(root, court, random, key, slowness) {
  let waited = 0, reaction;
  let serve_keys = [];
  const held = new Set();
  const hold = (...codes) => {
    for (const code of [LEFT, UP, RIGHT, DOWN]) {
      if (codes.includes(code) === held.has(code)) continue;
      held[codes.includes(code) ? 'add' : 'delete'](code);
      key(code, codes.includes(code));
    }
  };
  const tap = () => key(SPACE, true);
  return () => {
    key(SPACE, false); // a tap lasts one step
    const { mcBall: ball, mcPlayer0: me, mcPlayer1: com, mcMes: mes } = root;
    const away = com.vx > 0 ? LEFT : RIGHT;
    if (mes._currentframe >= GAME_WON) return tap();
    if (me.stat === PS_SERVE) return tap();
    if (me.stat === PS_TOSS) {
      if (me.cnt === 1) serve_keys = [[LEFT], [RIGHT], []][Math.floor(random() * 3)];
      hold(...serve_keys);
      if (me.cnt === 8) tap();
      return;
    }
    if (me.stat === PS_STROKE) return hold(away);
    const coming = ball.side === 1 && ball.moving && root.rally_cnt > 0;
    waited = coming ? waited + 1 : 0;
    let goal = { x: 0, y: 370 };
    if (coming) {
      if (waited === 1) reaction = Math.floor(slowness + random());
      if (waited <= reaction) return hold();
      const path = flight(ball, court, 60);
      const first = path.find((p) => p.bounce);
      const out = first && (Math.abs(first.vx) > COURT_W || first.vy > (root.rally_cnt === 1 ? SERVE_H : COURT_H));
      if (!out && meets(me, ball, path)) tap();
      // The first place after the bounce that can be reached in time, or else the last one.
      for (let k = SWING; k < path.length; k++) {
        const p = path[k];
        if (p.bound !== 1 || p.vh > 110) continue;
        goal = { x: p.vx - me.hand * 20, y: Math.min(420, Math.max(40, p.vy)) };
        if (Math.max(Math.abs(goal.x - me.vx), Math.abs(goal.y - me.vy)) <= me.footwork * (k - 2)) break;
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

const MATCH = 282;

// A match without the screens around it, with the bot on the near side. Call step once a step.
// random is the bot's own, and options are the Movie's.
export function bot_match(game, scripts, { players, court, random, slowness, options }) {
  const parent = {
    pname: players.map(({ name }) => name), players, court, modern: true, match_mode: 0,
    _world: () => [1, 0, 0, 1, 0, 0], gotoAndStop() {},
  };
  const own = { ...scripts, [MATCH]: { 1: (clip, it) => { clip._parent = parent; scripts[MATCH][1](clip, it); } } };
  const movie = new Movie(game, MATCH, { ...options, scripts: own });
  movie._hover = () => {}; // nothing here is for the mouse, and looking for it takes a third of the time
  const act = createBot(movie.root, court, random, (code, down) => (down ? movie.keyDown(code) : movie.keyUp(code)), slowness);
  return { movie, step() { act(); movie.step(); } };
}
