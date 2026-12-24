// What a player's figure has to know to move like one: which way they run, where the ball will be met, and how early to turn for
// it. It only watches the match, once a step, and nothing in the match reads it. All of it is numbers, so that the replay on
// television can keep it and play it slowly. x grows towards the racket's side and z the way they face, as in src/poses.js.
const PS_WAIT = 1, PS_STROKE = 3, HIT = 3, GRAVITY = 0.8; // as in src/match.js
const UNIT = 1.85; // sizes of src/hero.js in a court unit
const EARLY = 13, READY = 5; // steps before the ball comes at which the racket starts to go back, and at which it is there
const HOP = 7, SINK = 6; // steps of the hop as the opponent hits, and of the landing
const clamp = (v, low, high) => Math.max(low, Math.min(high, v));

export function createMotion(mc, ball, near) {
  const now = { ux: 0, uz: 0, slide_x: 0, slide_z: 0, ready: 0, hop: 0, met: 0, x: 0, h: 0, z: 0 };
  let last = null, side = null, hop = 0;

  const across = (x) => (x - mc.vx) * mc.hand * (near ? 1 : -1);
  const ahead = (y) => (y - mc.vy) * (near ? -1 : 1);

  // Where the ball will be after some more steps.
  function after(steps) {
    let { vx, vy, vh, down } = ball;
    for (let i = 0; i < steps; i++) {
      vh += ball.up - down;
      down += GRAVITY;
      vx += ball.ax;
      vy += ball.ay;
    }
    return { x: across(vx), z: ahead(vy), h: Math.max(0, vh) };
  }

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

  function step() {
    const coming = ball.moving === 1 && ball.side === (near ? 1 : 0);
    run();
    if (coming && side === false && ball.ay) hop = HOP + SINK;
    side = coming;
    hop = Math.max(0, hop - 1);
    now.hop = hop > SINK ? Math.sin(((hop - SINK) / HOP) * Math.PI) : -0.7 * Math.sin((hop / SINK) * Math.PI);

    // The shoulders turn to the side the ball comes on.
    const steps = coming && ball.ay ? (ball.vy - mc.vy) / -ball.ay : Infinity;
    const wanted = mc.stat === PS_WAIT && steps > -2 ? clamp((EARLY - steps) / (EARLY - READY), 0, 1) : 0;
    const to = wanted && Math.sign(across(ball.vx + ball.ax * Math.max(0, steps)) || 1) * wanted;
    now.ready += (to - now.ready) * 0.35;

    // At a swing, the place where the racket meets the ball. After the hit it stays as it was.
    if (mc.stat !== PS_STROKE) now.met = 0;
    else if (mc.cnt < HIT && coming) {
      const { x, z, h } = after(HIT - 1 - mc.cnt);
      now.met = z > -110 && z < 150 && Math.abs(x) < 160 ? 1 : 0;
      const deep = clamp(z * UNIT, -10, 30);
      // A ball further ahead than an arm reaches is drawn higher or lower on the screen, so the racket goes most of the way there.
      const rest = clamp((z * 0.93 - deep * 0.45) * 0.7, -20, 35) * (near ? 1 : -1);
      Object.assign(now, { x: x * UNIT, z: deep, h: clamp(h * UNIT + 10 + rest, 8, 150) });
    }
    mc.motion = { ...now };
  }
  return { step };
}
