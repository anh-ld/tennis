// The heads of the players as solid shapes: bones, nose, lips and hair, each from a few numbers in src/players.js.
// In head units: the middle of the head is at 0, a grown man's is some 24 wide and 28 high, x is to the right, y up and z ahead.
import { clamp } from "../util.js";
import { cross, sub, unit } from "../vectors.js";

// What a face is like unless a player has their own (look.face).
// skull stretches all of the head: width, height and depth. temple, cheek, jaw and chin are how wide it is there, and point how far the chin
// sticks out. bones are the cheekbones, hollow the cheeks under them and ridge the bone over the eyes.
// eye is half the width and height of an eye, gap how far it is from the middle, and tilt how much its outer corner is raised.
// brow is [thickness, height over the eye, how much its outer end is raised, arch]. nose is [width, length, how far it sticks out].
// mouth is [half the width, thickness of the lips] and smile how far its corners are raised. A woman's lash is how long her lashes are, and tint the color
// of her lips as parts of her skin's.
export const MAN = {
  skull: [1, 1, 1],
  temple: 1,
  cheek: 1,
  jaw: 1,
  chin: 1,
  point: 1,
  bones: 1,
  hollow: 0.6,
  ridge: 1,
  eye: [2, 1.05],
  gap: 4.4,
  tilt: 0.1,
  brow: [1.2, 2.4, 0.1, 0.7],
  nose: [1, 1, 1],
  mouth: [3.2, 0.8],
  smile: 0.85,
};
export const WOMAN = {
  skull: [0.94, 0.97, 0.97],
  temple: 0.98,
  cheek: 0.99,
  jaw: 0.86,
  chin: 0.76,
  point: 0.7,
  bones: 1,
  hollow: 0.3,
  ridge: 0.2,
  eye: [2.15, 1.3],
  gap: 4.4,
  tilt: 0.35,
  brow: [0.65, 2.9, 0.2, 1],
  nose: [0.8, 0.92, 0.85],
  mouth: [2.8, 1.2],
  smile: 0.85,
  lash: 1,
  tint: [0.86, 0.52, 0.56],
};
// How hair falls: front is how high the forehead goes, recede how much higher it is at the temples, burn and nape where hair ends before and behind the ears.
// top and side are how thick it is, lift how much it stands up over the forehead, sweep how far that goes to one side, curl how curly it is and comb how deep
// its strands are. capped keeps it flat under a cap.
const HAIR = {
  front: 7.6,
  recede: 1.4,
  burn: -3.6,
  nape: -8.5,
  top: 2.2,
  side: 1,
  lift: 0,
  sweep: 0,
  curl: 0,
  comb: 0.3,
};

const step = (from, to, v) => {
  const t = clamp((v - from) / (to - from), 0, 1);

  return t * t * (3 - 2 * t);
};

// A smooth line through points of [at, value], in order.
function through(points, at) {
  let i = 0;

  while (i < points.length - 2 && at > points[i + 1][0]) i++;
  const [p0, p1, p2, p3] = [
    points[Math.max(0, i - 1)],
    points[i],
    points[i + 1],
    points[Math.min(points.length - 1, i + 2)],
  ];
  const t = clamp((at - p1[0]) / (p2[0] - p1[0]), 0, 1),
    wide = p2[0] - p1[0];
  const [m1, m2] = [
    ((p2[1] - p0[1]) / (p2[0] - p0[0])) * wide,
    ((p3[1] - p1[1]) / (p3[0] - p1[0])) * wide,
  ];

  return (
    (2 * t ** 3 - 3 * t ** 2 + 1) * p1[1] +
    (t ** 3 - 2 * t ** 2 + t) * m1 +
    (3 * t ** 2 - 2 * t ** 3) * p2[1] +
    (t ** 3 - t ** 2) * m2
  );
}

const hill = (x, y, at_x, at_y, wide, high) =>
  Math.exp(-(((x - at_x) / wide) ** 2) - ((y - at_y) / high) ** 2);

const CROWN = 13.6,
  CHIN = 14.4; // from the middle of the head to its top and to its bottom

// The bare skull at height a (-90 to 90 degrees) and b around it, 0 ahead.
function bone({ temple, cheek, jaw, chin }, a, b) {
  const s = Math.sin(a),
    y = s > 0 ? CROWN * s : CHIN * s,
    n = s > 0 ? 2.1 : 3.6,
    round = (1 - Math.abs(s) ** n) ** (1 / n);
  const wide =
    through(
      [
        [-CHIN, 7.4 * chin],
        [-11.6, 8.8 * chin],
        [-7.6, 10.8 * jaw],
        [-2.6, 11.7 * cheek],
        [4.5, 11.9 * temple],
        [CROWN, 12.4],
      ],
      y,
    ) * round;
  const ahead = Math.cos(b),
    low = Math.max(0, -s);
  const deep =
    ahead > 0
      ? through(
          [
            [-CHIN, 10.9],
            [-9, 11.1],
            [-1, 11.3],
            [5, 11.8],
            [CROWN, 11.4],
          ],
          y,
        )
      : 12.6 * (1 - 0.3 * low);

  // The jaw rises towards the ears.
  return [
    wide * Math.sin(b),
    y + low * low * Math.max(0, 0.45 - ahead) * 4,
    deep * round * ahead,
  ];
}

const EYES = -1.2,
  MOUTH = -9.4; // how high they are, as painted in src/figure/face.js

function flesh(face, a, b) {
  const [x, y, z] = bone(face, a, b),
    front = step(0, 0.55, Math.cos(b));

  if (!front) return [x, y, z];
  const {
      gap,
      point,
      chin,
      bones,
      hollow,
      ridge,
      nose: [nose_w, nose_long, nose_out],
      mouth: [half, lips],
    } = face,
    side = Math.abs(x);
  // All of it soft and low, as hard forms look like a mannequin's.
  let out =
    0.4 * ridge * hill(side, y, 4.2, EYES + 3, 3.6, 1.6) -
    0.7 * hill(side, y, gap * 0.9, EYES + 0.2, 2.9, 2.2);

  out +=
    0.6 * bones * hill(side, y, 6.8, -5, 3.2, 2.4) -
    0.35 * hollow * hill(side, y, 7.6, -9, 2.6, 2.6);
  out +=
    0.7 * hill(x, y, 0, MOUTH, 4.6, 3) +
    0.35 * lips * hill(x, y, 0, MOUTH - 0.6, half * 0.8, 1);
  out += 0.9 * point * hill(x, y, 0, -12.6, 3.4 * chin, 1.8);
  // The nose: a low bridge, a round tip and its two sides.
  const tip = -5 * nose_long,
    down = clamp((EYES + 1.4 - y) / (EYES + 1.4 - tip), 0, 1);

  out +=
    1.15 *
    nose_out *
    down ** 1.3 *
    step(tip - 1.9, tip + 0.2, y) *
    Math.exp(-((side / (1.3 + 0.5 * nose_w)) ** 2));
  out +=
    1.5 * nose_out * hill(x, y, 0, tip, 1.6 * nose_w, 1.7) +
    0.8 * nose_out * hill(side, y, 1.7 * nose_w, tip - 0.25, 1, 1);

  return [x, y, z + out * front];
}

// Thick hair covers the ears, and other hair goes around them.
// Hair grows from its edge, at height -90 degrees, up to the top of the head, so that the edge is a clean line.
function hair_at(face, hair, a, b) {
  const {
      front,
      recede,
      burn,
      nape,
      top,
      side,
      lift,
      sweep,
      curl,
      comb,
      capped,
    } = hair,
    round = Math.abs(b);
  const edge = through(
    [
      [0, front],
      [0.5, front + recede * 0.7],
      [0.85, front + recede - 0.6],
      [1.15, 1.6],
      [1.36, burn],
      ...(side > 2
        ? [[1.68, burn - 1.5]]
        : [
            [1.5, burn + 1],
            [1.68, 1.6],
          ]),
      [1.95, Math.min(-3.4, burn - 2.5)],
      [2.4, nape],
      [Math.PI, nape - 0.6],
    ],
    round,
  );
  const part = a / (Math.PI * 0.998) + 0.5,
    low = Math.asin(clamp(edge / (edge > 0 ? CROWN : CHIN), -1, 1));
  const [x, y, z] = bone(face, low + (Math.PI * 0.499 - low) * part, b),
    up = step(1, 9.5, y),
    ahead = step(-2, 9, z);
  let thick =
    side +
    (top - side) * up +
    lift * up * ahead * (1 - (0.35 * Math.abs(x)) / 12);

  // A few broad locks, which run back from the forehead and down the sides.
  thick +=
    comb * up * Math.sin(x * 1.25 + Math.sin(z * 0.3) * 1.2) +
    comb * (1 - up) * 0.5 * Math.sin(z * 1.2 + y * 0.2);
  if (curl)
    thick +=
      curl *
      (capped ? 1 - step(-1, 4, y) : 1) *
      (Math.sin(x * 0.85 + y * 0.35) * Math.sin(y * 0.8 - z * 0.3) +
        0.7 * Math.sin(z * 0.9 + x * 0.4));
  // Round at the edge, and closed below it.
  thick =
    part < 0.02
      ? -1.6
      : Math.max(0.45, thick) *
        Math.sqrt(
          1 - (1 - Math.min(1, 0.06 + part / (0.12 + 0.03 * side))) ** 2,
        );
  const far = Math.hypot(x, y + 1, z) || 1,
    k = 1 + thick / far;

  return [x * k + sweep * up * ahead, (y + 1) * k - 1, z * k];
}

// grid is as in src/figure/shapes3d.js. Points lie closer together where the face is, and each faces away from its neighbours.
function solid(grid, at, rings, round, dense) {
  const points = Array.from({ length: rings + 1 }, (_, i) =>
    Array.from({ length: round }, (_, j) => {
      const t = (j / round) * 2 * Math.PI - Math.PI;

      return at((i / rings - 0.5) * Math.PI * 0.998, t - dense * Math.sin(t));
    }),
  );

  return grid(rings, round, (i, j) => {
    const row = points[i],
      [right, left] = [row[(j + 1) % round], row[(j + round - 1) % round]];
    const [above, under] = [
      points[Math.min(rings, i + 1)][j % round],
      points[Math.max(0, i - 1)][j % round],
    ];

    return [
      ...row[j % round],
      ...unit(cross(sub(right, left), sub(above, under))),
      0,
    ];
  });
}

const seg = (max, detail) =>
  Math.max(8, 2 * Math.round((max / 2) * detail * (0.25 + 0.75 * detail)));

export const head_shape = (face) => (grid, detail) =>
  solid(
    grid,
    (a, b) => flesh(face, a, b),
    seg(44, detail),
    seg(52, detail),
    0.62,
  );

export const hair_shape = (face, hair) => {
  const all = { ...HAIR, ...hair };

  return (grid, detail) =>
    solid(
      grid,
      (a, b) => hair_at(face, all, a, b),
      seg(38, detail),
      seg(64, detail),
      0.2,
    );
};
