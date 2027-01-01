// What a player's figure needs in order to move like one: which way they run, where the ball will be met, and how early to turn
// for it. It reads the match once a step, and nothing in the match reads it. All of it is numbers, so that the replay
// (src/match/tv.js) can keep it and play it slowly. x grows towards the racket's side and z the way they face, as in src/figure/pose_math.js.
import { AIM } from "../figure/swing.js"; // how much further than the ball the body turns
import { clamp } from "../util.js";
import { flight, SMASH, stroke_at, SWING } from "./physics.js";
import { LIFT, TALL } from "./stage.js";
import { PS_STROKE, PS_TOSS, PS_WAIT } from "./states.js";

const UNIT = 100 / TALL; // sizes of src/figure/hero.js in a court unit
const OVERHEAD = 125; // a smash whose ball has come down lower than this is swung like a forehand
const EARLY = 13,
  READY = 5; // steps before the ball comes at which the racket starts to go back, and at which it is there
const AT_NET = 250; // nearer than this a ball out of the air is punched, not swung at
const CUTS = 0.8,
  SLOW = 15,
  SHORT = 170; // a shot that bounces this low is a slice, and one this slow that lands this near the net is a drop shot
const HOP = 7,
  SINK = 6; // steps of the hop as the opponent hits, and of the landing

export function create_motion(mc, ball, near, court) {
  const now = {
    ux: 0,
    uz: 0,
    slide_x: 0,
    slide_z: 0,
    ready: 0,
    hop: 0,
    from: 0,
    aim: 0,
    serve: 0,
    over: 0,
    volley: 0,
    cut: 0,
    met: 0,
    x: 0,
    h: 0,
    z: 0,
    dive: 0,
  };
  let last = null,
    side = null,
    hop = 0,
    was = null;

  const across = (x) => (x - mc.vx) * mc.hand * (near ? 1 : -1);
  const ahead = (y) => (y - mc.vy) * (near ? -1 : 1);

  function run() {
    const [dx, dz] = last
      ? [across(last[0]), ahead(last[1])].map((v) => -v)
      : [0, 0];

    last = [mc.vx, mc.vy];
    const pace = Math.hypot(dx, dz),
      moving = mc.stat === PS_WAIT && pace > 0.5 && pace < 40;

    if (moving) {
      // From a standstill the first step goes straight there.
      const quick = now.ux || now.uz ? 0.45 : 1;

      now.ux += (dx / pace - now.ux) * quick;
      now.uz += (dz / pace - now.uz) * quick;
    } else now.ux = now.uz = 0;
    now.slide_x += ((moving ? dx / pace : 0) - now.slide_x) * 0.3;
    now.slide_z += ((moving ? dz / pace : 0) - now.slide_z) * 0.3;
  }

  // Whether the match will call it a smash, if the swing starts just in time for the ball.
  function smashed(steps) {
    const path = flight(ball, court, Math.max(1, Math.round(steps) + 1)),
      at = path.at(-1 - SWING) ?? path[0],
      next = path[path.indexOf(at) + 1];

    return (
      stroke_at(
        { ...at, ax: next ? next.vx - at.vx : ball.ax },
        mc.vx,
        near ? mc.hand : -mc.hand,
      ).stroke_type === SMASH
    );
  }

  const direction = (ax, ay) =>
    clamp(Math.atan2(across(mc.vx + ax), ahead(mc.vy + ay)) * AIM, -0.75, 0.75);
  const volleys = (steps) =>
    ball.ay &&
    Math.abs(mc.vy) < AT_NET &&
    flight(ball, court, steps).at(-1).bound === 0
      ? 1
      : 0;
  // A swing that started as one stays one if its ball comes out a little faster or longer than meant, and the other way round.
  const cuts = (shot, more = 1) =>
    shot.kick < CUTS ||
    (Math.hypot(shot.ax, shot.ay) < SLOW * more &&
      Math.abs(
        flight(shot, court).find(({ bounce }) => bounce)?.vy ?? Infinity,
      ) <
        SHORT * more);

  function step() {
    const coming = ball.moving === 1 && ball.side === (near ? 1 : 0);

    run();
    if (coming && side === false && ball.ay) hop = HOP + SINK;
    side = coming;
    hop = Math.max(0, hop - 1);
    now.hop =
      hop > SINK
        ? Math.sin(((hop - SINK) / HOP) * Math.PI)
        : -0.7 * Math.sin((hop / SINK) * Math.PI);

    const steps = coming && ball.ay ? (ball.vy - mc.vy) / -ball.ay : Infinity;
    const wanted =
      mc.stat === PS_WAIT && steps > -2
        ? clamp((EARLY - steps) / (EARLY - READY), 0, 1)
        : 0;
    const to =
      wanted &&
      Math.sign(across(ball.vx + ball.ax * Math.max(0, steps)) || 1) * wanted;

    now.ready += (to - now.ready) * 0.35;
    // Where the ball comes from. A swing keeps to what it started with.
    if (mc.stat !== PS_STROKE)
      now.from += (wanted * direction(-ball.ax, -ball.ay) - now.from) * 0.35;

    if (mc.stat !== PS_STROKE) now.serve = 0;
    else if (was === PS_TOSS) now.serve = 1;
    was = mc.stat;

    // Whether the ball is hit overhead: only a smash, as the match calls it, and a serve, which it calls a forehand when early.
    // A ball that bounces high is still a forehand or a backhand.
    if (mc.stat === PS_WAIT)
      now.over += ((wanted && smashed(steps) ? 1 : 0) - now.over) * 0.35;
    else if (mc.stat === PS_STROKE && mc.cnt === 0)
      now.over =
        now.serve ||
        (mc.stroke_type === SMASH &&
          !(
            coming &&
            flight(ball, court, SWING).at(-1).vh * UNIT + LIFT < OVERHEAD
          ))
          ? 1
          : 0;

    // A ball taken out of the air near the net. It stays what it was once the ball is hit.
    if (mc.stat === PS_WAIT)
      now.volley = wanted ? volleys(Math.max(1, Math.round(steps) + 1)) : 0;
    else if (mc.stat === PS_STROKE && mc.cnt === 0)
      now.volley = coming ? volleys(SWING) : 0;

    // Where its shot is meant to go, and after the hit where it went, made more of so that it can be seen.
    if (mc.stat !== PS_STROKE) now.aim = now.cut = 0;
    else if (mc.cnt < SWING) {
      now.aim = mc.plan ? direction(mc.plan.x - mc.vx, mc.plan.y - mc.vy) : 0;
      now.cut = mc.plan?.shot && (mc.plan.soft || cuts(mc.plan.shot)) ? 1 : 0;
    } else if (mc.cnt === SWING && ball.side === (near ? 0 : 1)) {
      now.aim = direction(ball.ax, ball.ay);
      now.cut =
        mc.plan?.soft || cuts(ball, mc.plan?.shot ? (now.cut ? 1.25 : 0.8) : 1)
          ? 1
          : 0;
    }

    // At a swing, the place where the racket meets the ball. After the hit it stays as it was.
    if (mc.stat !== PS_STROKE) now.met = 0;
    else if (mc.cnt < SWING && coming) {
      const { vx, vy, vh: h } = flight(ball, court, SWING - mc.cnt).at(-1);
      const x = across(vx),
        z = ahead(vy);

      now.met = z > -110 && z < 150 && Math.abs(x) < 160 ? 1 : 0;
      const deep = clamp(z * UNIT, -10, 30);
      // A ball further ahead than an arm reaches is drawn higher or lower on the screen, so the racket goes most of the way there.
      const rest =
        clamp((z * 0.93 - deep * 0.45) * 0.7, -20, 35) * (near ? 1 : -1);

      Object.assign(now, {
        x: x * UNIT,
        z: deep,
        h: clamp(h * UNIT + LIFT + rest, 8, now.over === 1 ? 190 : 165),
      });
    }

    now.dive = mc.dive ? 1 : 0;
    mc.motion = { ...now };
  }

  return { step };
}

export function create_motions(t, court) {
  const motions = [t.mcPlayer0, t.mcPlayer1].map((mc, i) =>
    create_motion(mc, t.mcBall, i === 0, court),
  );
  let played_on = false;

  return {
    moved() {
      played_on = true;
      for (const motion of motions) motion.step();
    },
    // Once a point is over the match stands still, but a player in the middle of a hop still lands.
    step() {
      if (!played_on) for (const motion of motions) motion.step();
      played_on = false;
    },
  };
}
