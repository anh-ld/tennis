// Plays the near side of a match through the same keys as a person: on the title, and in test/balance.mjs.
import { flight } from './brain.js';

const LEFT = 37, UP = 38, RIGHT = 39, DOWN = 40, SPACE = 32;

// Would a swing started now meet the ball? The hit comes three steps later.
function meets(me, ball, path) {
  const { hand } = me;
  const reach = me.trait.reach ?? 0; // net reach is for volleys, and the bot plays none
  const at = path[3];
  if (!at || at.bound !== 1 || at.vh > 120 || at.vy < me.vy - 120 || at.vy > me.vy + 80) return false;
  const nx = ball.vx + ball.ax * 2;
  const zone = (x1, x2) => (hand > 0 ? [x1, x2] : [-x2, -x1]);
  const smash = zone(-30, 50);
  const smash_height = ball.bound > 0 ? 70 * ball.lift ** 2 : 70;
  const [x1, x2] = ball.vh > smash_height && nx > me.vx + smash[0] && nx < me.vx + smash[1] ? smash
    : hand * (ball.vx + ball.ax * 3 - me.vx) < 0 ? zone(-60, 10) : zone(-10, 60);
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
    if (mes._currentframe >= 19) return tap();
    if (me.stat === 4) return tap(); // toss
    if (me.stat === 5) {
      if (me.cnt === 1) serve_keys = [[LEFT], [RIGHT], []][Math.floor(random() * 3)];
      hold(...serve_keys);
      if (me.cnt === 8) tap();
      return;
    }
    if (me.stat === 3) return hold(away);
    const coming = ball.side === 1 && ball.moving && root.rally_cnt > 0;
    waited = coming ? waited + 1 : 0;
    let goal = { x: 0, y: 370 };
    if (coming) {
      if (waited === 1) reaction = Math.floor(slowness + random());
      if (waited <= reaction) return hold();
      const path = flight(ball, court, 60);
      const first = path.find((p) => p.bounce);
      const out = first && (Math.abs(first.vx) > 180 || first.vy > (root.rally_cnt === 1 ? 200 : 360));
      if (!out && meets(me, ball, path)) tap();
      // The first place after the bounce that can be reached in time, or else the last one.
      for (let k = 3; k < path.length; k++) {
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
