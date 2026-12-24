// Puts the drawn players (src/hero.js) in the place of the match's two player clips, and lays their shadows on the court.
// Drawing only: the clips go on through their frames as in the original, and a figure only reads them.
import { paint_hero, ROOM } from './hero.js';
import { blend, meet, pose_at, prepare, strings } from './poses.js';

const TALL = 90; // how tall a player is, in a clip's own units
export const FOOT = 9; // where their feet stand in it
const STEP = 1000 / 30;
const LOOK = 1, LOOK_TIME = 90; // how far a head turns after the ball, and the ms it takes to follow
const PITCH = 0.42; // how far from above the court is seen
const STROKES = ['fore', 'back', 'smash'];
const SETTLE = 110, SWING = 60; // ms a change of animation takes to look smooth

// The clip inside a player's clip that holds the drawings of a stroke.
export const inner = (clip) => [...clip._children.values()].find((child) => child._sprite);

export function animation({ _currentframe: now, _sprite: { labels } }) {
  let label = 'wait';
  for (const name in labels) if (labels[name] <= now && labels[name] >= labels[label]) label = name;
  return label;
}

// ground is the colour of the court, which reflects onto the player, and ball is the clip to look at.
// A clip's act turns or bows a figure that celebrates, gives it a mood after a point, and says how weary it is, from 0 to 1.
// Its motion (src/motion.js) says where it runs and where it meets the ball.
export function createFigure(clip, player, back, ground, ball) {
  const kit = { ...player, look: { ...player.look, build: [1, 1], head: 0.84 } }; // the clip itself is scaled by the build, and a smaller head looks more like an athlete's
  const { one_hand, fore = 'fore', back: back_look, save } = player.look ?? {};
  const backhand = one_hand ? 'back' : 'back2', strokes = { fore, back: back_look ?? backhand };
  let swoosh = null;
  let label = null, from = null, since = 0, shown = null;

  // What the clip shows now, or what it showed at a step that was filmed.
  const live = (way) => {
    const drawing = inner(clip), plain = animation(clip);
    // Between the frame before and this one, unless the animation stands still.
    const frame = drawing ? Math.max(plain === 'left' || plain === 'right' ? 0 : 1, drawing._currentframe - (drawing._playing ? 1 - way : 0)) : 1;
    return { plain, frame, motion: clip.motion };
  };

  function pose({ plain, frame, motion }, now) {
    const { mood, weary = 0 } = clip.act ?? {};
    const next = plain === 'wait' && mood ? mood : plain;
    if (next !== label) [label, from, since] = [next, shown, now];
    const stroke = STROKES.includes(label), name = strokes[label] ?? label;
    const at = (frame) => {
      const plain = pose_at(name, frame, now / STEP, motion && (motion.ux || motion.uz) ? Math.atan2(motion.ux, motion.uz) : null);
      return motion && stroke && motion.met ? meet(plain, name, frame, { ...motion, save }) : plain;
    };
    let target = at(frame);
    swoosh = motion && stroke && frame > 2.4 && frame < 9 ? Array.from({ length: 13 }, (_, i) => strings(at(Math.max(1.6, frame - 2.6 * (1 - i / 12))))) : null;
    if (motion && (plain === 'left' || plain === 'right' || label === 'wait')) target = prepare(target, motion.ready, backhand);
    if (motion && label === 'wait') target = settle(target, motion);
    if (motion && (plain === 'left' || plain === 'right')) target = drive(target, motion);
    const done = (now - since) / (STROKES.includes(label) ? SWING : SETTLE);
    shown = from && done < 1 ? blend(from, target, done) : target;
    const out = { ...shown, effort: STROKES.includes(label) && frame < 7 };
    if (weary && (label === 'wait' || label === 'serve')) {
      const breath = 1.6 * Math.sin(now / 130);
      out.chest = [out.chest[0], out.chest[1] + weary * (4 + breath), (out.chest[2] ?? 0) + weary * 7];
      out.nod = 0.35 * weary;
    }
    return out;
  }

  // The first steps of a run: low, and far over the feet.
  function drive(pose, { ux, uz, slide_x, slide_z }) {
    const push = 1 - Math.min(1, Math.hypot(slide_x, slide_z));
    return { ...pose, hip: [pose.hip[0] + ux * 3 * push, pose.hip[1] + 4 * push], chest: [pose.chest[0] + ux * 10 * push, pose.chest[1] + 7 * push, pose.chest[2] + uz * 10 * push] };
  }

  // Two moves: a hop as the opponent hits, which ends in a deep landing, and a hard stop after a run,
  // with a foot planted far ahead and the weight held back.
  function settle(pose, { hop, slide_x: x, slide_z: z }) {
    const up = hop > 0 ? 8 * hop : 0, stop = Math.hypot(x, z), low = 5 * Math.max(0, -hop) + 7 * stop - up;
    const foot = ([a, b, c = 0], outer) => [a + (outer ? x * 13 : 0), b - up, c + (outer ? z * 13 : 0)];
    return {
      ...pose, hip: [pose.hip[0] + x * 5, pose.hip[1] + low, pose.hip[2]], chest: [pose.chest[0] - x * 2, pose.chest[1] + low, pose.chest[2] - z * 2],
      r: [pose.r[0], pose.r[1] + low, pose.r[2]], l: [pose.l[0] - x * 5, pose.l[1] + low, pose.l[2]],
      fr: foot(pose.fr, x > 0), fl: foot(pose.fl, x <= 0),
    };
  }

  let gaze = 0, looked = 0;
  // Turns the head to the ball.
  function watch(twist, left, turned, now) {
    let to = 0;
    if (ball?._visible && !clip.act?.mood) {
      const angle = Math.atan2(ball._x - clip._x, (ball._y - clip._y) * 2) - turned;
      to = Math.max(-LOOK, Math.min(LOOK, Math.atan2(Math.sin(angle), Math.cos(angle)))) * (left ? 1 : -1) - twist * 0.35;
    }
    gaze += (to - gaze) * (1 - Math.exp(-Math.min(200, now - looked) / LOOK_TIME));
    looked = now;
    return gaze;
  }

  // A racket at full speed is a blur in the air, thin where it was and bright where it is.
  function draw_swoosh(ctx, x, foot, wide, size, side) {
    const place = ([a, b, c]) => [x + a * side * wide, foot + b * size + c * (back ? -1 : 1) * Math.tan(PITCH) * size];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#ffffff';
    for (let i = 1; i < swoosh.length; i++) {
      const [[a, b], [c, d]] = [swoosh[i - 1], swoosh[i]].map((ends) => ends.map(place));
      ctx.globalAlpha = 0.42 * (i / swoosh.length) ** 1.6;
      ctx.beginPath();
      for (const [px, py] of [a, b, d, c]) ctx.lineTo(px, py);
      ctx.fill();
    }
  }

  let picture = null, dark = null, scale = 0, at = [0, 0];
  let box = [0, 0]; // the part of the two canvases in use
  // Wiped, and made again only when it is too small, as that is slow.
  const room = (canvas) => {
    const [w, h] = box, own = canvas.getContext('2d');
    if (canvas.width < w || canvas.height < h) [canvas.width, canvas.height] = [w + 32, h + 32];
    own.setTransform(1, 0, 0, 1, 0, 0);
    own.globalCompositeOperation = 'source-over';
    own.clearRect(0, 0, canvas.width, canvas.height);
    return own;
  };

  return {
    // For the TV camera, which draws the figure in its own way: the player as at a filmed moment.
    filmed(moment) {
      const now = performance.now();
      return { pose: pose(moment, now), swoosh, kit: { ...kit, left: clip.hand < 0 } };
    },
    paint(ctx, world, way = 1) {
      const [a, , , d, x, y] = world;
      const foot = y + FOOT * d;
      const size = (Math.abs(d) * TALL) / 100;
      if (!picture) [picture, dark] = [document.createElement('canvas'), document.createElement('canvas')];
      // Drawn on whole pixels of its own, so that it stays sharp.
      const left = Math.floor(x - ROOM.side * size), top = Math.floor(foot - ROOM.above * size);
      box = [Math.ceil(2 * ROOM.side * size) + 2, Math.ceil((ROOM.above + ROOM.below) * size) + 2];
      const own = room(picture);
      at = [x - left, foot - top];
      scale = size;
      own.translate(...at);
      own.scale(Math.abs(a / d), 1);
      const now = performance.now();
      const { turn = 0, bow = 0 } = clip.act ?? {};
      let held = pose(live(way), now);
      if (bow) held = { ...held, chest: [held.chest[0], held.chest[1] + 9 * bow, 15 * bow], nod: bow };
      held.gaze = label === 'win' || label === 'lose' ? 0 : watch(held.twist ?? 0, a < 0, turn + (back ? Math.PI : 0), now);
      // A clip that is mirrored shows a left-hander, seen from the front or from behind.
      paint_hero(own, 0, 0, size * 100, { ...kit, left: a < 0 }, { time: now / STEP, pose: held, back, yaw: turn, pitch: PITCH, ground });
      if (swoosh) draw_swoosh(ctx, x, foot, Math.abs(a) * TALL / 100, size, Math.sign(a) * (back ? 1 : -1));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(picture, 0, 0, ...box, left, top, ...box);
    },
    // The figure as last drawn, laid on the ground in one colour. ground has its origin at the feet.
    shadow(ctx, ground, colour) {
      if (!scale) return;
      const own = room(dark), [w, h] = box;
      own.drawImage(picture, 0, 0, w, h, 0, 0, w, h);
      own.globalCompositeOperation = 'source-in';
      own.fillStyle = colour;
      own.fillRect(0, 0, w, h);
      const [a] = ground;
      ctx.setTransform(...ground);
      ctx.globalAlpha = 1;
      ctx.drawImage(dark, 0, 0, w, h, -at[0] / a, -at[1] / a, w / a, h / a);
    },
  };
}
