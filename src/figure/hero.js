// The players and the crew as solid figures: bodies, clothes, hair and rackets built from round shapes (src/figure/shapes3d.js) on
// the joints of src/figure/poses.js. Sizes are for a player 100 tall who stands on y = 0. Drawing only.
import { FOLLOWS, HEAD_AT, pose_at, stance_of } from './poses.js';
import { FACES, frame, render } from './shapes3d.js';
import { recent } from '../util.js';
import { add, between, length, unit, cross, times } from '../vectors.js';

const SKIN = '#f0b088', BLINK = 118, SHUT = 4; // steps from one blink to the next, and how long the eyes stay shut
const THIGH = 18.8, SHIN = 18.8, UPPER_ARM = 14.4, FOREARM = 13.6;
// The room a figure needs around its feet.
export const ROOM = { side: 152, above: 206, below: 36 };
const HEAD = [12.4, 13.6, 12.2];
const UP = [0, 1, 0];

const parts = (color) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
const hex = (list) => `#${list.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;
// Colors are worked out once, as the figures ask for the same few in every picture.
const once = (work) => {
  const known = new Map();
  return (color, k) => {
    const key = `${color} ${k}`;
    if (!known.has(key)) known.set(key, work(color, k));
    return known.get(key);
  };
};
export const dim = once((color, k) => hex(parts(color).map((c) => c * k)));
const tanned = once((color, tan) => hex(parts(color).map((c, i) => c * tan ** [0.9, 1.25, 1.5][i])));

// The joint between two bones from a towards b, on the side of pole, and where b ends up.
function bend(a, b, one, two, pole) {
  const way = add(b, a, -1), far = length(way) || 1, d = Math.min(far, one + two - 0.15), along = times(way, 1 / far);
  const t = (one * one - two * two + d * d) / (2 * d), off = Math.sqrt(Math.max(0, one * one - t * t));
  const { z } = frame(along, pole);
  return [add(add(a, along, t), z, off), add(a, along, d)];
}

const faces = new Map();
const face_of = (look, mood, shut, side) => recent(faces, [look.hair, look.eyes, look.beard, look.woman, look.skin, mood, shut, side].join(), FACES, () => paint_face(look, mood, shut, side));

// Eyes, brows, mouth and beard, painted on the front of the head.
function paint_face({ hair, eyes, beard = 0, woman, skin }, mood, shut, side) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext('2d');
  ctx.scale(side / 30, side / 30);
  ctx.translate(15, 15);
  Object.assign(ctx, { lineCap: 'round', lineJoin: 'round' });
  const line = (color, width, draw) => {
    Object.assign(ctx, { strokeStyle: color, lineWidth: width });
    ctx.beginPath();
    draw();
    ctx.stroke();
  };
  const oval = (color, x, y, rx, ry) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, 7);
    ctx.fill();
  };
  if (beard) {
    ctx.save();
    ctx.filter = `blur(${side * 0.018}px)`;
    ctx.fillStyle = dim(hair, 0.8) + Math.round(beard * 255).toString(16).padStart(2, '0');
    ctx.beginPath();
    ctx.moveTo(-16, 1);
    ctx.lineTo(-11, 1);
    ctx.bezierCurveTo(-10.4, 6, -8, 8.6, -4.4, 7.4);
    ctx.quadraticCurveTo(0, 6.2, 4.4, 7.4);
    ctx.bezierCurveTo(8, 8.6, 10.4, 6, 11, 1);
    ctx.lineTo(16, 1);
    ctx.lineTo(16, 16);
    ctx.lineTo(-16, 16);
    ctx.fill();
    ctx.restore();
  }
  if (woman) for (const side of [-1, 1]) {
    const blush = ctx.createRadialGradient(side * 7.2, 5.6, 0, side * 7.2, 5.6, 3.8);
    blush.addColorStop(0, '#ff5a5038');
    blush.addColorStop(1, '#ff5a5000');
    ctx.fillStyle = blush;
    ctx.fillRect(-14, 0, 28, 12);
  }
  const lash = dim(hair, 0.3), tall = woman ? 3 : 2.35;
  for (const side of [-1, 1]) {
    const x = side * 4.7, y = 0.8;
    if (shut) line(lash, 0.9, () => ctx.arc(x, y - 0.7, 2.5, 0.4, 2.75));
    else {
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(x, y, 2.55, tall, 0, 0, 7);
      ctx.clip();
      oval('#ffffff', x, y, 3, 4);
      oval(dim(eyes, 0.75), x - side * 0.3, y + 0.15, 1.8, 2.05);
      oval(eyes, x - side * 0.3, y + 0.5, 1.35, 1.5);
      oval('#0b0a12', x - side * 0.3, y + 0.15, 0.95, 1.1);
      oval('#ffffff', x - 0.9, y - 0.65, 0.55, 0.6);
      ctx.fillStyle = '#20183044';
      ctx.fillRect(x - 4, y - 4, 8, 4 - tall + 1.1);
      ctx.restore();
      line(lash, woman ? 0.95 : 0.7, () => ctx.ellipse(x, y, 2.65, tall + 0.1, 0, Math.PI * 1.07, Math.PI * 1.93));
      if (woman) line(lash, 0.6, () => { ctx.moveTo(x + side * 2.4, y - 1.3); ctx.lineTo(x + side * 3.6, y - 2.3); ctx.moveTo(x + side * 1.9, y - 2.2); ctx.lineTo(x + side * 2.7, y - 3.3); });
    }
    const lift = mood === 'happy' ? 0.7 : 0, sad = mood === 'sad' ? 1.1 : 0;
    line(dim(hair, 0.62), woman ? 0.95 : 1.7, () => { ctx.moveTo(x - side * 2.6, y - 3.8 - lift - sad); ctx.quadraticCurveTo(x + side * 0.9, y - 5.3 - lift, x + side * 3.3, y - 3.8 - lift + sad * 0.5); });
  }
  if (mood === 'happy') {
    ctx.beginPath();
    ctx.moveTo(-4, 7.8);
    ctx.quadraticCurveTo(0, 8.8, 4, 7.8);
    ctx.quadraticCurveTo(3.2, 11.8, 0, 11.9);
    ctx.quadraticCurveTo(-3.2, 11.8, -4, 7.8);
    ctx.save();
    ctx.clip();
    oval('#7a1c28', 0, 9, 6, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-4, 7.4, 8, 2);
    oval('#ee7474', 0, 12, 2.4, 1.4);
    ctx.restore();
  } else if (mood === 'sad') line(dim(skin, 0.45), 1, () => { ctx.moveTo(-2.8, 10); ctx.quadraticCurveTo(0, 7.8, 2.8, 10); });
  else if (mood === 'effort') {
    oval('#6a1822', 0, 9.6, 2.3, 1.9);
    oval('#ffffff', 0, 8.5, 1.7, 0.6);
  } else if (woman) line('#b8404e', 1.35, () => { ctx.moveTo(-2.9, 8.8); ctx.quadraticCurveTo(0, 10.5, 2.9, 8.8); });
  else line(dim(skin, 0.45), 0.95, () => { ctx.moveTo(-3.3, 9.2); ctx.quadraticCurveTo(0, 10.6, 3.3, 9.2); });
  return canvas;
}

// The shapes of a figure in a pose. look is as in src/players.js, and a figure without a racket is one of the crew.
function build({ outfit, racket, shorts, look = {}, left }, pose, time, pitch) {
  const { hair = '#5a3a1c', band, cap, visor, tail, curls, skin: tan = 1, cut } = look;
  const woman = !shorts, accent = racket ?? '#ffffff';
  const skin = tanned(SKIN, tan);
  const shapes = [];
  const put = (mesh, at, { x, y, z }, [sx, sy, sz], color, more) => shapes.push({ mesh, at, axes: [times(x, sx), times(y, sy), times(z, sz)], color, ...more });
  const oval = (at, sizes, color, more, axes = { x: [1, 0, 0], y: UP, z: [0, 0, 1] }) => put('ball', at, axes, sizes, color, more);
  const limb = (a, b, ra, rb, color, more) => {
    const { x, y, z } = frame(add(b, a, -1));
    shapes.push({ mesh: 'ball', at: a, axes: [x, y, z], size: [ra, rb, length(add(b, a, -1))], color, ...more });
  };
  const tube = (mesh, a, b, wide, deep, color, more, front) => {
    const way = add(b, a, -1);
    put(mesh, a, frame(way, front), [wide, length(way), deep], color, more);
  };

  // The model faces the viewer, so a right-hander's racket is on the left.
  const hand_side = left ? 1 : -1;
  const point = ([px, py, pz = 0]) => [px * hand_side, -py, pz];
  const heading = (turn) => [Math.sin(turn) * hand_side, 0, Math.cos(turn)];
  const { twist, chin, nod, gaze = 0, way = 0, stride = 0, both = 0, prone = 0 } = pose, stance = stance_of(pose);
  const hip = point(pose.hip), chest = point(pose.chest);
  // A body that lies on its front faces the ground.
  const facing = (turn) => unit(add(times(heading(turn), 1 - prone), UP, -prone));
  const front = facing(twist), forward = facing(stance);
  const body = frame(add(chest, hip, -1), front);
  const across = (axes, side) => times(axes.x, side); // side 1 is the viewer's right on a figure that faces them
  const upright = unit(add(times(UP, 1 - prone), body.y, prone)), pelvis = frame(upright, forward);
  // The line of the shoulders, which may slope.
  const sloped = (angle) => ({ ...body, x: add(times(body.x, Math.cos(angle)), body.y, -Math.sin(angle)) });
  const slope = (pose.dip ?? 0) * hand_side, yoke = sloped(slope);

  for (const [side, foot] of [[hand_side, pose.fr], [-hand_side, pose.fl]]) {
    const top = add(hip, across(pelvis, side), 5);
    const pointing = unit(add(facing(stance * (1 + 0.23 * stride)), [side * 0.42 * (1 - stride), 0, 0]));
    const [knee, ankle] = bend(top, point(foot), THIGH, SHIN, add(pointing, [side * (pose.squat ?? 0.25), 0, 0]));
    const mid = between(top, knee, 0.5);
    limb(top, mid, 5.7, 4.9, shorts ?? outfit, { gloss: 0.04 });
    limb(mid, knee, 4.85, 4, skin);
    limb(knee, between(knee, ankle, 0.35), 4, 4.1, skin);
    limb(between(knee, ankle, 0.35), ankle, 4.1, 2.7, skin);
    limb(between(knee, ankle, 0.62), ankle, 3.5, 3.1, '#fafafc', { gloss: 0.02, stripe: [1, 1.2, 0.8], stripe_color: accent });
    // A lifted foot points down.
    const raised = Math.max(0, ankle[1] - 6.2), dip = Math.min(1.1, raised * 0.075);
    const nose = unit(add(times(pointing, Math.cos(dip)), UP, -Math.sin(dip)));
    const sole = frame(cross(nose, unit(cross(UP, nose))), nose);
    const under = add(ankle, sole.y, -3.4), at = (f, h, s = 0) => add(add(add(under, sole.z, f), sole.y, h), sole.x, s);
    oval(at(2.4, -1.5), [4.3, 1.5, 8.1], '#ffffff', { gloss: 0.1 }, sole);
    oval(at(2.4, -2.3), [4.1, 0.9, 7.8], dim(accent, 0.75), {}, sole);
    oval(at(0, 0.6), [3.8, 3.7, 5], '#f6f8ff', { gloss: 0.3 }, sole);
    oval(at(5, -0.3), [3.9, 2.6, 5], '#ffffff', { gloss: 0.3, stripe: [1, 0.2, 0.35], stripe_color: accent }, sole);
    if (!woman) {
      const hem = add(between(top, knee, 0.86), pointing, 0.4);
      tube('sleeve', hem, add(top, UP, 3), 7, 6.8, shorts, { gloss: 0.04, stripe: [1, 0.05, 0.06], stripe_color: accent }, pointing);
    }
  }
  const waist = add(hip, body.y, 5);
  if (woman) {
    const sway = [-way * hand_side * 3.4 + Math.sin(time / 13) * 0.4, 0, 0];
    tube('skirt', add(add(hip, upright, -10.4), sway), add(hip, body.y, 8), 15.4, 13.6, outfit, { gloss: 0.06, stripe: [1, 0.05, 0.045], stripe_color: accent }, forward);
  } else oval(add(hip, upright, 0.8), [9.4, 6.4, 6.8], shorts, { gloss: 0.04 }, pelvis);

  const neck = add(chest, body.y, 3.6);
  const hem = add(waist, body.y, woman ? 0 : -6.5);
  put(woman ? 'bodice' : 'shirt', hem, sloped(slope * 0.4), [woman ? 10.6 : 13, length(add(neck, hem, -1)), woman ? 8 : 9.2], outfit, { gloss: 0.07, ...(woman ? { stripe: [1, 0.05, 0.05] } : { stripe: [1, 0.62, 0.045] }), stripe_color: accent });
  const skull = add(add(chest, body.y, 20.2 - nod * 5), front, 0.8 + nod * 4);
  limb(add(chest, body.y, 1), between(chest, skull, 0.6), woman ? 4.3 : 5.5, woman ? 4 : 5.2, skin);
  if (!woman) {
    put('band', add(neck, front, 0.6), { x: body.x, y: body.z, z: body.y }, [5.7, 5.3, 9], accent === '#ffffff' ? dim(outfit, 0.85) : outfit, { gloss: 0.06 });
    for (const side of [-1, 1]) limb(add(add(neck, front, 3.4), across(body, side), 5), add(add(add(neck, front, 7), across(body, side), 1.7), UP, -2.6), 1.5, 0.9, '#ffffff', { gloss: 0.05 });
  }

  const shaft = unit([Math.sin(pose.turn) * hand_side, Math.cos(pose.turn), pose.tip]);
  const hold = {};
  for (const [side, to, key] of [[hand_side, pose.r, 'r'], [-hand_side, pose.l, 'l']]) {
    const shoulder = add(add(chest, across(yoke, side), woman ? 10.2 : 11.8), body.y, -0.6);
    // The other hand of a two-handed backhand holds the racket above the first.
    const goal = key === 'l' && both ? between(point(to), add(hold.r.hand, shaft, 6.4), both) : point(to);
    const [elbow, hand] = bend(shoulder, goal, UPPER_ARM, FOREARM, pose.akimbo && key === 'l' ? [side, 0, -0.3] : [side * 0.55, -0.8, -0.45]);
    limb(shoulder, elbow, woman ? 3.9 : 4.4, 3.1, skin);
    limb(elbow, between(elbow, hand, 0.4), 3.1, 3.3, skin);
    limb(between(elbow, hand, 0.4), hand, 3.3, 2.2, skin);
    tube('tube', between(elbow, hand, 0.6), between(elbow, hand, 0.84), 3.3, 3.3, woman ? '#ffffff' : accent, { gloss: 0.02 });
    if (!woman) {
      oval(shoulder, [5, 4.9, 5], outfit, { gloss: 0.07 });
      tube('sleeve', between(shoulder, elbow, 0.66), add(shoulder, unit(add(shoulder, elbow, -1)), 2.4), 5.3, 5.3, outfit, { gloss: 0.07, stripe: [1, 0.06, 0.06], stripe_color: accent });
    }
    hold[key] = { hand, along: unit(add(hand, elbow, -1)), side };
  }
  for (const [key, { hand, along, side }] of Object.entries(hold)) {
    if (key === 'r' && racket) continue;
    const palm = frame(along, front), middle = add(hand, along, 1.6);
    oval(middle, [2.5, 3.1, 1.8], skin, {}, palm);
    for (const k of [-1.7, -0.55, 0.6, 1.7]) limb(add(add(middle, palm.x, k), along, 2), add(add(add(middle, palm.x, k), along, pose.happy || both > 0.5 ? 2.2 : 4.2), palm.z, pose.happy || both > 0.5 ? 2.6 : 1), 0.85, 0.75, skin);
    limb(add(middle, palm.x, -side * 1.8), add(add(middle, palm.x, -side * 3), along, 2.4), 0.95, 0.8, skin);
  }
  if (racket) {
    // Held near the end of a long handle, with an open throat and a head larger than the player's own, as this is a game.
    const { hand } = hold.r;
    const flat = frame(shaft, unit([hand_side * 0.3, 0, 1]));
    const at = (up, over = 0) => add(add(hand, shaft, up), flat.x, over);
    const shiny = { gloss: 0.75 };
    limb(at(-4.4), at(12.5), 1.5, 1.35, '#23273c', { gloss: 0.1 });
    oval(at(-5), [1.7, 1.1, 1.7], '#f4f6ff', {}, flat);
    for (const side of [-1, 1]) {
      limb(at(12, side * 0.6), at(18, side * 3.2), 1.25, 1.05, racket, shiny);
      limb(at(18, side * 3.2), at(26.2, side * 9.6), 1.05, 1.05, racket, shiny);
    }
    limb(at(23.8, -7.4), at(22.2, 0), 0.9, 0.9, racket, shiny);
    limb(at(22.2, 0), at(23.8, 7.4), 0.9, 0.9, racket, shiny);
    put('hoop', at(HEAD_AT), { x: flat.x, y: flat.y, z: flat.z }, [14.2, 18.2, 11], racket, shiny);
    oval(at(0.3), [2.7, 3.1, 2.6], skin, {}, flat);
    for (const k of [-1.9, -0.6, 0.7, 2]) limb(add(at(k, -1.9), flat.z, 1.3), add(at(k + 0.2, 1.7), flat.z, 1.7), 0.92, 0.85, skin);
    limb(add(at(1.6, 2), flat.z, 0.6), add(at(3.6, 0.2), flat.z, 2), 0.95, 0.8, skin);
    shapes.push({ mesh: 'disc', at: at(HEAD_AT), axes: [flat.x, flat.y, flat.z].map((axis, i) => times(axis, [13.8, 17.8, 1][i])), color: '#ffffff', strings: 7.5 });
  }

  // The head, which looks a little up at the viewer.
  const below = shapes.length;
  const looking = unit(add(heading(twist * FOLLOWS + gaze), UP, chin + pitch * 0.55 - nod * 0.5));
  const lean = [Math.sin(-pose.head) * -hand_side, Math.cos(pose.head), 0];
  const right = unit(cross(lean, looking)), crown = unit(cross(looking, right));
  const head = { x: right, y: crown, z: looking };
  const on = (x, y, z) => add(add(add(skull, right, x), crown, y), looking, z);
  const shell = (grow, color, plane, more) => oval(skull, HEAD.map((r) => r * grow), color, { clip: plane, ...more }, head);
  put(woman ? 'woman' : 'man', skull, head, HEAD, skin, { facing: 1, gloss: 0.16 });
  oval(on(0, -3, 12.3), woman ? [1.35, 1.4, 1.7] : [1.8, 2, 2.4], skin, { gloss: 0.25 }, head);
  if (!woman) limb(on(0, 1.2, 11.7), on(0, -2.8, 12.4), 0.9, 1.3, skin, { gloss: 0.2 });
  for (const side of [-1, 1]) {
    oval(on(side * 12.3, -1.2, -0.4), [1.7, 3.2, 2.5], skin, {}, head);
    oval(on(side * 13.2, -1.1, 0.4), [1, 1.9, 1.4], dim(skin, 0.78), {}, head);
  }
  // Hair covers the head behind a slanted line from the brow to the neck. Points in front of the plane are left out.
  const line = (slant, from) => [0, -Math.cos(slant), Math.sin(slant), -from];
  const silk = { gloss: 0.5 };
  const hairline = { receding: line(0.9, -0.06), quiff: line(0.82, -0.1), swept: line(0.78, -0.12), messy: line(0.8, -0.12) }[cut] ?? line(woman ? 0.78 : 0.76, -0.14);
  if (curls) {
    shell(1.12, dim(hair, 0.8), line(0.86, -0.1), silk);
    for (let i = 0; i < 64; i++) {
      const y = 1 - (i + 0.5) / 34, r = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y))), a = i * 2.4, x = Math.cos(a) * r, z = Math.sin(a) * r;
      if (y < -0.75 || z > (y > 0.55 ? 0.62 : 0.12)) continue;
      oval(on(x * 14.4, y * 14.4, z * 14 - 1.6), [4, 4, 4], i % 3 ? hair : dim(hair, 0.86), silk, head);
    }
  } else {
    shell(1.075, hair, hairline, silk);
    if (!cap) shell(1.13, hair, line(woman ? 0.7 : 0.6, woman ? 0.36 : 0.44), silk);
    if (woman) for (const side of [-1, 1]) limb(on(side * 11.6, 3, 4), on(side * 12.2, -4, 3), 1.7, 0.9, hair, silk);
    else for (const side of [-1, 1]) limb(on(side * 12, 2, 2), on(side * 12, -1.6, 3), 1.2, 0.8, hair, silk);
  }
  const lock = (x, y, z, tx, ty, tz, thick) => limb(on(x, y, z), on(tx, ty, tz), thick, 0.35, hair, silk);
  if (!cap && cut === 'messy') {
    for (let ring = 0; ring < 3; ring++) for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 2 * Math.PI + ring * 0.35, low = 0.32 + ring * 0.38;
      const [x, y, z] = [Math.sin(low) * Math.cos(a), Math.cos(low), Math.sin(low) * Math.sin(a)];
      if (z > 0.72 && band) continue;
      lock(x * 10.4, y * 11, z * 10, x * 17.4 + Math.sin(i * 5) * 1.6, y * 17 + 1, z * 15.8 + 1.6, 4.3);
    }
    if (!band) for (const x of [-6.4, -2.2, 2.2, 6.4]) lock(x, 10.4, 7.6, x * 1.16 + 0.8, 5.2, 12.2, 2.5);
  }
  if (!cap && (cut === 'quiff' || cut === 'swept')) {
    const combed = frame(add(crown, right, cut === 'quiff' ? -0.12 : 0.28), looking);
    if (cut === 'quiff') for (const [x, y, z, r] of [[0, 11.6, 5.6, 9.6], [0.8, 13.6, 5, 7.4]]) oval(on(x, y, z), [r, 3.9, 5.8], hair, silk, combed);
    else oval(on(1.2, band ? 11.6 : 10.4, 4.6), [10.8, 3.7, band ? 6 : 7.2], hair, silk, combed);
  }
  const worn = { gloss: 0.08 };
  const strap = band ?? visor;
  if (strap) {
    const slope = 0.12;
    const loop = frame(unit(add(crown, looking, -slope)), looking);
    put('band', on(0, 5.6, 0), { x: loop.x, y: loop.z, z: loop.y }, curls ? [12.4, 12.3, 12] : [12, 11.9, 12], strap, worn);
    if (!tail && !curls && band) {
      const flap = Math.sin(time / 7) * 1.2 - way * hand_side * 4;
      oval(on(3, 4.2, -13), [2, 1.7, 1.3], band, worn, head);
      for (const [dx, long] of [[1.6, 9], [4.6, 7.4]]) limb(on(3.2, 3.8, -13.4), on(3 + dx + flap, 3.8 - long, -15.4), 1, 1.3, band, worn);
    }
  }
  if (cap) {
    shell(1.17, cap, line(0.12, 0.24), worn);
    oval(on(0, 15.8, 0), [1.3, 0.8, 1.3], dim(cap, 0.85), worn, head);
    oval(on(0, 9.4, 12), [2.3, 2, 0.9], accent === cap ? '#23273c' : accent, worn, head);
  }
  const peak = cap ?? visor;
  if (peak) oval(on(0, 5, 11.4), [10.6, 1, 9.4], peak, { ...worn, clip: [0, 0, -1, 0.25] }, frame(unit(add(crown, looking, 0.3)), looking));
  if (tail) {
    const knot = on(0, 6.4, -13.2);
    oval(knot, [2.9, 2.9, 2.2], band ?? visor ?? cap ?? accent, worn, head);
    let from = add(knot, looking, -1.6);
    for (let i = 0; i < 6; i++) {
      const sway = Math.sin(time / 9 - i * 0.6) * 0.7 - way * hand_side * 2.4;
      const to = add(from, [sway, i ? -3.9 : -1.4, 0].map((v, k) => v - looking[k] * [2.6, 1, 0.2, -0.1, -0.2, -0.3][i]));
      limb(from, to, [2.6, 3.6, 3.9, 3.6, 2.9, 2][i], [3.6, 3.9, 3.6, 2.9, 2, 0.7][i], i % 2 ? hair : dim(hair, 0.94), silk);
      from = to;
    }
  }
  // A smaller head shrinks towards the neck.
  const { head: small = 1 } = look, root = add(chest, body.y, 8);
  const shrunk = (at) => between(root, at, small);
  for (const shape of shapes.slice(below)) {
    Object.assign(shape, { head: 1, at: shrunk(shape.at), axes: shape.size ? shape.axes : shape.axes.map((axis) => times(axis, small)) });
    if (shape.size) shape.size = shape.size.map((v) => v * small);
  }

  return {
    shapes, skin,
    balls: [[shrunk(skull), 13 * small], [between(hip, chest, 0.85), 9.5], [between(hip, chest, 0.45), 8.5], [hip, 9], [hold.r.hand, 3.4], [hold.l.hand, 3.4], [add(hip, UP, -8), woman ? 11 : 6]],
    dat: shrunk(add(skull, crown, -1)), dx: times(right, 1 / 15 / small), dy: times(crown, 1 / 15 / small),
  };
}

// All there is to know to draw a figure with its feet at (x, y) of a canvas with this transform. back is for a figure seen from behind, yaw how far it is turned to its left,
// pitch how far from above it is seen, and ground the color that reflects onto it.
function plan({ a, d, e, f }, [x, y, size, kit, { time = 0, pose = pose_at('stand', 1, time), back = false, yaw = 0, pitch = 0.12, ground = '#5a78b0' } = {}]) {
  const { build: [wide, tall] = [1, 1], eyes = '#5a3a1c', hair = '#5a3a1c', beard } = kit.look ?? {};
  const scale = (d * size * tall) / 100, stretch = (a * wide) / (d * tall);
  const [px, py] = [e + x * a, f + y * d];
  const [from_x, from_y] = [Math.floor(px - ROOM.side * scale * stretch), Math.floor(py - ROOM.above * scale)];
  const w = Math.ceil(2 * ROOM.side * scale * stretch) + 2, h = Math.ceil((ROOM.above + ROOM.below) * scale) + 2;
  const { shapes, skin, ...rest } = build(kit, pose, time, pitch);
  const face = face_of({ hair, eyes, beard, woman: !kit.shorts, skin }, pose.happy ? 'happy' : pose.sad ? 'sad' : pose.effort ? 'effort' : '', time % BLINK >= BLINK - SHUT, scale < 0.9 ? 128 : scale < 3 ? 256 : 512);
  return { ...rest, shapes, face, w, h, from_x, from_y, foot_x: px - from_x, foot_y: py - from_y, scale: scale / Math.cos(pitch), stretch, yaw: yaw + (back ? Math.PI : 0), pitch, ground };
}

export function paint_hero(ctx, ...how) {
  const figure = plan(ctx.getTransform(), how), { w, h, from_x, from_y } = figure;
  const { canvas, y } = render([figure]);
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.drawImage(canvas, 0, y, w, h, from_x, from_y, w, h);
  ctx.restore();
}

// Draws figures next to each other on a canvas of their own, wiped first. Each is { m, how }: the transform of the canvas that it is
// for, and what paint_hero takes after ctx. Returns where each one is on the sheet, { x, w, h }, and where that goes, { from_x, from_y }.
export function paint_sheet(sheet, list) {
  const figures = list.map(({ m, how }) => plan(m, how));
  const { canvas, y, w, h } = render(figures);
  clear(sheet, w, h).drawImage(canvas, 0, y, w, h, 0, 0, w, h);
  return figures;
}
// Wiped, and made again only when it is too small, as that is slow.
export function clear(canvas, w, h) {
  const own = canvas.getContext('2d');
  if (canvas.width < w || canvas.height < h) [canvas.width, canvas.height] = [Math.max(canvas.width, w + 32), Math.max(canvas.height, h + 32)];
  own.globalCompositeOperation = 'source-over';
  own.clearRect(0, 0, canvas.width, canvas.height);
  return own;
}
