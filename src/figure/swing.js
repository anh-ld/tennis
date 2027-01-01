// Fits a stroke to its ball: where it is met, where it comes from and where the shot goes.
import { clamp } from "../util.js";
import {
  HEAD_AT,
  base,
  between,
  blend,
  plus,
  ramp,
  shaft,
  stance_of,
} from "./pose_math.js";
import { pose_at } from "./poses.js";
import { how_far } from "./reach.js";
import {
  LOADED,
  LUNGES,
  REACH,
  SAVED,
  SAVES,
  STROKES,
  TRAILED,
} from "./strokes.js";

export const is_overhead = (name) => name === "smash" || name === "strike";

// Whether a serve or a smash swings to the racket's side. aim is as in follow. Halfway between the two the racket would point up.
export const swings_out = (aim) => aim > 0.04;

// A stroke at a frame, for a player whose motion is as in src/match/motion.js, or null for a stroke that does not look at its ball.
// aim and out may still be on their way to it, and save is how the player gets to a ball at full stretch.
export function swing(
  name,
  frame,
  motion,
  { aim = motion?.aim ?? 0, out = swings_out(aim), save } = {},
) {
  const over = is_overhead(name);
  const plain = over
    ? pose_at(out ? `${name}_out` : name, frame)
    : straight(
        pose_at(name, frame),
        name,
        frame,
        aim,
        motion?.met ? motion.x : undefined,
      );

  if (!motion) return plain;

  return follow(
    motion.met ? meet(plain, name, frame, { ...motion, save }) : plain,
    frame,
    aim,
    motion.from,
    over,
  );
}

// How much of the lunge, and of the arm's own reach, there is at each frame of a stroke.
const BODY = [
  [1, 0.6],
  [3, 1],
  [6, 1],
  [8, 0.85],
  [11, 0.5],
  [15, 0.12],
  [18, 0],
];
const DRIVES = ["fore", "fore_lasso", "fore_jump", "fore_wide"];
const RISE = [
  [1, 0.6],
  [3, 1],
  [4.5, 0.6],
  [7, 0],
  [18, 0],
]; // the same for bent knees that push up hard through the ball
const LEAP = [
  [1, 0],
  [3, 1],
  [4, 0.95],
  [7, 0],
]; // the jump to a ball above the reach
const ARM = [
  [1, 0.45],
  [3, 1],
  [5, 0.5],
  [7.5, 0.15],
  [11, 0],
];

// How far the body still has to go for the hand to get there, as an arm is only so long.
const REACHES = 27;

function short_of(chest, twist, hand) {
  const gap = plus(
      hand,
      plus(chest, [12 * Math.cos(twist), 0, -12 * Math.sin(twist)]),
      -1,
    ),
    far = Math.hypot(...gap);

  return far > REACHES
    ? gap.map((v) => (v * Math.min(45, far - REACHES)) / far)
    : [0, 0, 0];
}

// Bends a stroke so that the racket meets the ball at (x, z), h above the ground: a long step for a wide ball, bent knees for a
// low one, a hop for a high one, and room for the arm when it comes at the body.
function meet(pose, label, frame, { x, h, z, save = null, dive = 0 }) {
  const smash = is_overhead(label),
    way = label.startsWith("fore") || smash ? 1 : -1;
  const body = ramp(BODY, frame),
    arm = ramp(smash ? REACH : ARM, frame); // after an overhead the arm must be free to stretch out
  const hit = { ...base, ...STROKES[label].find(([at]) => at === 3)[1] };
  const far = Math.max(0, x * way);
  // The arms need room, so the player steps away from a ball that is too near, and points the racket ahead at one that comes at the body.
  const room = smash
      ? 0
      : clamp((way > 0 ? 70 : 54) - far, 0, way > 0 ? 46 : 34),
    jammed = smash ? 0 : clamp(24 - far, 0, 24) / 24;
  const wide = smash ? 0 : clamp((far - 52) / 42, 0, 1),
    tight = smash ? 0 : clamp((42 - far - room) / 42, 0, 1);
  const low = smash ? 0 : 0.8 * clamp((44 - h) / 34, 0, 1),
    high = smash ? 0 : clamp((h - 88) / 45, 0, 1);
  let leap = smash
    ? -clamp(h - 148, 0, 20)
    : -9 * high - 26 * clamp((h - 112) / 45, 0, 1);
  const jumps = label.startsWith("smash") ? clamp(x - 40, 0, 24) : 0; // a smash also jumps to a ball far out, with the legs
  const side = smash ? clamp((x - 16) * 0.35, -9, 12) + jumps : 0;
  const hip = [
    way * ((way > 0 ? 14 : 20) * wide - 3 * tight - room) +
      side * 0.6 +
      jumps * 0.35,
    9 * wide + 19 * low * (1 - 0.6 * wide),
  ];
  const chest = [
    way * (23 * wide - 7 * tight - room) + side,
    12 * wide + 24 * low * (1 - 0.6 * wide),
    9 * low + 3 * wide,
  ];
  // The outer foot steps to a ball on the forehand. On the backhand the racket's foot crosses over in front.
  const out =
    way > 0 ? [28 * wide - room, 0, -2 * wide] : [-38 * wide + room, 0, wide];
  const push =
    way > 0
      ? [2 * wide - room, -3 * wide, -4 * wide]
      : [13 * wide + room, -3 * wide, -5 * wide];

  for (const foot of [out, push]) foot[0] += jumps * 0.85;

  // What is left between the racket and the ball is for the arm and the wrist.
  const turned = {
    turn: hit.turn + (smash ? 0 : way * clamp((58 - h) / 75, -0.6, 0.45)),
    tip: hit.tip + (way > 0 ? 0 : 1.2) * jammed,
  };

  // On a forehand the arm and the racket make one line from the shoulder to the ball, or nearly so.
  if (way > 0 && !smash) {
    const [dx, dy] = [
      far - hit.chest[0] - chest[0] - 12,
      -h - hit.chest[1] - chest[1] - leap,
    ];

    turned.turn = between(turned.turn, Math.atan2(dx, -dy), 0.7 * (1 - jammed));
  }

  // Overhead the ball is met in front of the body, never behind it.
  const hand = plus(
    [
      smash ? clamp(x, -30, 68) : way * far,
      -h,
      clamp(z, hit.r[2] + (smash ? 5 : -6), hit.r[2] + 22),
    ],
    shaft(turned),
    -HEAD_AT,
  );

  if (smash) {
    hand[1] = clamp(hand[1], hit.r[1] - 6 + leap, hit.r[1] + 14);
    leap += Math.max(0, hand[1] - hit.r[1]); // to a lower ball the jump is lower, and the arm as long
  }

  if (!smash) {
    const [dx, dy, dz] = short_of(
        plus(plus(hit.chest, chest), [0, leap]),
        hit.twist,
        hand,
      ),
      down = Math.max(0, dy);

    leap += Math.min(0, dy);
    for (const [joint, k] of [
      [chest, 1],
      [hip, 0.65],
      [out, 0.6],
      [push, 0.6],
    ])
      joint[0] += dx * k;
    for (const [joint, k] of [
      [chest, 1],
      [hip, 0.6],
    ])
      [joint[1], joint[2]] = [joint[1] + down * k, (joint[2] ?? 0) + dz * k];
  }

  const jump = leap * ramp(LEAP, frame);
  const up = DRIVES.includes(label)
    ? (body - ramp(RISE, frame)) * (1 - wide)
    : 0;
  const rest = plus(plus(hand, hit.r, -1), plus(chest, [0, leap]), -1);
  // Feet that come back from a long step leave the ground.
  const back =
    frame > 11 && frame < 20
      ? 6 * wide * Math.sin(((frame - 11) / 9) * Math.PI)
      : 0;
  const met = {
    ...pose,
    hip: plus(plus(pose.hip, hip, body), [0, -hip[1] * up]),
    chest: plus(plus(pose.chest, chest, body), [0, -chest[1] * up]),
    fr: plus(plus(pose.fr, out, body), [0, way > 0 ? -back : 0]),
    fl: plus(plus(pose.fl, push, body), [0, way < 0 ? -back / 2 : 0]),
    r: plus(plus(plus(pose.r, chest, body), rest, arm), [0, -chest[1] * up]),
    l: plus(plus(plus(pose.l, chest, body), [-way * 4, -5, -4], wide * body), [
      0,
      -chest[1] * up,
    ]),
    // A backhand at full stretch is played with one hand.
    both: (pose.both ?? 0) * (1 - clamp(wide * 1.6 - 0.5, 0, 1) * body),
    turn: pose.turn + (turned.turn - hit.turn) * arm,
    tip: pose.tip + (turned.tip - hit.tip) * arm,
    head: pose.head + way * 0.1 * wide * body,
  };

  if (jump)
    for (const joint of ["hip", "chest", "fr", "fl", "r", "l"])
      met[joint] = plus(met[joint], [0, jump]);
  if (jump > 0)
    for (const foot of ["fr", "fl"])
      met[foot][1] = Math.min(met[foot][1], -6.2); // and no lower than the ground
  const need =
    save && !smash
      ? how_far({ x: far, h, dive }) * ramp(SAVED[save], frame)
      : 0;

  return need
    ? rescue(met, SAVES[save], frame, need, way, { hand, ...turned })
    : met;
}

// A shot down the line, or away from the body, goes on after its ball instead of round the body: the hands, from the chest, and the turns.
const LINE = {
  fore: [
    [3, { r: [32, 9, 12], turn: 1.35, tip: 0.4, twist: 0.15, stance: -0.35 }],
    [
      4.5,
      { r: [27, -6, 27], turn: 1.05, tip: 0.9, twist: -0.2, stance: -0.65 },
    ],
    [
      7,
      { r: [12, -14, 26], turn: 0.25, tip: 0.2, twist: -0.65, stance: -0.85 },
    ],
    [
      10,
      { r: [-9, -12, 16], turn: -0.65, tip: -0.35, twist: -1, stance: -0.85 },
    ],
    [14, { r: [-5, 3, 16], turn: -1.1, tip: 0.3, twist: -0.4, stance: -0.25 }],
  ],
  // The long arm goes far out after the ball first, and then sweeps down round the body.
  fore_wide: [
    [3, { r: [32, 9, 12], turn: 1.35, tip: 0.4, twist: 0.15, stance: -0.35 }],
    [
      4.5,
      { r: [27, -3, 28], turn: 1.15, tip: 1.1, twist: -0.25, stance: -0.75 },
    ],
    [7, { r: [10, -4, 31], turn: 0.3, tip: 1.5, twist: -0.8, stance: -1 }],
    [10, { r: [-18, 9, 9], turn: -1.8, tip: -0.4, twist: -1.3, stance: -1 }],
    [14, { r: [-9, 6, 14], turn: -1.5, tip: 0.1, twist: -0.6, stance: -0.35 }],
  ],
  back: [
    [
      3,
      { r: [-23, 6, 17], turn: -1.5, tip: 0.25, twist: -1.15, stance: -0.75 },
    ],
    [
      4.5,
      { r: [-20, -6, 22], turn: -0.95, tip: 0.8, twist: -0.95, stance: -0.65 },
    ],
    [
      7,
      { r: [-13, -21, 20], turn: -0.4, tip: 0.6, twist: -0.75, stance: -0.5 },
    ],
    [
      10,
      { r: [-4, -20, 21], turn: -0.1, tip: 0.4, twist: -0.45, stance: -0.3 },
    ],
    [14, { r: [8, 2, 18], turn: -0.1, tip: 0.4, twist: 0, stance: 0 }],
  ],
  back2: [
    [3, { r: [-21, 7, 16], turn: -1.5, tip: 0.3, twist: -0.95, stance: -0.45 }],
    [
      4.5,
      { r: [-17, -4, 23], turn: -0.95, tip: 0.9, twist: -0.65, stance: -0.2 },
    ],
    [7, { r: [-9, -15, 25], turn: -0.3, tip: 0.8, twist: -0.3, stance: 0 }],
    [10, { r: [1, -14, 24], turn: 0.1, tip: 0.5, twist: 0, stance: 0.1 }],
    [14, { r: [5, 3, 19], turn: 0, tip: 0.4, twist: 0.2, stance: 0.1 }],
  ],
};
const ALONG = [
  [3, 0],
  [4.5, 1],
  [10, 1],
  [14, 0.6],
  [18, 0],
];

// aim is as in follow. A shot across the court keeps its own finish.
// So does a ball that comes at the body, which is only blocked. x is where it is met.
function straight(pose, name, frame, aim, x = 99) {
  const [label, style] = name.split("_"),
    keys =
      style === "lasso" || style === "cut" || style === "volley"
        ? null
        : (LINE[name] ?? LINE[label]);
  const k = keys
    ? ramp(ALONG, frame) *
      clamp(
        Math.max(
          1 + (label === "fore" ? aim : -aim) / 0.45,
          (30 - Math.abs(x)) / 12,
        ),
        0,
        1,
      )
    : 0;

  if (!k) return pose;
  const at = (part) =>
      ramp(
        keys.map(([when, key]) => [when, key[part]]),
        frame,
      ),
    r = plus(pose.chest, at("r"));
  const to = {
      r,
      turn: at("turn"),
      tip: at("tip"),
      twist: at("twist"),
      stance: at("stance"),
    },
    out = { ...pose };

  if (pose.both)
    to.l = between(pose.l, plus(r, shaft(to), 6.4), Math.min(1, pose.both));
  for (const part in to)
    out[part] = between(
      part === "stance" ? stance_of(pose) : pose[part],
      to[part],
      k,
    );

  return out;
}

// How much of the body, and of the arms, is turned to where the shot goes at each frame of a stroke.
// The hips point there first. The arms swing from the other side of that line, meet the ball where it is, and go on along the line.
const HIPS = [
    [1, 0.6],
    [3, 0.85],
    [4, 0.95],
    [7, 1],
    [11, 0.8],
    [18, 0],
  ],
  SHOULDERS = [
    [1, 0.5],
    [3, 0.6],
    [4.8, 0.85],
    [7, 1],
    [11, 0.9],
    [18, 0],
  ],
  ARMS = [
    [1, 0.7],
    [3, 0],
    [5.5, 0.5],
    [8, 0.65],
    [11, 0.5],
    [17, 0],
  ];

// A serve or a smash goes after its ball at once, where it really flies: aim makes more of its direction than there is.
export const AIM = 1.6;
const AFTER = [
  [1, 0.7],
  [3, 0],
  [4, 1 / AIM],
  [6, 1 / AIM],
  [8, 0.65],
  [11, 0.5],
  [17, 0],
];
const FACING = [
  [1, 0.7],
  [3, 0.3],
  [4.5, 0],
]; // how much the body still faces the way the ball came from

// Turns a stroke to where its shot is meant to go, and then went, and before the hit also to where the ball comes from.
// aim and from are these directions: 0 is straight ahead, and they grow towards the racket's side.
// In a save it is the arm that turns, as the legs are stretched out.
function follow(pose, frame, aim, from = 0, over = false) {
  return stretched(
    aim || from ? turned_to(pose, frame, aim, from, over) : pose,
    frame,
    aim,
  );
}

// Right after the hit the arm goes on after the ball, and does not fold up in front of the chest.
const LONG = 22,
  AFTER_HIT = [
    [3, 0],
    [5, 1],
    [6.5, 1],
    [10, 0],
  ];

function stretched(pose, frame, aim) {
  const k =
    ramp(AFTER_HIT, frame) *
    (1 - Math.min(1, pose.both ?? 0)) *
    (1 - (pose.saved ?? 0));

  if (!k) return pose;
  const { r, chest, twist } = pose,
    short = Math.max(
      0,
      LONG -
        Math.hypot(
          ...plus(
            r,
            plus(chest, [11.4 * Math.cos(twist), 1.6, -11.4 * Math.sin(twist)]),
            -1,
          ),
        ),
    );

  return short
    ? {
        ...pose,
        r: plus(
          r,
          [Math.sin(aim / AIM), 0, Math.cos(aim / AIM)],
          1.3 * short * k,
        ),
      }
    : pose;
}

function turned_to(pose, frame, aim, from, over) {
  const { saved = 0 } = pose;
  const facing = from * ramp(FACING, frame);
  const [hips, shoulders, arms] = [
    [HIPS, 1 - 0.7 * saved],
    [SHOULDERS, 1 - 0.3 * saved],
    [ARMS, 1 + 0.5 * saved],
  ].map(
    ([points, k]) =>
      k *
      (aim * ramp(points === ARMS && over ? AFTER : points, frame) +
        (points === ARMS ? 0 : facing)),
  );
  const [s, c] = [Math.sin(arms), Math.cos(arms)];
  const round = ([x, y, z = 0]) => [x * c + z * s, y, z * c - x * s];
  const chest = plus(pose.chest, [7 * shoulders, 0, 0]);
  const hand = (to) =>
    plus(plus(round(plus(to, pose.chest, -1)), pose.chest), [7 * arms, 0, 0]);
  // The racket goes round with the arm.
  const [x, y, z] = round(shaft(pose)),
    turn = Math.atan2(x, -y);

  return {
    ...pose,
    ...(over && { faces: aim / AIM }),
    hip: plus(pose.hip, [3.5 * hips, 0, 0]),
    chest,
    r: hand(pose.r),
    l: hand(pose.l),
    stance: stance_of(pose) + 0.8 * hips,
    twist: pose.twist + shoulders,
    turn: turn + Math.round((pose.turn - turn) / (2 * Math.PI)) * 2 * Math.PI,
    tip: z / Math.hypot(x, y),
  };
}

function rescue(pose, sides, frame, need, way, { hand, turn, tip }) {
  const keys = sides[way > 0 ? "fore" : "back"],
    arm = ramp(REACH, frame);
  const at = (joint) =>
    ramp(
      keys.map(([when, key]) => [when, key[joint] ?? 0]),
      frame,
    );
  const aside = ([x, y, z]) => [x * way, y, z];
  // The body goes on towards a ball that is out of the arm's reach.
  const [, there] = keys.find(([when]) => when === 3),
    miss = short_of(aside(there.chest), way * there.twist, hand),
    k = ramp(LUNGES, frame);
  const chest = plus(aside(at("chest")), miss, k),
    [out, push] = ["out", "push"].map((foot) =>
      plus(aside(at(foot)), [miss[0], 0, 0], 0.5 * k),
    );
  const body = {
    ...pose,
    hip: plus(aside(at("hip")), miss, 0.6 * k),
    chest,
    fr: out,
    fl: push,
    r: between(plus(chest, aside(at("hand"))), hand, arm),
    l: plus(chest, aside(at("free"))),
    turn: between(way * at("turn"), turn, arm),
    tip: between(at("tip"), tip, arm),
    twist: way * at("twist"),
    stance: way * at("stance"),
    head: way * at("lean"),
    dip: 0,
    prone: at("prone"),
  };

  return {
    ...blend(pose, body, need),
    both: (pose.both ?? 0) * (1 - need),
    saved: need,
  };
}

// The racket's hand on its way from a to b, round the front of the chest and not through it.
export function round_front(a, b, chest, k) {
  const [[from, near], [to, far]] = [a, b].map((hand) => {
    const [x, , z] = plus(hand, chest, -1),
      angle = Math.atan2(z, x);

    return [
      angle < -Math.PI / 2 ? angle + 2 * Math.PI : angle,
      Math.hypot(x, z),
    ]; // 0 is to the racket's side, and it grows over the front
  });
  const angle = between(from, to, k),
    out = between(near, far, k);

  return [
    chest[0] + out * Math.cos(angle),
    between(a[1], b[1], k),
    chest[2] + out * Math.sin(angle),
  ];
}

// A player who waits or runs turns the shoulders and takes the racket back before the ball is there. ready is from -1, the backhand, to 1.
// over is how sure it is that the ball comes down from above, for which the free hand points at it. For a volley the racket goes back only a little.
// from is where the ball comes from, to which the body turns, but less on the run.
export function prepare(
  pose,
  { ready, over = 0, volley = 0, from = 0 },
  backhand,
) {
  const back = taken_back(pose, ready, backhand, over, volley);

  return follow(back, 1, 0, from * (1 - 0.6 * (back.stride ?? 0)));
}

function taken_back(pose, ready, backhand, over, volley) {
  const k = Math.min(1, Math.abs(ready)) * (volley && !over ? 0.55 : 0.95);

  if (k < 0.02) return pose;
  const side = { ...base, ...LOADED[ready > 0 ? "fore" : backhand] };
  const to = blend(
    blend(
      side,
      { ...side, ...TRAILED[ready > 0 ? "fore" : "back"] },
      volley ? 0 : (pose.stride ?? 0),
    ),
    { ...base, ...LOADED.smash },
    over,
  );
  // On the run the hips stay with the legs.
  const moved = plus(pose.chest, to.chest, -1),
    stance = between(
      stance_of(pose),
      between(Math.sign(ready), 1, over) * 0.55,
      k * (1 - (pose.stride ?? 0)),
    );
  const out = {
    ...pose,
    stance,
    both: (to.both ?? 0) * k,
    chin: between(pose.chin, 0.5, k * over),
  };

  out.l = between(pose.l, plus(to.l, moved), k);
  out.r = round_front(pose.r, plus(to.r, moved), pose.chest, k);
  for (const part of ["turn", "tip", "dip", "grip", "tuck"])
    out[part] = between(pose[part] ?? 0, to[part] ?? 0, k);
  out.twist = clamp(
    between(pose.twist, to.twist, k),
    stance - 1.3,
    stance + 1.3,
  );

  return out;
}
