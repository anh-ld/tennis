// Puts the drawn players (src/hero.js) in the place of the match's two player clips, and lays their shadows on the court.
// Drawing only: the clips go on through their frames as in the original, and a figure only reads them.
import { paint_hero } from './hero.js';
import { blend, pose_at } from './poses.js';

const TALL = 90; // how tall a player is, in a clip's own units
const FOOT = 9; // where their feet stand in it
const WIDE = 100, ABOVE = 182, BELOW = 36; // the room for a figure, in the sizes of src/hero.js
const STEP = 1000 / 30;
const LOOK = 1, LOOK_TIME = 90; // how far a head turns after the ball, and the ms it takes to follow
const PITCH = 0.42; // how far from above the court is seen
const STROKES = ['fore', 'back', 'smash'];
const SETTLE = 70, SWING = 30; // ms a change of animation takes to look smooth

export function animation({ _currentframe: now, _sprite: { labels } }) {
  let label = 'wait';
  for (const name in labels) if (labels[name] <= now && labels[name] >= labels[label]) label = name;
  return label;
}

// ground is the colour of the court, which shines up at the player, and ball the clip to look at.
// A clip's act turns or bows a figure that celebrates, gives it a mood after a point, and says how weary it is, from 0 to 1.
export function createFigure(clip, player, back, ground, ball) {
  const kit = { ...player, look: { ...player.look, build: [1, 1] } }; // the clip itself is scaled by the build
  let label = null, from = null, since = 0, shown = null;

  function pose(way, now) {
    const { mood, weary = 0 } = clip.act ?? {};
    const plain = animation(clip);
    const next = plain === 'wait' && mood ? mood : plain;
    if (next !== label) [label, from, since] = [next, shown, now];
    const inner = [...clip._children.values()].find((child) => child._sprite);
    // Between the frame before and this one, unless the animation stands still.
    const frame = inner ? Math.max(next === 'left' || next === 'right' ? 0 : 1, inner._currentframe - (inner._playing ? 1 - way : 0)) : 1;
    const target = pose_at(label, frame, now / STEP);
    const done = (now - since) / (STROKES.includes(label) ? SWING : SETTLE);
    shown = from && done < 1 ? blend(from, target, done) : target;
    const out = { ...shown, effort: STROKES.includes(label) && frame < 7 };
    if (weary && (label === 'wait' || label === 'serve')) {
      // Bent over, and breathing hard.
      const breath = 1.6 * Math.sin(now / 130);
      out.chest = [out.chest[0], out.chest[1] + weary * (4 + breath), (out.chest[2] ?? 0) + weary * 7];
      out.nod = 0.35 * weary;
    }
    return out;
  }

  let gaze = 0, looked = 0;
  // Turns the head to the ball. left as for paint_hero.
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

  let picture = null, dark = null, scale = 0, at = [0, 0];
  const room = (canvas, size) => {
    canvas.width = Math.ceil(2 * WIDE * size) + 2;
    canvas.height = Math.ceil((ABOVE + BELOW) * size) + 2;
    return canvas.getContext('2d');
  };

  return {
    paint(ctx, world, way = 1) {
      const [a, , , d, x, y] = world;
      const foot = y + FOOT * d;
      const size = (Math.abs(d) * TALL) / 100;
      if (!picture) [picture, dark] = [document.createElement('canvas'), document.createElement('canvas')];
      // Drawn on whole pixels of its own, so that it stays sharp.
      const left = Math.floor(x - WIDE * size), top = Math.floor(foot - ABOVE * size);
      const own = room(picture, size);
      at = [x - left, foot - top];
      scale = size;
      own.translate(...at);
      own.scale(Math.abs(a / d), 1);
      const now = performance.now();
      // A clip that is mirrored shows a left-hander, seen from the front or from behind.
      const { turn = 0, bow = 0 } = clip.act ?? {};
      let held = pose(way, now);
      if (bow) held = { ...held, chest: [held.chest[0], held.chest[1] + 9 * bow, 15 * bow], nod: bow };
      held.gaze = label === 'win' || label === 'lose' ? 0 : watch(held.twist ?? 0, a < 0, turn + (back ? Math.PI : 0), now);
      paint_hero(own, 0, 0, size * 100, { ...kit, left: a < 0 }, { time: now / STEP, pose: held, back, yaw: turn, pitch: PITCH, ground });
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(picture, left, top);
    },
    // The figure as last drawn, laid on the ground in one colour. ground has its origin at the feet.
    shadow(ctx, ground, colour) {
      if (!scale) return;
      const own = room(dark, scale);
      own.drawImage(picture, 0, 0);
      own.globalCompositeOperation = 'source-in';
      own.fillStyle = colour;
      own.fillRect(0, 0, dark.width, dark.height);
      const [a] = ground;
      ctx.setTransform(...ground);
      ctx.globalAlpha = 1;
      ctx.drawImage(dark, -at[0] / a, -at[1] / a, dark.width / a, dark.height / a);
    },
  };
}
