// What a player's figure needs in order to move like one: which way they run, where the ball will be met, and how early to turn
// for it. It reads the match once a step, and nothing in the match reads it. All of it is numbers, so that the replay
// (src/match/tv.js) can keep it and play it slowly. x grows towards the racket's side and z the way they face, as in src/figure/poses.js.
import { clamp } from '../util.js';
import { flight, SMASH, SWING } from './physics.js';
import { TALL } from './stage.js';
import { PS_STROKE, PS_WAIT } from './states.js';

const UNIT = 100 / TALL; // sizes of src/figure/hero.js in a court unit
const EARLY = 13, READY = 5; // steps before the ball comes at which the racket starts to go back, and at which it is there
const AIM = 1.6; // how much further than the ball the body turns
const OVERHEAD = 115, ACROSS = -35; // a ball this high is hit overhead, unless it is this far on the other side
const AT_NET = 250; // nearer than this a ball out of the air is punched, not swung at
const CUTS = 0.8, SLOW = 15, SHORT = 170; // a shot that bounces this low is a slice, and one this slow that lands this near the net is a drop shot
const HOP = 7, SINK = 6; // steps of the hop as the opponent hits, and of the landing

export function create_motion(mc, ball, near, court) {
  const now = { ux: 0, uz: 0, slide_x: 0, slide_z: 0, ready: 0, hop: 0, from: 0, aim: 0, over: 0, volley: 0, cut: 0, met: 0, x: 0, h: 0, z: 0 };
  let last = null, side = null, hop = 0;

  const across = (x) => (x - mc.vx) * mc.hand * (near ? 1 : -1);
  const ahead = (y) => (y - mc.vy) * (near ? -1 : 1);

  function run() {
    const [dx, dz] = last ? [across(last[0]), ahead(last[1])].map((v) => -v) : [0, 0];
    last = [mc.vx, mc.vy];
    const pace = Math.hypot(dx, dz), moving = mc.stat === PS_WAIT && pace > 0.5 && pace < 40;
    if (moving) {
      // From a standstill the first step goes straight there.
      const quick = now.ux || now.uz ? 0.45 : 1;
      now.ux += (dx / pace - now.ux) * quick;
      now.uz += (dz / pace - now.uz) * quick;
    } else now.ux = now.uz = 0;
    now.slide_x += ((moving ? dx / pace : 0) - now.slide_x) * 0.3;
    now.slide_z += ((moving ? dz / pace : 0) - now.slide_z) * 0.3;
  }

  const overhead = ({ vx, vh }) => vh * UNIT + 10 > OVERHEAD && across(vx) * UNIT > ACROSS;

  const direction = (ax, ay) => clamp(Math.atan2(across(mc.vx + ax), ahead(mc.vy + ay)) * AIM, -0.75, 0.75);
  const volleys = (steps) => (ball.ay && Math.abs(mc.vy) < AT_NET && flight(ball, court, steps).at(-1).bound === 0 ? 1 : 0);
  const cuts = () => ball.kick < CUTS || (Math.hypot(ball.ax, ball.ay) < SLOW && Math.abs(flight(ball, court).find(({ bounce }) => bounce)?.vy ?? Infinity) < SHORT);

  function step() {
    const coming = ball.moving === 1 && ball.side === (near ? 1 : 0);
    run();
    if (coming && side === false && ball.ay) hop = HOP + SINK;
    side = coming;
    hop = Math.max(0, hop - 1);
    now.hop = hop > SINK ? Math.sin(((hop - SINK) / HOP) * Math.PI) : -0.7 * Math.sin((hop / SINK) * Math.PI);

    const steps = coming && ball.ay ? (ball.vy - mc.vy) / -ball.ay : Infinity;
    const wanted = mc.stat === PS_WAIT && steps > -2 ? clamp((EARLY - steps) / (EARLY - READY), 0, 1) : 0;
    const to = wanted && Math.sign(across(ball.vx + ball.ax * Math.max(0, steps)) || 1) * wanted;
    now.ready += (to - now.ready) * 0.35;
    // Where the ball comes from. A swing keeps to what it started with.
    if (mc.stat !== PS_STROKE) now.from += (wanted * direction(-ball.ax, -ball.ay) - now.from) * 0.35;

    // Whether the ball comes down from above. A swing keeps to what it started as, even where the match calls it a forehand,
    // as it does with an early serve.
    if (mc.stat === PS_WAIT) now.over += ((wanted && overhead(flight(ball, court, Math.max(1, Math.round(steps) + 1)).at(-1)) ? 1 : 0) - now.over) * 0.35;
    else if (mc.stat === PS_STROKE && mc.cnt === 0) now.over = mc.stroke_type === SMASH || (coming && overhead(flight(ball, court, SWING).at(-1))) ? 1 : 0;

    // A ball taken out of the air near the net. It stays what it was once the ball is hit.
    if (mc.stat === PS_WAIT) now.volley = wanted ? volleys(Math.max(1, Math.round(steps) + 1)) : 0;
    else if (mc.stat === PS_STROKE && mc.cnt === 0) now.volley = coming ? volleys(SWING) : 0;

    // Where its shot is meant to go, and after the hit where it went, made more of so that it can be seen.
    if (mc.stat !== PS_STROKE) now.aim = now.cut = 0;
    else if (mc.cnt < SWING) {
      now.aim = mc.plan ? direction(mc.plan.x - mc.vx, mc.plan.y - mc.vy) : 0;
      now.cut = 0;
    } else if (mc.cnt === SWING && ball.side === (near ? 0 : 1)) {
      now.aim = direction(ball.ax, ball.ay);
      now.cut = cuts() ? 1 : 0;
    }

    // At a swing, the place where the racket meets the ball. After the hit it stays as it was.
    if (mc.stat !== PS_STROKE) now.met = 0;
    else if (mc.cnt < SWING && coming) {
      const { vx, vy, vh: h } = flight(ball, court, SWING - mc.cnt).at(-1);
      const x = across(vx), z = ahead(vy);
      now.met = z > -110 && z < 150 && Math.abs(x) < 160 ? 1 : 0;
      const deep = clamp(z * UNIT, -10, 30);
      // A ball further ahead than an arm reaches is drawn higher or lower on the screen, so the racket goes most of the way there.
      const rest = clamp((z * 0.93 - deep * 0.45) * 0.7, -20, 35) * (near ? 1 : -1);
      Object.assign(now, { x: x * UNIT, z: deep, h: clamp(h * UNIT + 10 + rest, 8, now.over === 1 ? 190 : 150) });
    }
    mc.motion = { ...now };
  }
  return { step };
}
