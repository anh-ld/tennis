// Figure motion: run direction, contact point, early turn. Reads the match once a step, never the reverse. Numbers
// only, so tv.js can store it. Axes: see pose_math.js.
import { AIM } from "../figure/swing.js"; // body turn beyond the ball
import { clamp } from "../util.js";
import { flight, SMASH, stroke_at, SWING } from "./physics.js";
import { LIFT, TALL } from "./stage.js";
import { PS_STROKE, PS_TOSS, PS_WAIT } from "./states.js";

const UNIT = 100 / TALL; // hero.js units per court unit
const OVERHEAD = 125; // smash below this = forehand swing
const EARLY = 13,
  READY = 5; // steps before the ball: racket starts back, racket ready
const AT_NET = 250; // nearer: volleys are punched
const CUTS = 0.8,
  SLOW = 15,
  SHORT = 170; // slice: max bounce. drop shot: max speed, max distance from the net
const HOP = 7,
  SINK = 6; // steps of hop, of landing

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
      // First step from standing: direct.
      const quick = now.ux || now.uz ? 0.45 : 1;

      now.ux += (dx / pace - now.ux) * quick;
      now.uz += (dz / pace - now.uz) * quick;
    } else now.ux = now.uz = 0;
    now.slide_x += ((moving ? dx / pace : 0) - now.slide_x) * 0.3;
    now.slide_z += ((moving ? dz / pace : 0) - now.slide_z) * 0.3;
  }

  // Will it be a smash, if swung just in time?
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
  // A swing keeps its type if the ball comes out slightly different.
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
    // Ball origin, fixed at swing start.
    if (mc.stat !== PS_STROKE)
      now.from += (wanted * direction(-ball.ax, -ball.ay) - now.from) * 0.35;

    if (mc.stat !== PS_STROKE) now.serve = 0;
    else if (was === PS_TOSS) now.serve = 1;
    was = mc.stat;

    // Overhead: smash or serve (the match calls early serves forehands). High bounces are not.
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

    // Volley near the net, kept after the hit.
    if (mc.stat === PS_WAIT)
      now.volley = wanted ? volleys(Math.max(1, Math.round(steps) + 1)) : 0;
    else if (mc.stat === PS_STROKE && mc.cnt === 0)
      now.volley = coming ? volleys(SWING) : 0;

    // Shot direction: planned, then real. Exaggerated.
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

    // Contact point, kept after the hit.
    if (mc.stat !== PS_STROKE) now.met = 0;
    else if (mc.cnt < SWING && coming) {
      const { vx, vy, vh: h } = flight(ball, court, SWING - mc.cnt).at(-1);
      const x = across(vx),
        z = ahead(vy);

      now.met = z > -110 && z < 150 && Math.abs(x) < 160 ? 1 : 0;
      const deep = clamp(z * UNIT, -10, 30);
      // Ball out of reach is drawn off-height; racket goes most of the way.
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
    // After a point a hop still lands.
    step() {
      if (!played_on) for (const motion of motions) motion.step();
      played_on = false;
    },
  };
}
