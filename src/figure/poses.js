// The pose of a player or of the crew at any moment of an animation.
import { memo } from "../util.js";
import { CHEERS, PROUD, cheer } from "./cheers.js";
import { base, between, plus, ramp, stance_of } from "./pose_math.js";
import { READY, STAND, STROKES } from "./strokes.js";

const LOW = {
  ...base,
  hip: [0, -19, -4],
  chest: [0, -41, 3],
  fr: [8, -6.2],
  fl: [-8, -6.2],
  r: [11, -27, 14],
  l: [-11, -27, 14],
  squat: 0.75,
};
const SEATED = {
  ...base,
  hip: [0, -26, -2],
  chest: [0, -48, 0],
  fr: [6, -8, 16],
  fl: [-6, -8, 16],
  r: [8, -29, 13],
  l: [-8, -29, 13],
};

export const CREW = {
  kid: LOW,
  umpire: SEATED,
};
const LOSE = {
  ...base,
  hip: [0, -41],
  chest: [0, -62.5],
  fr: [7, -6.2],
  fl: [-7, -6.2],
  r: [20, -41, 9],
  l: [-13, -39, 4],
  turn: 2,
  tip: 2,
  grip: 1,
  nod: 0.7,
  head: 0.06,
  sad: true,
};
const RUN = 13; // frames of a full stride of both legs

// to is the direction of the run: 0 is ahead, a quarter turn is sideways and a half turn backwards, with the eyes still on the game.
function run(frame, to) {
  const phase = ((frame - 1) / RUN) * 2 * Math.PI;
  const bounce = Math.abs(Math.sin(phase)) * 4.5;
  const [way, ahead] = [Math.sin(to), Math.cos(to)];
  const stride = 20 - 8 * Math.max(0, -ahead); // shorter steps backwards

  const leg = (at, wide) => {
    const along = 3 * Math.abs(way) + stride * Math.cos(at);

    return [
      way * along + ahead * wide,
      -6.2 - Math.max(0, -Math.sin(at)) * 17 - Math.max(0, -Math.cos(at)) * 6,
      ahead * along - way * wide,
    ];
  };

  const swing = Math.cos(phase),
    k = (way + 1) / 2,
    twist = way * 0.85 + 0.2 * swing;
  const arm = (left, right) => between(left, right, k);
  // The elbow stays by the side, and the forearm carries the racket low, to where the run goes, or at the ball on the way back.
  const chest = [way * 10, -56 - bounce, 5 * Math.abs(ahead) + 5 * ahead],
    [px, pz] = [way + 0.25 * Math.abs(ahead), Math.abs(ahead)];

  return {
    ...base,
    hip: [0, -35.5 - bounce],
    chest,
    fr: leg(phase, 5),
    fl: leg(phase + Math.PI, -5),
    way,
    stride: 1,
    r: plus(chest, [
      12 * Math.cos(twist) + 13 * px - 3 * swing * way,
      15 + 5 * Math.max(0, way) + 2 * swing,
      -12 * Math.sin(twist) + 13 * pz - 3 * swing * ahead,
    ]),
    l: arm(
      [-26 - 11 * swing, -52 - bounce - 6 * swing, 4 + 11 * swing * ahead],
      [2 + 14 * swing, -48 - bounce - 6 * swing, 13 + 11 * swing * ahead],
    ),
    turn: Math.atan2(px, 0.3),
    tip: pz / Math.hypot(px, 0.3),
    grip: 1,
    tuck: 1,
    twist,
    stance: way * 1.1 + 0.18 * swing,
    head: way * 0.08,
  };
}

// Each part of a stroke on its own, as ramp takes it.
const tracks = memo((label) => {
  const keys = STROKES[label].map(([at, key]) => [
    at,
    { ...base, ...key, stance: stance_of({ ...base, ...key }) },
  ]);

  return [...new Set(keys.flatMap(([, key]) => Object.keys(key)))].map(
    (part) => [part, keys.map(([at, key]) => [at, key[part] ?? 0])],
  );
});

// The pose at a frame of an animation, which may lie between two steps. time counts steps, for a player who stands still.
// heading is the direction of a run, if it is known.
export function pose_at(label, frame, time = 0, heading = null) {
  const breath = Math.sin(time / 13);

  if (label === "right" || label === "left")
    return run(frame, heading ?? (label === "right" ? 1 : -1) * (Math.PI / 2));

  if (label === "wait") {
    const sway = Math.sin(time / 3.6),
      down = Math.abs(sway) * 1.8;
    const [x, , z] = READY.chest;

    return {
      ...READY,
      hip: [sway * 2.2, READY.hip[1] + down, READY.hip[2]],
      chest: [x + sway * 2.6, READY.chest[1] + down, z],
      fr: [READY.fr[0], -6.2 - 2.4 * Math.max(0, -sway), 3],
      fl: [READY.fl[0], -6.2 - 2.4 * Math.max(0, sway), -3],
      r: [READY.r[0] + sway * 2.6, READY.r[1] + down, READY.r[2]],
      l: [READY.l[0] + sway * 2.6, READY.l[1] + down, READY.l[2]],
    };
  }

  if (label === "serve") return { ...base, ...STROKES.toss[0][1] };
  if (CHEERS[label]) return cheer(CHEERS[label], frame, time);

  // The head shakes slowly, and the weight goes from foot to foot.
  if (label === "lose") {
    const sway = Math.sin(time / 16),
      no = Math.sin(time / 5) * Math.max(0, Math.sin(time / 32));

    return {
      ...LOSE,
      hip: [4 * sway, -40.5],
      chest: [5 * sway, LOSE.chest[1] - breath * 1.2, 5],
      r: [20 + 5 * sway, -41, 9 + 2 * sway],
      l: [-13 + 5 * sway, -38, 4 - 3 * sway],
      twist: 0.3 * no,
      head: LOSE.head + 0.2 * no,
    };
  }

  if (label === "win") {
    const pump = Math.sin(time / 12),
      rise = 1 + 1.5 * pump;

    return {
      ...PROUD,
      head: 0.05,
      hip: [0, -43 - rise * 0.6],
      chest: [0, -66 - rise],
      r: [23, -46 - rise, 11 + 2 * pump],
      l: [-20, -88 - 7 * pump - rise, 9],
      twist: 0.15 * pump,
    };
  }

  if (label === "stand")
    return {
      ...STAND,
      hip: [0, -43 - breath * 0.25],
      chest: [0, -66 - breath * 0.5],
      r: [24, -62 - breath * 0.5, 9],
      l: [-13, -46 - breath * 0.4, 2],
      turn: 0.16 + Math.sin(time / 17) * 0.03,
    };

  return Object.fromEntries(
    tracks(label).map(([part, points]) => [part, ramp(points, frame)]),
  );
}
