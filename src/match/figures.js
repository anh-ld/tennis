// Puts the drawn players (src/figure/hero.js) in the place of the match's two player clips, and lays their shadows on the court.
// Drawing only: the clips go on through their frames as in the original, and a figure only reads them.
import { clear, render_sheet } from '../figure/hero.js';
import { STEP } from '../clock.js';
import { blend, CHEERS, follow, gaze_at, how_far, is_overhead, meet, overhead, pose_at, prepare, straight, strings } from '../figure/poses.js';
import { gliding, multiply } from '../movie.js';
import { mix } from '../util.js';
import { CLIP_TALL, FOOT, PITCH } from './stage.js';

const LOOK_TIME = 90; // the ms a head takes to follow the ball
const TIRED = 130; // the ms a weary player takes to sink down, or to come up again
const TURN_TIME = 30, VEER = 45; // and a body to turn to another aim, and to another way to run
const FLOWS = ['ux', 'uz', 'slide_x', 'slide_z', 'ready', 'hop', 'from']; // what goes smoothly from one step of the match to the next
const STROKES = ['fore', 'back', 'smash'];
const SETTLE = 110, SWING = 60, LUNGE = 25, RISE = 380, CLIMB = 560; // ms a change of animation takes to look smooth, the last two after a save, and after a dive with time to get up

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
  let aim = 0, aimed = 0, cut = 0, tired = 0;
  let heading = null, outward = null; // where a run goes, and whether a smash or a serve swings to the racket's side
  const memory = {}; // of where the racket was, for src/figure/hero.js
  let last = null, before = null; // the motion of this step and of the one before

  // What the clip shows now, or what it showed at a step that was filmed.
  const live = (way) => {
    const drawing = inner(clip), plain = animation(clip);
    // Between the frame before and this one, unless the animation stands still.
    const frame = drawing ? Math.max(plain === 'left' || plain === 'right' ? 0 : 1, drawing._currentframe - (drawing._playing ? 1 - way : 0)) : 1;
    return { plain, frame, motion: flowing(way) };
  };
  function flowing(way) {
    if (clip.motion !== last) [before, last] = [last, clip.motion];
    return before && last ? { ...last, ...Object.fromEntries(FLOWS.map((key) => [key, mix(before[key], last[key], way)])) } : last;
  }

  function stroke_name({ serve, over, volley, met, x } = {}) {
    if (serve) return 'strike';
    if (over > 0.5 || (label === 'smash' && !met)) return 'smash';
    const side = label === 'smash' ? (x < -8 ? 'back' : 'fore') : label;
    if (volley > 0.5) return `${side}_volley`;
    return strokes[side];
  }

  function pose({ plain, frame, motion }, now) {
    const { mood, weary = 0 } = clip.act ?? {};
    const next = mood && ['wait', 'win', 'lose'].includes(plain) ? mood : plain;
    if (next !== label) [label, from, since] = [next, shown, now];
    const stroke = STROKES.includes(label), name = stroke ? stroke_name(motion) : label;
    // The body turns over to a new aim, and to or from a cut under the ball, as when the arrow changes in the middle of a swing.
    const turned = since === now ? 1 : 1 - Math.exp(-Math.max(0, now - aimed) / TURN_TIME);
    aim += ((motion?.aim ?? 0) - aim) * turned;
    cut += ((stroke && name === strokes[label] && motion?.cut ? motion.cut : 0) - cut) * turned;
    const passed = Math.max(0, now - aimed), runs = plain === 'left' || plain === 'right';
    aimed = now;
    if (!runs) heading = null;
    else if (motion && Math.hypot(motion.ux, motion.uz) > 0.05) {
      const to = Math.atan2(motion.ux, motion.uz), off = to - (heading ?? to);
      heading = to - Math.atan2(Math.sin(off), Math.cos(off)) * Math.exp(-passed / VEER);
    }
    const out = is_overhead(name) ? (motion?.aim ?? 0) > 0.04 : null;
    if (outward !== null && out !== null && out !== outward) [from, since] = [shown, now];
    outward = out;
    const drawn = (name, frame) => {
      const plain = is_overhead(name) ? overhead(frame, out ? Math.max(aim, 0.05) : Math.min(aim, 0.04), name) : straight(pose_at(name, frame, now / STEP, heading), name, frame, aim, motion?.met ? motion.x : undefined);
      return motion && stroke ? follow(motion.met ? meet(plain, name, frame, { ...motion, save }) : plain, frame, aim, motion.from) : plain;
    };
    const at = (frame) => (cut < 0.01 ? drawn(name, frame) : cut > 0.99 ? drawn(`${label}_cut`, frame) : blend(drawn(name, frame), drawn(`${label}_cut`, frame), cut));
    const lunge = stroke && !is_overhead(name) && save && motion?.met && how_far(motion) > 0.5; // a save, whose swing is all in its first frames
    // A celebration goes by its own time, and so does a toss once its clip has ended, as the ball is still in the air.
    // That clip stops a step before it is drawn there.
    const own = 1 + (now - since) / STEP;
    let target = at(label in CHEERS ? own : label === 'toss' && frame >= 8 ? Math.max(7, own - 1) : frame);
    swoosh = motion && stroke && frame > 2.4 && frame < 9 ? Array.from({ length: 13 }, (_, i) => strings(at(Math.max(lunge ? 1 : 1.6, frame - 2.6 * (1 - i / 12))))) : null;
    if (motion && (plain === 'left' || plain === 'right' || label === 'wait')) target = follow(prepare(target, motion.ready, backhand, motion.over, motion.volley), 1, 0, motion.from * (1 - 0.6 * (target.stride ?? 0)));
    if (motion && label === 'wait') target = settle(target, motion);
    if (motion && (plain === 'left' || plain === 'right')) target = drive(target, motion);
    const done = (now - since) / (lunge ? LUNGE : stroke ? SWING : from?.saved > 0.2 ? (save === 'dive' && label === 'wait' ? CLIMB : RISE) : SETTLE);
    // The racket goes the short way round, also after a swing through a whole circle.
    if (from) from.turn += 2 * Math.PI * Math.round((target.turn - from.turn) / (2 * Math.PI));
    shown = from && done < 1 ? blend(from, target, done) : target;
    const held = { ...shown, effort: STROKES.includes(label) && frame < 7, swings: stroke || label === 'toss' };
    tired += ((label === 'wait' || label === 'serve' ? weary : 0) - tired) * (1 - Math.exp(-passed / TIRED));
    if (tired > 0.01) {
      const breath = 1.6 * Math.sin(now / 130);
      held.chest = [held.chest[0], held.chest[1] + tired * (4 + breath), (held.chest[2] ?? 0) + tired * 7];
      held.nod = (held.nod ?? 0) + 0.35 * tired;
    }
    return held;
  }

  // The first steps of a run: low, and far over the feet.
  function drive(pose, { ux, uz, slide_x, slide_z }) {
    const push = 1 - Math.min(1, Math.hypot(slide_x, slide_z));
    return { ...pose, hip: [pose.hip[0] + ux * 3 * push, pose.hip[1] + 4 * push], chest: [pose.chest[0] + ux * 10 * push, pose.chest[1] + 7 * push, pose.chest[2] + uz * 10 * push] };
  }

  // Two moves: a hop as the opponent hits, which ends in a deep landing, and a hard stop after a run,
  // with a foot planted far ahead and the weight held back.
  function settle(pose, { hop, slide_x: x, slide_z: z }) {
    const up = hop > 0 ? 13 * hop : 0, stop = Math.hypot(x, z), low = 5 * Math.max(0, -hop) + 7 * stop - up, air = Math.max(0, hop);
    const foot = ([a, b, c = 0], outer) => [a + (outer ? x * 13 : 0), (up ? -6.2 : b) - up, c + (outer ? z * 13 : 0)];
    return {
      ...pose, hip: [pose.hip[0] + x * 5, pose.hip[1] + low, pose.hip[2]], chest: [pose.chest[0] - x * 2, pose.chest[1] + low, pose.chest[2] - z * 2],
      // The arms open and lift the racket in the air, and drop with the landing.
      r: [pose.r[0] + 7 * air, pose.r[1] + low - 7 * hop, pose.r[2]], l: [pose.l[0] - x * 5 - 7 * air, pose.l[1] + low - 5 * hop, pose.l[2]],
      turn: pose.turn + 0.6 * air, tip: pose.tip - 0.4 * hop,
      fr: foot(pose.fr, x > 0), fl: foot(pose.fl, x <= 0),
    };
  }

  let gaze = 0, looked = 0;
  // Turns the head to the ball.
  function watch(pose, left, turned, now) {
    let to = 0;
    if (ball?._visible && !clip.act?.mood) {
      const angle = Math.atan2(ball._x - clip._x, (ball._y - clip._y) * 2) - turned;
      to = gaze_at(angle, pose, left, label);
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
      held.memory = memory;
      held.gaze = label === 'win' || label === 'lose' ? 0 : watch(held, a < 0, back ? Math.PI : 0, now);
      // A clip that is mirrored shows a left-hander, seen from the front or from behind.
      return {
        m: { a: Math.abs(a / d), d: 1, e: x, f: y + FOOT * d },
        how: [0, 0, size * 100, { ...kit, left: a < 0 }, { time: now / STEP, pose: held, back, yaw: spin, pitch: PITCH, ground, light }],
      };
    },
    placed(at) { spot = at; },
    paint(ctx, world, surface) {
      if (!spot || !surface) return;
      const [a, , , d, x, y] = world, { x: at, w, h, from_x, from_y } = spot;
      if (swoosh) draw_swoosh(ctx, x, y + FOOT * d, Math.abs(a) * CLIP_TALL / 100, (Math.abs(d) * CLIP_TALL) / 100, Math.sign(a) * (back ? 1 : -1));
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.drawImage(surface.canvas, at, surface.y, w, h, from_x, from_y, w, h);
    },
    // The figure laid on the ground, from a sheet in one color. ground has its origin at the feet.
    shadow(ctx, ground, surface, alpha = 1) {
      if (!spot || !surface) return;
      const { x: at, w, h, foot_x, foot_y } = spot, [a] = ground;
      ctx.setTransform(...ground);
      ctx.globalAlpha = alpha;
      ctx.drawImage(surface.canvas, at, surface.y, w, h, -foot_x / a, -foot_y / a, w / a, h / a);
      ctx.globalAlpha = 1;
    },
  };
}

// The two players of a match, drawn together before anything that shows them.
export function create_cast(clips, figures) {
  let frame = null, dark = null, dark_is = null;
  clips.forEach((mc, i) => { mc.instead = (ctx, world) => figures[i].paint(ctx, world, frame); });
  return {
    draw(world, part) {
      const seen = clips.flatMap((mc, i) => (mc._visible ? [i] : []));
      if (!seen.length) {
        frame = null;
        return;
      }
      dark_is = null;
      frame = render_sheet(seen.map((i) => figures[i].plan(multiply(world, gliding(clips[i], part)), part)));
      seen.forEach((i, k) => figures[i].placed(frame.figures[k]));
    },
    // In a wet court.
    mirror(i, ctx, ground) { if (frame) figures[i].shadow(ctx, ground, frame, 0.26); },
    shadow(i, ctx, ground, color) {
      if (!frame || !frame.w || !frame.h) return;
      if (dark_is !== color) {
        dark ??= document.createElement('canvas');
        const { w, h, y, canvas } = frame, own = clear(dark, w, h);
        own.drawImage(canvas, 0, y, w, h, 0, 0, w, h);
        own.globalCompositeOperation = 'source-in';
        own.fillStyle = dark_is = color;
        own.fillRect(0, 0, w, h);
        own.globalCompositeOperation = 'source-over';
      }
      figures[i].shadow(ctx, ground, { canvas: dark, y: 0 });
    },
  };
}
