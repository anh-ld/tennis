// Puts the drawn players (src/figure/hero.js) in the place of the match's two player clips, and lays their shadows on the court.
// Drawing only: the clips go on through their frames as in the original, and a figure only reads them.
import { clear, paint_sheet } from '../figure/hero.js';
import { STEP } from '../clock.js';
import { blend, CHEERS, follow, gaze_at, how_far, meet, pose_at, prepare, strings } from '../figure/poses.js';
import { gliding, multiply } from '../movie.js';
import { CLIP_TALL, FOOT, PITCH } from './stage.js';

const LOOK_TIME = 90; // the ms a head takes to follow the ball
const TURN_TIME = 30; // and a body to turn to another aim
const STROKES = ['fore', 'back', 'smash'];
const SETTLE = 110, SWING = 60, LUNGE = 25; // ms a change of animation takes to look smooth

// The clip inside a player's clip that holds the drawings of a stroke.
const inner = (clip) => [...clip._children.values()].find((child) => child._sprite);

export function animation({ _currentframe: now, _sprite: { labels } }) {
  let label = 'wait';
  for (const name in labels) if (labels[name] <= now && labels[name] >= labels[label]) label = name;
  return label;
}

// back: seen from behind. ground is the color of the court, which reflects onto the player, light that of the weather, and ball is the clip to look at.
// A clip's act gives a figure a mood after a point, and says how weary it is, from 0 to 1.
// Its motion (src/match/motion.js) says where it runs and where it meets the ball.
export function create_figure(clip, player, { back, ground, light, ball }) {
  const kit = { ...player, look: { ...player.look, build: [1, 1], head: 0.66 } }; // the clip itself is scaled by the build, and the head is a little large, to be seen from afar
  const { one_hand, fore = 'fore', back: back_look, save } = player.look ?? {};
  const backhand = one_hand ? 'back' : 'back2', strokes = { fore, back: back_look ?? backhand };
  let swoosh = null;
  let label = null, from = null, since = 0, shown = null;
  let aim = 0, aimed = 0;

  // What the clip shows now, or what it showed at a step that was filmed.
  const live = (way) => {
    const drawing = inner(clip), plain = animation(clip);
    // Between the frame before and this one, unless the animation stands still.
    const frame = drawing ? Math.max(plain === 'left' || plain === 'right' ? 0 : 1, drawing._currentframe - (drawing._playing ? 1 - way : 0)) : 1;
    return { plain, frame, motion: clip.motion };
  };

  function stroke_name({ over, volley, cut } = {}) {
    if (over > 0.5 || label === 'smash') return 'smash';
    if (volley > 0.5) return `${label}_volley`;
    return cut > 0.5 ? `${label === 'back' ? backhand : label}_cut` : strokes[label];
  }

  function pose({ plain, frame, motion }, now) {
    const { mood, weary = 0 } = clip.act ?? {};
    const next = mood && ['wait', 'win', 'lose'].includes(plain) ? mood : plain;
    if (next !== label) [label, from, since] = [next, shown, now];
    const stroke = STROKES.includes(label), name = stroke ? stroke_name(motion) : label;
    // The body turns over to a new aim, as when the arrow changes in the middle of a swing.
    if (since === now) aim = motion?.aim ?? 0;
    else aim += ((motion?.aim ?? 0) - aim) * (1 - Math.exp(-Math.max(0, now - aimed) / TURN_TIME));
    aimed = now;
    const at = (frame) => {
      const plain = pose_at(name, frame, now / STEP, motion && (motion.ux || motion.uz) ? Math.atan2(motion.ux, motion.uz) : null);
      return motion && stroke ? follow(motion.met ? meet(plain, name, frame, { ...motion, save }) : plain, frame, aim, motion.from) : plain;
    };
    const lunge = stroke && name !== 'smash' && save && motion?.met && how_far(motion) > 0.5; // a save, whose swing is all in its first frames
    let target = at(label in CHEERS ? 1 + (now - since) / STEP : frame); // a celebration goes by its own time
    swoosh = motion && stroke && frame > 2.4 && frame < 9 ? Array.from({ length: 13 }, (_, i) => strings(at(Math.max(lunge ? 1 : 1.6, frame - 2.6 * (1 - i / 12))))) : null;
    if (motion && (plain === 'left' || plain === 'right' || label === 'wait')) target = follow(prepare(target, motion.ready, backhand, motion.over, motion.volley), 1, 0, motion.from * (1 - 0.6 * (target.stride ?? 0)));
    if (motion && label === 'wait') target = settle(target, motion);
    if (motion && (plain === 'left' || plain === 'right')) target = drive(target, motion);
    const done = (now - since) / (lunge ? LUNGE : stroke ? SWING : SETTLE);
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
  function watch(pose, left, turned, now) {
    let to = 0;
    if (ball?._visible && !clip.act?.mood) {
      const angle = Math.atan2(ball._x - clip._x, (ball._y - clip._y) * 2) - turned;
      to = gaze_at(angle, pose, left);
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

  let spot = null; // where it is on the sheet, and where that goes

  return {
    moment: () => live(1),
    // For the TV camera, which draws the figure in its own way: the player as at a filmed moment.
    filmed(moment) {
      const now = performance.now();
      return { pose: pose(moment, now), swoosh, kit: { ...kit, left: clip.hand < 0 } };
    },
    // How to draw it now, for paint_sheet of src/figure/hero.js. placed tells where it was drawn.
    plan(world, way) {
      const [a, , , d, x, y] = world, size = (Math.abs(d) * CLIP_TALL) / 100;
      const now = performance.now();
      const held = pose(live(way), now), { spin = 0 } = held;
      held.gaze = label === 'win' || label === 'lose' ? 0 : watch(held, a < 0, back ? Math.PI : 0, now);
      // A clip that is mirrored shows a left-hander, seen from the front or from behind.
      return {
        m: { a: Math.abs(a / d), d: 1, e: x, f: y + FOOT * d },
        how: [0, 0, size * 100, { ...kit, left: a < 0 }, { time: now / STEP, pose: held, back, yaw: spin, pitch: PITCH, ground, light }],
      };
    },
    placed(at) { spot = at; },
    paint(ctx, world, sheet) {
      if (!spot) return;
      const [a, , , d, x, y] = world, { x: at, w, h, from_x, from_y } = spot;
      if (swoosh) draw_swoosh(ctx, x, y + FOOT * d, Math.abs(a) * CLIP_TALL / 100, (Math.abs(d) * CLIP_TALL) / 100, Math.sign(a) * (back ? 1 : -1));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(sheet, at, 0, w, h, from_x, from_y, w, h);
    },
    // The figure laid on the ground, from a sheet in one color. ground has its origin at the feet.
    shadow(ctx, ground, sheet, alpha = 1) {
      if (!spot) return;
      const { x: at, w, h, foot_x, foot_y } = spot, [a] = ground;
      ctx.setTransform(...ground);
      ctx.globalAlpha = alpha;
      ctx.drawImage(sheet, at, 0, w, h, -foot_x / a, -foot_y / a, w / a, h / a);
    },
  };
}

// The two players of a match, drawn together before anything that shows them.
export function create_cast(clips, figures) {
  let sheet = null, dark = null, dark_is = null;
  clips.forEach((mc, i) => { mc.instead = (ctx, world) => figures[i].paint(ctx, world, sheet); });
  return {
    draw(world, part) {
      const seen = clips.flatMap((mc, i) => (mc._visible ? [i] : []));
      if (!seen.length) return;
      sheet ??= document.createElement('canvas');
      dark_is = null;
      const spots = paint_sheet(sheet, seen.map((i) => figures[i].plan(multiply(world, gliding(clips[i], part)), part)));
      seen.forEach((i, k) => figures[i].placed(spots[k]));
    },
    // In a wet court.
    mirror(i, ctx, ground) { if (sheet) figures[i].shadow(ctx, ground, sheet, 0.26); },
    shadow(i, ctx, ground, color) {
      if (!sheet) return;
      if (dark_is !== color) {
        dark ??= document.createElement('canvas');
        const { width: w, height: h } = sheet, own = clear(dark, w, h);
        own.drawImage(sheet, 0, 0);
        own.globalCompositeOperation = 'source-in';
        own.fillStyle = dark_is = color;
        own.fillRect(0, 0, w, h);
      }
      figures[i].shadow(ctx, ground, dark);
    },
  };
}
