// The computer player's decisions: where to hit, where to stand, when to come to the net. It sees only what you can
// see and runs and hits by the same rules as you. Its strength is choosing well. src/match/rules.js carries the choices out.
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

const ARM = 50; // how far to the side a player reaches

// react: steps before it runs to your shot. blur: how loosely it picks between good and bad ideas.
// serve_blur: the same for serves, which would otherwise all be aces. edge: how near the side lines it aims.
// pull: how much its player's risk moves that. Less on easy, where it would make the careful players too weak.
// flair: how much it leans on what sets its player apart. The sharper the choice, the more it needs, or they all play alike.
// steady: how far its shots stray, so that the strongest can afford its style.
// reads: how much it uses your habits. errors: how much being stretched, rushed or tired costs its aim.
// guess: the reaction it expects of you, in steps. A lower one makes it look for better shots.
// looks_ahead: how much it minds what you can do with its shot. plays_score: how safe it plays in trouble.
// shows_off: how much it goes for the lines with points to spare. That loses points, so the strongest does not.
// passing: how much it hits past you at the net, and expects you there.
// dives: how often it throws itself at a ball that passes it, at the net and further back.
// top_serves: the share of its serves that get what yours do at the top of the toss.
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

// The easiest place for a player to take the ball, and how many steps they have to spare there (below 0: too late).
// With enough, it takes the first place that has that many to spare. toward is -1 for the player at the top and 1 for the one at the bottom.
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
    const ahead = (vy - p.vy) * toward; // the ball is this far in front of the player
    const run_y = Math.max(0, ahead - front, -back - ahead);
    const spare = k - SWING - react - Math.max(run_x, run_y) / foot;

    if (spare > best.spare) best = { spare, vx: p.vx, vy: p.vy };
    if (spare > enough) break;
  }

  return best;
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));
// The share of an even spread of +-half around x that lies between low and high.
const share_in = (x, half, low, high) =>
  clamp(
    (Math.min(high, x + half) - Math.max(low, x - half)) / (2 * half),
    0,
    1,
  );

// Real players differ too little to notice in a short match, so these make more of it.
const DROPS = 2.5,
  LOBS = 10,
  SLICES = 1.2,
  LINES = 2;
const PLANNED = 5; // how much likelier a shot is when it is the next step of a plan
const AT_NET = 230; // nearer than this you are at the net
const PASS = 12; // how much likelier it then hits past you than at you, and how much less likely it plays a drop shot
const LOSING = 3; // points lost in a row, more or less, before it changes the plan
const NERVE = 0.05,
  SHAKY = 0.2; // what a percent more or less on break points and in double faults does to the aim

// The shots a plan starts with, and what it goes on with. across is the side that is across the court, -1 or 1.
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

const DEPTH = 110; // how much further back a player with deep 1 waits
const USUAL = { drop: 1.3, slice: 15, lob: 1.3 }; // the average player's, in percent
const FRESH = [1, 1, 1];
const HABITS = 5; // from each third of the court, and on serve from each side
const KEEPS = 0.7; // how much of what it knew about you is left at the next match

// memory is what memory() gave at the end of the last match against you.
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
  // How often you hit left, middle or right.
  const habits = Array.from({ length: HABITS }, (_, from) =>
    (memory?.[from] ?? FRESH).map((n) => 1 + (n - 1) * KEEPS),
  );
  // Points won and played after its shots to each third of your court.
  const results = Array.from({ length: 3 }, () => ({ won: 1, played: 2 }));
  let last = null;
  let rolled = []; // the random numbers that the look of its swing was picked by. Its shot goes by them too
  let rushes = 0; // how often you hit from near the net, from 0 to 1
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

  // You hit to x. Older shots count for less, so a change of plan is noticed. Returns whether it saw that coming.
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

  // How far its aim strays on a break point against it (serving) or for it.
  const nerve = (serving) => 1 - NERVE * pressure[serving ? 0 : 1];

  // Being stretched, rushed or tired widens its shots. This is how you make it miss.
  const strain = ({ stretch, late, tired }) =>
    1 + errors * (0.5 * stretch + 0.4 * late + 0.6 * tired);

  // How likely your best answer from there is to beat it, from 0 to 1: a plain shot to its left, middle or right.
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

  // Picks a shot by its chance to win the point, times how often this player goes for it. try_shot(x, y, pace, kick) gives the ball as that shot would leave.
  // you: { vx, vy, moving (-1, 0, 1), foot, weak (-1 or 1: the side of your weaker stroke, or 0) }
  // me: { vx, vy, foot }, itself. bold is what the score asks for, from -1 (no risks) to 1. from is where it hits the ball, across, and stroke is 'fore' or 'back'. stretched: it has little time.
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
    // A shot lands evenly within a third of the target area around its aim, times the spread, as yours do.
    const off = spread * (serve ? 1 : steady),
      half_x = ((x2 - x1) / 6) * off,
      half_y = ((depth - near) / 6) * off;
    const daring = bold * (bold > 0 ? shows_off : plays_score),
      line =
        edge * (1 - 0.4 * daring) * (1 + pull * (0.5 - (style.risk ?? 0.5))); // nearer the lines when it is ahead or likes risks, and further inside in trouble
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

      // The shots that only some players have: one with a high bounce, and a slow one with a low bounce.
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
      // Someone already running one way needs longer to turn back.
      const turn = you.moving && Math.sign(x - you.vx) === -you.moving ? 3 : 0;
      const take = best_take(path, {
        ...you,
        react: guess + turn,
        toward: 1,
        volley: !serve,
      });
      const wins = sigmoid(-take.spare / 2.5);
      const pulled = Math.min(1, Math.abs(take.vx) / 200); // out of the middle: the next shot has an open court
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
      if (kind === "lob" && stretched) next += 0.2; // it buys the time to get back
      // The higher the risk, the less a miss counts.
      const missing = second_serve
        ? 1
        : (serve ? 0.25 : 1 - 0.4 * risk) * (1 - 0.4 * daring);

      idea.value = (wins + (1 - wins) * next) * (1 - (1 - lands) * missing);
      Object.assign(idea, {
        take,
        pressing: wins + 0.5 * hurried + 0.3 * pulled,
      });
    }

    // One shot further: a shot that you can answer well is worth less, and one that you can only return weakly is worth more.
    if (!serve && looks_ahead)
      for (const idea of ideas) {
        const control = clamp((idea.take.spare + 2) / 10, 0, 1); // how freely you hit it

        idea.value +=
          looks_ahead *
          clamp((0.35 - threat(idea.take, me) * control) * 0.28, -0.22, 0.12);
      }

    // Picks at random. The better a shot and the more this player likes it, the more likely it is.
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
    // At the net it passes you, and also on your way there once it has seen you come in often.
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
            ); // its special shots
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
    last.wide = Math.abs(last.x) > 80; // the outermost aim, also of a careful player
    const astray = second_serve ? 1 + SHAKY * faults : 1;
    const [rx, ry] = [roll(), roll()];

    return {
      ...last,
      x: last.x + (rx - 0.5) * 2 * half_x * astray,
      y: last.y + (ry - 0.5) * 2 * half_y * astray,
    };
  }

  const aim = (setup) => choose(setup, () => rolled.shift() ?? random());

  // The shot it would pick now, for the look of its swing. It is nearly always the one that aim() then picks at the hit.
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

  // Whether it comes in behind its last shot: a strong one, or the one its plan comes in behind.
  const attack = (net_skill) =>
    !!last &&
    last.kind !== "lob" &&
    last.kind !== "drop" &&
    last.pressing +
      0.05 * (net_skill - NEUTRAL) +
      0.06 * (net - 12) +
      (next_step() === "net" ? 0.35 : 0) >
      1.12;

  // How far behind the baseline it waits for your serve. It comes closer for a second one.
  const return_depth = (second_serve) =>
    20 + DEPTH * deep() * (second_serve && deep() > 0 ? 0.3 : 1);

  // Where to wait for your next shot: the middle if that covers everything, or else nearer to where you like to hit.
  // shortcut: it never leans further than it must, because anyone who then aims the other way beats it easily.
  function stand({ you, foot, speed, at_net }) {
    const y = at_net ? -150 : -COURT_H - 10 - DEPTH * deep();
    const from = last?.take ?? you;
    const odds = chances(third(from.vx));
    // It counts on only 0.6 of its run, because arriving early beats just reaching the ball.
    const shots = [-120, 0, 120].map((x, i) => {
      const part = (from.vy - y) / (from.vy + 280); // the ball flies on past where it lands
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
    // With time to spare it runs round the ball to its better stroke.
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

// Whether a saved memory is one that memory() could have given.
export const is_memory = (list) =>
  Array.isArray(list) &&
  list.length === HABITS &&
  list.every(
    (counts) =>
      Array.isArray(counts) &&
      counts.length === FRESH.length &&
      counts.every((n) => Number.isFinite(n) && n >= 1 && n < 20),
  );

// The plainest of your habits in what a rival remembers, in words, or null.
export function habit_text(memory) {
  let best = { share: 0.55 }; // a third is chance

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
