// Computer decisions: where to hit, stand, when to net. Sees only what you see, same rules. rules.js carries them out.
import { TOUR } from "../styles.js";
import { clamp } from "../util.js";
import {
  COURT_H,
  COURT_W,
  flight,
  HIT_Z,
  launch,
  NEAREST,
  NEUTRAL,
  SWING,
  target_area,
} from "./physics.js";

const ARM = 50; // sideways reach

// react: steps before it runs to your shot
// blur: looseness between good and bad ideas
// serve_blur: same for serves, or all would be aces
// edge: aim's nearness to side lines
// pull: how much player risk moves edge; low on easy, or careful players are too weak
// flair: weight of the player's own style; sharper choices need more
// steady: shot spread
// reads: use of your habits
// errors: aim lost when stretched, rushed, tired
// guess: your expected reaction, steps; lower = better shots
// looks_ahead: weight of your answer
// plays_score: safety in trouble
// shows_off: goes for lines when ahead; loses points
// passing: hits past you at the net, expects you there
// dives: odds, at the net and further back
// top_serves: share hit at the top of the toss
export const STRENGTHS = {
  easy: {
    react: 7.8,
    blur: 0.16,
    flair: 1.8,
    steady: 0.8,
    serve_blur: 1.3,
    edge: 0.23,
    pull: 0.2,
    reads: 0.78,
    errors: 0.98,
    guess: 7.5,
    looks_ahead: 0,
    plays_score: 0,
    shows_off: 0,
    passing: 0,
    dives: [0, 0],
    top_serves: 0.1,
  },
  normal: {
    react: 6.5,
    blur: 0.08,
    flair: 2,
    steady: 0.75,
    serve_blur: 1.05,
    edge: 0.21,
    pull: 0.5,
    reads: 0.96,
    errors: 0.9,
    guess: 7,
    looks_ahead: 0.6,
    plays_score: 0.6,
    shows_off: 0.6,
    passing: 0.5,
    dives: [0, 0],
    top_serves: 0.3,
  },
  hard: {
    react: 5,
    blur: 0.035,
    flair: 3,
    steady: 0.7,
    serve_blur: 0.7,
    edge: 0.18,
    pull: 0.5,
    reads: 1,
    errors: 0.7,
    guess: 7,
    looks_ahead: 1,
    plays_score: 1,
    shows_off: 0,
    passing: 1,
    dives: [0.8, 0.6],
    top_serves: 0.6,
  },
};

// Easiest place to take the ball, and steps to spare (< 0 = late): the first with enough. toward: -1 top player, 1
// bottom.
function best_take(
  path,
  {
    vx,
    vy,
    foot,
    react,
    toward,
    volley = true,
    reach = ARM,
    front = 110,
    back = 70,
    enough = Infinity,
  },
) {
  let best = { spare: -99, vx: path.at(-1).vx, vy: path.at(-1).vy };

  for (let k = SWING; k < path.length; k++) {
    const p = path[k];

    if (p.bound > 1) break;
    if (p.vh > HIT_Z || p.vy * toward < NEAREST || (p.bound === 0 && !volley))
      continue;
    const run_x = Math.max(0, Math.abs(p.vx - vx) - reach);
    const ahead = (vy - p.vy) * toward; // ball this far in front
    const run_y = Math.max(0, ahead - front, -back - ahead);
    const spare = k - SWING - react - Math.max(run_x, run_y) / foot;

    if (spare > best.spare) best = { spare, vx: p.vx, vy: p.vy };
    if (spare > enough) break;
  }

  return best;
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));
// Share of x ± half within low..high.
const share_in = (x, half, low, high) =>
  clamp(
    (Math.min(high, x + half) - Math.max(low, x - half)) / (2 * half),
    0,
    1,
  );

// Exaggerated: real differences are too small for short matches.
const DROPS = 2.5,
  LOBS = 10,
  SLICES = 1.2,
  LINES = 2;
const PLANNED = 5; // plan's next shot, times likelier
const AT_NET = 230; // nearer = at the net
const PASS = 12; // passing shot, times likelier; drop shot, times rarer
const LOSING = 3; // ~points lost in a row before a new plan
const NERVE = 0.05,
  SHAKY = 0.2; // aim change per % in break points, double faults

// First shots of a plan and what follows. across: cross-court side, -1 or 1.
const AFTER = {
  slice: (shot) => shot.kind === "slice",
  heavy: (shot) => shot.kind === "heavy",
  wide: (shot) => shot.wide,
  deep: (shot) => !shot.kind && shot.y >= 300,
};
const THEN = {
  drop: (idea) => idea.kind === "drop",
  middle: (idea) => !idea.kind && idea.x === 0,
  line: (idea, { across }) => !idea.kind && idea.x * across < -60,
  open: (idea, { you }) => !idea.kind && idea.x * Math.sign(you.vx) < -60,
  behind: (idea, { you }) => !idea.kind && idea.x * Math.sign(you.vx) > 60,
  net: () => false, // attack() does it
};

const DEPTH = 110; // extra distance back at deep 1
const USUAL = { drop: 1.3, slice: 15, lob: 1.3 }; // tour average, %
const FRESH = [1, 1, 1];
const HABITS = 5; // per 1/3 of the court, and serve side
const KEEPS = 0.7; // share of memory kept for the next match

// memory: memory() after the last match with you.
export function create_brain({ opponent, style = {}, court, random, memory }) {
  const {
    react,
    blur,
    flair,
    steady,
    serve_blur,
    edge,
    pull,
    reads,
    errors,
    guess,
    looks_ahead,
    plays_score,
    shows_off,
    passing,
    dives,
    top_serves,
  } = STRENGTHS[opponent];
  const {
    net = 12,
    backhand = 0,
    risk = 0,
    drop = 1.3,
    heavy = 0,
    slice = 0,
    lob = 1.3,
    wall = 0,
    first,
    second,
    faults = 0,
    pressure = [0, 0],
    plans = [],
  } = { ...style, ...style[court.surface] };
  // Your hits left, middle, right.
  const habits = Array.from({ length: HABITS }, (_, from) =>
    (memory?.[from] ?? FRESH).map((n) => 1 + (n - 1) * KEEPS),
  );
  // Points won, played per 1/3 of your court.
  const results = Array.from({ length: 3 }, () => ({ won: 1, played: 2 }));
  let last = null;
  let rolled = []; // random numbers behind its swing's look, reused by the shot
  let rushes = 0; // how often you hit from near the net, 0..1
  let plan = 0,
    losing = 0;
  const deep = () => plans[plan]?.[2] ?? style.deep ?? 0;
  const next_step = () =>
    last && plans[plan] && AFTER[plans[plan][0]](last) ? plans[plan][1] : null;

  const third = (x) => (x < -60 ? 0 : x > 60 ? 2 : 1);

  const chances = (from) => {
    const sum = habits[from].reduce((a, b) => a + b);

    return habits[from].map((n) => (1 - reads) / 3 + (reads * n) / sum);
  };

  const place = (you, serve_pos) =>
    serve_pos ? (serve_pos > 0 ? 3 : 4) : third(you.vx);

  // You hit to x. Old shots fade. Returns whether it expected that.
  function watch(you, x, serve_pos = 0) {
    if (!serve_pos) rushes += ((you.vy < AT_NET ? 1 : 0) - rushes) * 0.2;
    const from = place(you, serve_pos);
    const to = third(
      serve_pos ? (x + (Math.sign(serve_pos) * COURT_W) / 2) * 2 : x,
    );
    const expected = chances(from)[to] > 0.5;

    habits[from] = habits[from].map(
      (n, i) => 1 + (n - 1) * 0.85 + (i === to ? 1.5 : 0),
    );

    return expected;
  }

  // Aim spread on break points, serving or returning.
  const nerve = (serving) => 1 - NERVE * pressure[serving ? 0 : 1];

  // Stretched, rushed or tired = wider shots. How you make it miss.
  const strain = ({ stretch, late, tired }) =>
    1 + errors * (0.5 * stretch + 0.4 * late + 0.6 * tired);

  // Odds your best answer wins, 0..1: plain shot left, middle, right.
  function threat({ vx, vy }, me) {
    const ball = { vx, vy, vh: 38, down: 0, spin: 7, kick: 1 };

    return Math.max(
      ...[-150, 0, 150].map((x) => {
        const path = flight(
          {
            ...ball,
            ...launch(ball, x, -300, {
              side: 0,
              max_speed: 23,
              factor: 1,
              wind: court.wind,
            }),
          },
          court,
        );

        return sigmoid(
          -best_take(path, { ...me, react: 3, toward: -1 }).spare / 3,
        );
      }),
    );
  }

  // Picks by win chance x player's taste.
  // try_shot(x, y, pace, kick): ball after that shot
  // you: { vx, vy, moving: -1 | 0 | 1, foot, weak: -1 | 1 (weak stroke side) | 0 }
  // me: { vx, vy, foot }, the computer
  // bold: -1 (safe)..1, from the score
  // from: x of contact. stroke: 'fore' | 'back'. stretched: short of time
  function choose(
    {
      you,
      me,
      bold = 0,
      spread,
      serve_pos = 0,
      second_serve = false,
      volleying = false,
      stretched = false,
      from = 0,
      stroke = "fore",
      try_shot,
    },
    roll,
  ) {
    const serve = !!serve_pos;
    const [x1, x2, near, depth] = target_area(serve, serve_pos, 1);
    // Lands evenly within 1/3 of the target x spread, like yours.
    const off = spread * (serve ? 1 : steady),
      half_x = ((x2 - x1) / 6) * off,
      half_y = ((depth - near) / 6) * off;
    const daring = bold * (bold > 0 ? shows_off : plays_score),
      line =
        edge * (1 - 0.4 * daring) * (1 + pull * (0.5 - (style.risk ?? 0.5))); // nearer lines if ahead or risky, inside if in trouble
    const parts = serve
      ? [1 / 6, 1 / 2, 5 / 6]
      : [line, 0.25, 0.4, 0.5, 0.6, 0.75, 1 - line];
    const xs = parts.map((part) => x1 + (x2 - x1) * part);
    const deep = serve
      ? [7, 9, 11].map((part) => (depth * part) / 12)
      : [200, 260, 300, 320];
    const ideas = xs.flatMap((x) => deep.map((y) => ({ x, y, pace: 1 })));

    if (!serve && !volleying) {
      for (const x of [xs[0], xs[1], xs[5], xs[6]])
        ideas.push({ x, y: 110, pace: 0.55, kind: "drop" });

      // Player specials: high bounce, and slow with low bounce.
      for (const x of xs) {
        if (heavy && stroke === "fore")
          ideas.push({ x, y: 280, pace: 0.95, kick: 1.3, kind: "heavy" });
        if (slice && stroke === "back")
          ideas.push({ x, y: 270, pace: 0.72, kick: 0.62, kind: "slice" });
      }

      if (you.vy < AT_NET || stretched)
        for (const x of [xs[1], xs[3], xs[5]])
          ideas.push({ x, y: 310, pace: 0.5, kind: "lob" });
    }

    for (const idea of ideas) {
      const { x, y, kind } = idea;
      const path = flight(try_shot(x, y, idea.pace, idea.kick), court);
      const falls = (court.wind && path.find((p) => p.bounce)) || {
        vx: x,
        vy: y,
      };
      const lands =
        share_in(falls.vx, half_x, x1, x2) *
        share_in(falls.vy, half_y, 0, depth);
      // Turning back takes longer.
      const turn = you.moving && Math.sign(x - you.vx) === -you.moving ? 3 : 0;
      const take = best_take(path, {
        ...you,
        react: guess + turn,
        toward: 1,
        volley: !serve,
      });
      const wins = sigmoid(-take.spare / 2.5);
      const pulled = Math.min(1, Math.abs(take.vx) / 200); // off the middle: next shot has open court
      const hurried = clamp(1 - take.spare / 14, 0, 1);
      const to_weak =
        you.weak && Math.sign(take.vx - you.vx) === you.weak ? 1 : 0;
      const { won, played } = results[third(x)];
      let next =
        0.38 +
        0.2 * pulled +
        0.14 * hurried +
        (0.05 + 0.2 * backhand) * to_weak +
        reads * 0.25 * (won / played - 0.5);

      if (kind === "heavy") next += 0.16 * to_weak;
      if (!kind && y >= 300) next += 0.12 * wall;
      if (kind === "lob" && stretched) next += 0.2; // buys time to get back
      // More risk = misses count less.
      const missing = second_serve
        ? 1
        : (serve ? 0.25 : 1 - 0.4 * risk) * (1 - 0.4 * daring);

      idea.value = (wins + (1 - wins) * next) * (1 - (1 - lands) * missing);
      Object.assign(idea, {
        take,
        pressing: wins + 0.5 * hurried + 0.3 * pulled,
      });
    }

    // 1 shot ahead: worth less if you can answer well, more if weakly.
    if (!serve && looks_ahead)
      for (const idea of ideas) {
        const control = clamp((idea.take.spare + 2) / 10, 0, 1); // how freely you hit it

        idea.value +=
          looks_ahead *
          clamp((0.35 - threat(idea.take, me) * control) * 0.28, -0.22, 0.12);
      }

    // Random, favours better and liked shots.
    const shares = {
      drop: (DROPS * drop) / 100,
      slice: (SLICES * slice) / 100,
      heavy: heavy / 100,
      lob: (LOBS * lob) / 100,
    };
    const count = (kind) => ideas.filter((idea) => idea.kind === kind).length;
    const rest =
      1 -
      Object.keys(shares).reduce(
        (sum, kind) => sum + (count(kind) ? shares[kind] : 0),
        0,
      );
    const across = -Math.sign(from) || 1;
    const zones =
      serve && (second_serve ? second : first)?.[serve_pos > 0 ? 0 : 1];
    const then = !serve && THEN[next_step()];
    // Passes you at the net, and on the way if you come in often.
    const passes = serve ? 0 : passing * (you.vy < AT_NET ? 1 : rushes);

    const past = ({ kind, take }) => {
      if (kind === "drop") return 1 / (1 + (PASS - 1) * passes);

      return !kind && Math.abs(take.vx - you.vx) > 100
        ? 1 + (PASS - 1) * passes
        : 1;
    };

    const taste = (idea) => {
      if (serve)
        return zones
          ? zones[2 - Math.floor(Math.abs(idea.x) / 60)] / 100
          : 1 / 3;
      const way = Math.abs(idea.x) < 30 ? 1 : idea.x * across > 0 ? 0 : 2;
      const likes =
        style[stroke] && !volleying
          ? (style[stroke][way] / TOUR[stroke][way]) ** LINES
          : 1;
      const more =
        idea.kind === "heavy"
          ? 2
          : Math.max(
              1,
              { drop, slice, lob }[idea.kind] / USUAL[idea.kind] || 1,
            ); // specials
      const own = likes * (then && then(idea, { you, across }) ? PLANNED : 1);

      return (
        ((idea.kind ? shares[idea.kind] : rest) / count(idea.kind)) *
        own ** flair *
        more ** (2 * (flair - 1)) *
        past(idea)
      );
    };

    const top = Math.max(...ideas.map((idea) => idea.value));
    const weights = ideas.map(
      (idea) =>
        taste(idea) *
        Math.exp((idea.value - top) / (serve ? serve_blur : blur)),
    );
    let pick = roll() * weights.reduce((a, b) => a + b);

    last =
      ideas[
        Math.max(
          0,
          weights.findIndex((weight) => (pick -= weight) <= 0),
        )
      ];
    last.wide = Math.abs(last.x) > 80; // max aim, even if careful
    const astray = second_serve ? 1 + SHAKY * faults : 1;
    const [rx, ry] = [roll(), roll()];

    return {
      ...last,
      x: last.x + (rx - 0.5) * 2 * half_x * astray,
      y: last.y + (ry - 0.5) * 2 * half_y * astray,
    };
  }

  const aim = (setup) => choose(setup, () => rolled.shift() ?? random());

  // Shot it would pick now, for the swing's look. aim() nearly always agrees.
  function intend(setup) {
    const before = last,
      rolls = [];
    const shot = choose(setup, () => {
      rolls.push(random());

      return rolls.at(-1);
    });

    last = before;
    rolled = rolls;

    return shot;
  }

  // Follow its shot in? If strong, or planned.
  const attack = (net_skill) =>
    !!last &&
    last.kind !== "lob" &&
    last.kind !== "drop" &&
    last.pressing +
      0.05 * (net_skill - NEUTRAL) +
      0.06 * (net - 12) +
      (next_step() === "net" ? 0.35 : 0) >
      1.12;

  // Distance behind the baseline on your serve; less on a 2nd.
  const return_depth = (second_serve) =>
    20 + DEPTH * deep() * (second_serve && deep() > 0 ? 0.3 : 1);

  // Where to wait: the middle if it covers all, else nearer your favourite side. shortcut: leans only as needed, or
  // aiming the other way beats it.
  function stand({ you, foot, speed, at_net }) {
    const y = at_net ? -150 : -COURT_H - 10 - DEPTH * deep();
    const from = last?.take ?? you;
    const odds = chances(third(from.vx));
    // Counts on 0.6 of its run: early beats just in time.
    const shots = [-120, 0, 120].map((x, i) => {
      const part = (from.vy - y) / (from.vy + 280); // ball flies on after landing
      const time =
        (Math.hypot(x - from.vx, from.vy + 280) / speed) *
        part *
        (at_net ? 1 : 1.25);

      return {
        x: from.vx + (x - from.vx) * part,
        chance: odds[i],
        covers: ARM + 0.6 * foot * Math.max(0, time - react - SWING),
      };
    });
    let best = { x: 0, cost: Infinity };

    for (let x = -120; x <= 120; x += 10) {
      const cost =
        shots.reduce(
          (sum, s) =>
            sum + s.chance * Math.max(0, Math.abs(s.x - x) - s.covers) ** 2,
          0,
        ) +
        0.02 * x * x;

      if (cost < best.cost) best = { x, cost };
    }

    return { x: best.x, y };
  }

  function lean(serve_pos) {
    const odds = chances(place(null, serve_pos));

    return clamp((odds[2] - odds[0]) * 60, -35, 35);
  }

  function chase({ ball, me, foot, fore, more_reach }) {
    const path = flight(ball, court);
    const landing = path.find((p) => p.bounce);
    const at = {
      vx: me.vx,
      vy: me.vy,
      foot,
      react: 0,
      toward: -1,
      volley: me.vy > -250,
      reach: ARM + more_reach,
      front: 20,
      back: 20,
    };
    const take = best_take(path, { ...at, enough: 6 });
    // With time, runs round to its better stroke.
    const side = take.spare > 8 ? fore : Math.sign(me.vx - take.vx) || fore;

    return {
      x: take.vx + side * 25,
      y: clamp(take.vy - 15, -450, -60),
      landing,
    };
  }

  function learn(won) {
    losing = won ? Math.max(0, losing - 1) : losing + 1;
    if (losing >= LOSING && plans.length > 1) [plan, losing] = [1 - plan, 0];
    if (!last) return;
    const result = results[third(last.x)];

    result.won = 1 + (result.won - 1) * 0.9 + (won ? 1 : 0);
    result.played = 2 + (result.played - 2) * 0.9 + 1;
    last = null;
  }

  const memory_of = () =>
    habits.map((list) => list.map((n) => Math.round(n * 100) / 100));

  return {
    react,
    top_serves,
    dives,
    memory: memory_of,
    watch,
    nerve,
    strain,
    aim,
    intend,
    attack,
    return_depth,
    stand,
    lean,
    chase,
    learn,
  };
}

// Could memory() have given this?
export const is_memory = (list) =>
  Array.isArray(list) &&
  list.length === HABITS &&
  list.every(
    (counts) =>
      Array.isArray(counts) &&
      counts.length === FRESH.length &&
      counts.every((n) => Number.isFinite(n) && n >= 1 && n < 20),
  );

// Your plainest habit in a rival's memory, in words, or null.
export function habit_text(memory) {
  let best = { share: 0.55 }; // 1/3 is chance

  memory?.forEach((counts, from) => {
    const seen = counts.map((n) => n - 1),
      sum = seen.reduce((a, b) => a + b);

    if (sum < 3) return;
    seen.forEach((n, to) => {
      if (n / sum > best.share) best = { share: n / sum, from, to };
    });
  });
  const { share, from, to } = best;

  if (from === undefined) return null;
  const what =
    from < 3
      ? `hit ${["left", "to the middle", "right"][to]} from the ${["left", "middle", "right"][from]}`
      : `serve ${to === 1 ? "at the body" : (to === 0) === (from === 3) ? "wide" : "down the middle"} from the ${from === 3 ? "right" : "left"}`;

  return `you ${what} ${Math.round(share * 10)} times out of 10`;
}
