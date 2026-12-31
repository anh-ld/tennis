// The players and the crew as solid figures: bodies, clothes, hair and rackets built from round shapes (src/figure/shapes3d.js) on
// the joints of src/figure/poses.js. Sizes are for a player 100 tall who stands on y = 0. Drawing only.
import { FOLLOWS, HEAD_AT, pose_at, stance_of } from './poses.js';
import { hair_shape, head_shape, MAN, WOMAN } from './heads.js';
import { bounds_of, FACES, frame, own_mesh, render } from './shapes3d.js';
import { clamp, recent } from '../util.js';
import { add, between, dot, length, unit, cross, times } from '../vectors.js';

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

const face_like = (look, woman) => ({ ...(woman ? WOMAN : MAN), ...look.face });
const EMPTY_LOOK = {};
const look_meta = new WeakMap();
function get_look_meta(look, woman) {
  const key = look ?? EMPTY_LOOK;
  let pair = look_meta.get(key);
  if (!pair) look_meta.set(key, (pair = [null, null]));
  const slot = woman ? 1 : 0;
  if (pair[slot]) return pair[slot];
  const { band, cap, visor, cut, hair = '#5a3a1c', eyes = '#5a3a1c', beard, skin: tan = 1 } = key;
  const face = face_like(key, woman);
  const shaped = JSON.stringify(face);
  const how = { ...cut, ...((band || visor) && !(cut?.side > 3) && { front: 5.8, recede: 0 }), ...(cap && { top: 0.7, lift: 0, capped: true }) };
  const skin = tanned(SKIN, tan);
  return (pair[slot] = {
    face,
    skin,
    head_mesh: own_mesh(`head ${shaped}`, head_shape(face)),
    hair_mesh: own_mesh(`hair ${JSON.stringify(how)} ${shaped}`, hair_shape(face, how)),
    face_prefix: [hair, eyes, beard, woman, skin, JSON.stringify(key.face)].join(),
  });
}

const faces = new Map();
const face_of = (meta, look, mood, shut, side) => recent(faces, `${meta.face_prefix},${mood},${shut},${side}`, FACES, () => paint_face(look, mood, shut, side));

// Eyes, brows, mouth and beard, painted on the front of the head.
function paint_face({ hair, eyes, beard = 0, woman, skin, face }, mood, shut, side) {
  const { eye: [wide, tall], gap, tilt, brow: [thick, high, rise, arch], mouth: [half, lips], freckles, mole, smile: up, lash: long, tint } = face_like({ face }, woman);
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
  const soft = (color, alpha, x, y, r) => {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, color + alpha);
    glow.addColorStop(1, color + '00');
    ctx.fillStyle = glow;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  // Shades of skin are redder than the skin itself, not only darker, which would look like dirt.
  const deep = (k) => hex(parts(skin).map((c, i) => c * k ** [0.7, 1.35, 1.2][i])), dark = deep(0.5);
  for (const side of [-1, 1]) soft('#f0604c', woman ? '34' : '1c', side * 7, 4.4, 4.2);
  if (freckles) for (let i = 0; i < 16; i++) oval(`${deep(0.72)}b0`, (i % 2 ? 1 : -1) * (2.6 + ((i * 2.3) % 5)), 2.9 + ((i * 1.7) % 2.6), 0.3, 0.26);
  if (mole) oval('#3a1c14c0', ...mole, 0.34, 0.34);
  // A beard is one clean soft shape, and thin stubble only a tint.
  if (beard) {
    ctx.save();
    ctx.filter = `blur(${side * 0.011}px)`;
    ctx.fillStyle = dim(hair, 0.8) + Math.round(beard * 255).toString(16).padStart(2, '0');
    ctx.beginPath();
    ctx.moveTo(-16, -1);
    ctx.lineTo(-11.4, -1);
    ctx.bezierCurveTo(-10.8, 4.6, -8.6, 8.2, -5.4, 7.2);
    ctx.quadraticCurveTo(-3, 5.7, 0, 6.1);
    ctx.quadraticCurveTo(3, 5.7, 5.4, 7.2);
    ctx.bezierCurveTo(8.6, 8.2, 10.8, 4.6, 11.4, -1);
    ctx.lineTo(16, -1);
    ctx.lineTo(16, 16);
    ctx.lineTo(-16, 16);
    ctx.fill();
    ctx.restore();
  }
  const lash = dim(hair, 0.3), narrow = mood === 'effort' ? 0.72 : mood === 'happy' ? 0.85 : 1;
  for (const side of [-1, 1]) {
    const x = side * gap, y = 0.2, w = wide * 1.12, h = tall * 1.45 * narrow, lean = tilt * 0.8;
    const corner_in = [x - side * w, y + 0.25 + lean * 0.4], corner_out = [x + side * w, y - lean];
    const upper = () => { ctx.moveTo(...corner_in); ctx.bezierCurveTo(x - side * w * 0.72, y - h * 1.3, x + side * w * 0.55, y - h * 1.4 - lean * 0.5, ...corner_out); };
    if (shut) line(lash, 0.6, () => { ctx.moveTo(...corner_in); ctx.quadraticCurveTo(x, y + h * 0.9, ...corner_out); });
    else {
      ctx.save();
      ctx.beginPath();
      upper();
      ctx.bezierCurveTo(x + side * w * 0.7, y + h * 1.05, x - side * w * 0.6, y + h * 1.15, ...corner_in);
      ctx.clip();
      const iris = 1.62;
      oval('#fbf8f4', x, y, 5, 5);
      oval(dim(eyes, 0.5), x, y - 0.1, iris, iris);
      oval(eyes, x, y + 0.15, iris * 0.82, iris * 0.8);
      oval('#0b0a12', x, y - 0.1, iris * 0.5, iris * 0.5);
      oval('#ffffff', x - 0.55, y - 0.65, 0.46, 0.46);
      ctx.fillStyle = '#20183030'; // the shade of the lid
      ctx.fillRect(x - 5, y - 5, 10, 5 - h * 0.6);
      ctx.restore();
      line(lash, woman ? 0.45 + long * 0.27 : 0.5, upper);
      if (woman && long) {
        // Lashes: one small wing.
        ctx.fillStyle = lash;
        ctx.beginPath();
        ctx.moveTo(corner_out[0] - side * 0.9, corner_out[1] - 0.75);
        ctx.quadraticCurveTo(corner_out[0] + side * 0.3, corner_out[1] - 0.5, corner_out[0] + side * 1.05 * long, corner_out[1] - 1.05 * long);
        ctx.quadraticCurveTo(corner_out[0] + side * 0.6, corner_out[1] + 0.15, corner_out[0] - side * 0.2, corner_out[1] + 0.25);
        ctx.fill();
      }
    }
    // Round brows, thinner at their outer end.
    const top = y - high - 0.75 + (mood === 'effort' ? 0.6 : mood === 'happy' ? -0.4 : 0), sad = mood === 'sad' ? 0.9 : 0, cross = mood === 'effort' ? 0.6 : 0;
    const from = [x - side * w * 0.85, top + rise * 0.5 - sad + cross], over = [x + side * 0.6, top - arch - rise * 0.6], to = [x + side * w * 1.25, top - rise * 0.6 + 0.4 + sad * 0.6];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, at = (k) => (1 - t) ** 2 * from[k] + 2 * t * (1 - t) * over[k] + t * t * to[k];
      oval(dim(hair, 0.72), at(0), at(1), 0.5, thick * (0.52 - 0.3 * t * t));
    }
  }
  const lip = hex(parts(skin).map((c, i) => c * (tint ?? [0.84, 0.66, 0.64])[i])), y = 8.3;
  if (mood === 'happy') {
    const wide_open = half * 1.12;
    ctx.beginPath();
    ctx.moveTo(-wide_open, y - 1);
    ctx.quadraticCurveTo(0, y - 0.1, wide_open, y - 1);
    ctx.bezierCurveTo(wide_open * 0.8, y + 2.8, -wide_open * 0.8, y + 2.8, -wide_open, y - 1);
    ctx.save();
    ctx.clip();
    oval('#6d1a26', 0, y + 1, 6, 5);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-6, y - 1.4, 12, 2.1);
    oval('#e2706c', 0, y + 2.4, 2, 1);
    ctx.restore();
    if (woman) line(lip, 0.3 + lips * 0.3, () => { ctx.moveTo(-wide_open, y - 1); ctx.quadraticCurveTo(0, y - 0.1, wide_open, y - 1); ctx.bezierCurveTo(wide_open * 0.8, y + 2.8, -wide_open * 0.8, y + 2.8, -wide_open, y - 1); });
  } else if (mood === 'sad') line(dark, 0.7, () => { ctx.moveTo(-half * 0.8, y + 0.9); ctx.quadraticCurveTo(0, y - 0.5, half * 0.8, y + 0.9); });
  else if (mood === 'effort') {
    ctx.fillStyle = '#ffffff'; // clenched teeth
    ctx.beginPath();
    ctx.roundRect(-half * 0.75, y - 0.7, half * 1.5, 1.6, 0.7);
    ctx.fill();
    line(dark, 0.45, () => ctx.roundRect(-half * 0.75, y - 0.7, half * 1.5, 1.6, 0.7));
  } else {
    // The lips lie on both sides of the line between them.
    const smile = (drop) => ctx.quadraticCurveTo(0, y + up + drop, half * 0.82, y - up * 0.55);
    if (woman || lips > 0.9) {
      ctx.fillStyle = lip;
      ctx.beginPath();
      ctx.moveTo(-half * 0.82, y - up * 0.55);
      ctx.bezierCurveTo(-half * 0.3, y - lips * 0.8, -half * 0.12, y - lips * 0.75, 0, y - lips * 0.4);
      ctx.bezierCurveTo(half * 0.12, y - lips * 0.75, half * 0.3, y - lips * 0.8, half * 0.82, y - up * 0.55);
      ctx.quadraticCurveTo(0, y + up + lips * 2.1, -half * 0.82, y - up * 0.55);
      ctx.fill();
    }
    line(dark, 0.46, () => { ctx.moveTo(-half * 0.82, y - up * 0.55); smile(0.1); });
  }
  return canvas;
}

// Lets a push out of the body come and go over a few pictures, or at once in a swing. It goes before steady, which keeps the time.
function eased(memory, push, time, slow) {
  const { push: was, at } = memory, gone = time - at;
  return memory.push = was && gone >= 0 && gone < 2 ? between(was, push, 1 - Math.exp(-gone / slow)) : push;
}

const WHIP = 4; // how far a racket can turn in a step of the match, a little more than in the fastest serve
// Turns a direction towards another, by at most so much.
function turn_to(way, to, most) {
  const angle = Math.acos(clamp(dot(way, to), -1, 1));
  return angle > most ? unit(add(times(way, Math.sin(angle - most) / Math.sin(angle)), to, Math.sin(most) / Math.sin(angle))) : to;
}
const WRIST = 1.45; // how far a wrist lets the racket turn away from the forearm
const held_by = ({ along }, way) => turn_to(along, way, WRIST);

// How far a hand with a racket is from what a real one can do, squared, in radians. The forearm rolls a quarter turn both ways from where the
// thumb is up, the wrist bends to the palm and to the back, and lets the racket lean to the thumb but hardly to the little finger.
const beyond = (angle, least, most) => Math.max(0, angle - most, least - angle) ** 2;
export function strain(upper, along, way, palm, side) {
  const inward = times(unit(cross(along, upper)), -side), thumb = times(cross(along, inward), -side);
  const flat = unit(add(palm, along, -dot(palm, along))), up = times(cross(along, flat), -side);
  return beyond(Math.atan2(dot(flat, thumb), dot(flat, inward)), -1.4, 1.4) + beyond(Math.asin(clamp(dot(way, flat), -1, 1)), -0.85, 0.85) + beyond(Math.atan2(dot(way, up), dot(way, along)), -0.1, 1.15);
}
const TURNS = Array.from({ length: 17 }, (_, i) => (i - 8) * 0.26).map((angle) => [Math.cos(angle), Math.sin(angle), 0.12 * angle * angle]);

const ROLL = 1.6; // how far a hand turns round with its racket in a step of the match
const SWIVEL = 1.6; // how far an elbow goes round the arm in a step of the match, as it must not jump to the other side
// Keeps a racket from flashing over to the other side between two pictures. memory is what it did in the last one.
function steady(memory, held, to, time) {
  const { way, at } = memory, gone = time - at;
  // The wrist takes it along with the arm first, and the rest of the way is then free of the forearm.
  const now = way && gone >= 0 && gone < 2 ? turn_to(way, turn_to(held_by(held, way), to, WHIP * gone), WHIP * gone) : to;
  Object.assign(memory, { way: now, at: time });
  return now;
}

// The shapes of a figure in a pose. look is as in src/players.js, and a figure without a racket is one of the crew.
function build({ outfit, racket, shorts, skirt = outfit, look = {}, left }, meta, pose, time, pitch, scale = 2) {
  const { hair = '#5a3a1c', band, cap, visor, tail, cut, braid, frizz, ends = hair, top = 'polo', print = 'chest', sleeves } = look;
  const woman = !shorts, accent = racket ?? '#ffffff';
  const { skin, face } = meta;
  // Where the second color of a shirt is, from the hem at 0 to the neck at 1.
  const stripe = { chest: [1, 0.62, 0.045], yoke: [1, 0.97, 0.21], block: [1, 0.12, 0.3], double: [1, 0.5, 0.11], plain: [1, 0.01, 0.02] }[print];
  const shapes = [];
  const put = (mesh, at, { x, y, z }, [sx, sy, sz], color, more) => shapes.push({ mesh, at, axes: [times(x, sx), times(y, sy), times(z, sz)], color, ...more });
  const oval = (at, sizes, color, more, axes = { x: [1, 0, 0], y: UP, z: [0, 0, 1] }) => put('ball', at, axes, sizes, color, more);
  const limb = (a, b, ra, rb, color, more) => {
    const { x, y, z } = frame(add(b, a, -1));
    shapes.push({ mesh: 'ball', at: a, axes: [x, y, z], size: [ra, rb, length(add(b, a, -1))], color, ...more });
  };
  const bead = (at, sizes, color, more, axes = { x: [1, 0, 0], y: UP, z: [0, 0, 1] }) => put('bead', at, axes, sizes, color, more);
  const twig = (a, b, ra, rb, color, more) => {
    const { x, y, z } = frame(add(b, a, -1));
    shapes.push({ mesh: 'bead', at: a, axes: [x, y, z], size: [ra, rb, length(add(b, a, -1))], color, ...more });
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

  const thighs = [], askew = Math.abs(dot(pelvis.x, body.z)); // how far the hips are turned from the shirt, which must cover them
  for (const [side, foot] of [[hand_side, pose.fr], [-hand_side, pose.fl]]) {
    const top = add(hip, across(pelvis, side), 4.9);
    const pointing = unit(add(facing(stance * (1 + 0.23 * stride)), [side * 0.32 * (1 - stride), 0, 0]));
    const [knee, ankle] = bend(top, point(foot), THIGH, SHIN, add(pointing, [side * (pose.squat ?? 0.13), 0, 0]));
    knee[1] = Math.max(knee[1], 3.2); // a knee slides on the ground, not in it
    const mid = between(top, knee, 0.5);
    thighs.push(add(mid, hip, -1));
    limb(add(top, UP, woman ? 0 : -2 - 4 * askew), mid, woman ? 3.8 : 3.9, woman ? 4.5 : 4.8, shorts ?? skirt, { gloss: 0.04 });
    limb(mid, knee, 4.6, 3.1, skin);
    tube('calf', knee, ankle, 3.6, 3.6, skin, {}, pointing);
    limb(between(knee, ankle, 0.7), ankle, 3.1, 2.5, '#fafafc', { gloss: 0.02, stripe: [1, 1.2, 0.8], stripe_color: accent });
    // A lifted foot points down.
    const raised = Math.max(0, ankle[1] - 6.2), dip = Math.min(1.1, raised * 0.075);
    const nose = unit(add(times(pointing, Math.cos(dip)), UP, -Math.sin(dip)));
    const sole = frame(cross(nose, unit(cross(UP, nose))), nose);
    const under = add(ankle, sole.y, -3.4), at = (f, h, s = 0) => add(add(add(under, sole.z, f), sole.y, h), sole.x, s);
    oval(at(2, -1.5), [3.4, 1.4, 7.1], '#ffffff', { gloss: 0.1 }, sole);
    oval(at(2, -2.3), [3.2, 0.9, 6.8], dim(accent, 0.75), {}, sole);
    oval(at(-0.2, 0.4), [2.9, 3.1, 4.3], '#f6f8ff', { gloss: 0.3 }, sole);
    oval(at(4.2, -0.5), [3.1, 2.1, 4.6], '#ffffff', { gloss: 0.3, stripe: [1, 0.2, 0.35], stripe_color: accent }, sole);
    if (!woman) {
      const hem = add(between(top, knee, look.long ? 1.04 : 0.88), pointing, 0.3);
      tube('sleeve', hem, add(top, UP, 0.5 - 3 * askew), look.long ? 5.6 : 6, look.long ? 5.6 : 6, shorts, { gloss: 0.04, stripe: [1, 0.05, 0.06], stripe_color: accent }, pointing);
    }
  }
  const waist = add(hip, body.y, 5);
  if (woman) {
    const sway = [-way * hand_side * 3.4 + Math.sin(time / 13) * 0.4, 0, 0];
    // It lies over the thighs, and gets as wide and as deep as they are apart.
    const [a, b] = thighs, middle = between(a, b, 0.5), apart = add(a, b, -1), low = add(middle, upright, -dot(middle, upright));
    const [wide, deep] = [[pelvis.x, 12.6], [forward, 10.8]].map(([axis, least]) => Math.max(least, Math.abs(dot(apart, axis)) / 2 + 7));
    tube('skirt', add(add(add(hip, upright, -9.2), low, 0.65), sway), add(hip, body.y, 7.6), wide, deep, skirt, { gloss: 0.06, stripe: [1, 0.05, 0.045], stripe_color: accent }, forward);
  } else oval(add(hip, upright, -0.4), [10 - 2.5 * askew, 6.6, 7.4], shorts, { gloss: 0.04 }, pelvis);

  const neck = add(chest, body.y, 3.6);
  const hem = add(waist, body.y, woman ? 0 : -5.5);
  put(woman ? 'bodice' : 'shirt', hem, sloped(slope * 0.4), [woman ? 9.7 : top === 'tank' ? 12.2 : 13, length(add(neck, hem, -1)), woman ? 7 : 9.4], outfit, { gloss: 0.07, stripe: woman && print === 'chest' ? [1, 0.05, 0.05] : stripe, stripe_color: accent });
  const skull = add(add(chest, body.y, 20.2 - nod * 5), front, 0.8 + nod * 4);
  limb(add(chest, body.y, 1), between(chest, skull, 0.6), woman ? 3.5 : 4.9, woman ? 2.9 : 4.3, skin);
  if (!woman && top !== 'polo') put('band', add(neck, front, 0.3), { x: body.x, y: body.z, z: body.y }, [5.4, 4.9, 6], top === 'tank' ? outfit : accent === '#ffffff' ? dim(outfit, 0.8) : accent, { gloss: 0.06 });
  if (!woman && top === 'polo') {
    put('band', add(neck, front, 0.6), { x: body.x, y: body.z, z: body.y }, [5.7, 5.3, 9], accent === '#ffffff' ? dim(outfit, 0.85) : outfit, { gloss: 0.06 });
    for (const side of [-1, 1]) twig(add(add(neck, front, 3.4), across(body, side), 5), add(add(add(neck, front, 7), across(body, side), 1.7), UP, -2.6), 1.5, 0.9, '#ffffff', { gloss: 0.05 });
  }

  const { grip = 0 } = pose, aimed = unit([Math.sin(pose.turn) * hand_side, Math.cos(pose.turn), pose.tip]);
  const arm = (side, key, goal) => {
    const shoulder = add(add(chest, across(yoke, side), woman ? 9.6 : 11.4), body.y, woman ? -0.6 : -1.6);
    const [elbow, hand] = bend(shoulder, goal, UPPER_ARM, FOREARM, pose.akimbo && key === 'l' ? [side, 0, -0.3] : between(add(add(times(UP, -0.8), across(yoke, side), 0.55), front, -0.45), [0, -1, -0.1], key === 'r' ? pose.tuck ?? 0 : 0));
    return { shoulder, elbow, hand, along: unit(add(hand, elbow, -1)), side };
  };
  // The same arm, with an elbow that comes from where it was.
  const gone = pose.memory ? time - pose.memory.at : -1;
  const eased_arm = (side, key, goal) => {
    const now = arm(side, key, goal), { memory } = pose;
    const line = unit(add(now.hand, now.shoulder, -1)), off = add(now.elbow, now.shoulder, -1), out = add(off, line, -dot(off, line)), far = length(out);
    if (far < 0.5) return now;
    let way = times(out, 1 / far);
    // The racket is where the stroke needs it, so the elbow goes to where a real wrist could hold it, or as near as it gets.
    if (key === 'r' && racket && !pose.akimbo) {
      const middle = add(now.elbow, out, -1), aside = cross(line, way);
      let sum = [0, 0, 0];
      for (const [cos, sin, cost] of TURNS) {
        const to = add(times(way, cos), aside, sin), elbow = add(middle, to, far), along = unit(add(now.hand, elbow, -1)), upper = unit(add(elbow, now.shoulder, -1));
        const lying = lies({ along }), palm = strung_as(lying);
        const hard = Math.min(strain(upper, along, lying, palm, side), strain(upper, along, lying, times(palm, -1), side));
        sum = add(sum, to, Math.exp(-(cost + 2 * hard + 0.02 * length(clear(elbow, 11)) ** 2) / 0.06));
      }
      way = unit(add(sum, line, -dot(sum, line)));
    }
    if (!memory) {
      const elbow = add(add(now.elbow, out, -1), way, far);
      return { ...now, elbow, along: unit(add(now.hand, elbow, -1)) };
    }
    if (memory[key] && gone >= 0 && gone < 2) way = turn_to(frame(line, memory[key]).z, way, SWIVEL * gone);
    memory[key] = way;
    const elbow = add(add(now.elbow, out, -1), way, far);
    return { ...now, elbow, along: unit(add(now.hand, elbow, -1)) };
  };
  // In a loose grip the racket goes on from the forearm, and the wrist lifts it a little up and ahead, and its face lies as the palm does.
  const lies = (held) => held_by(held, grip ? unit(add(times(aimed, 1 - grip), unit(add(held.along, [0, 0.5, 0.45])), grip)) : aimed);
  // Where the strings face.
  const strung_as = (way) => unit(add(times([hand_side * Math.sin(pose.faces), pose.open, Math.cos(pose.faces)], 1 - grip), [-0.3 * clamp(way[0] * 3, -1, 1), -way[2], way[1]], grip));
  // How far a point must go to be out of the head and the chest. The racket's arm goes round on its own side.
  const clear = (at, room, own = 0) => {
    const away = add(at, skull, -1), far = length(away), from = add(at, hip, -1), up = dot(from, body.y), flat = add(add(from, body.y, -up), body.x, own * hand_side);
    const over = Math.max(0, room - far), out = Math.hypot(dot(flat, body.x) / 13, dot(flat, body.z) / 10);
    const aside = up > 0 && up < 25 && out < 1 ? add(out > 0.2 ? flat : front, [0, 0, 0]) : null;
    const push = over ? times(unit(add(away, UP, 4)), over) : [0, 0, 0];
    return aside ? add(push, aside, (out > 0.2 ? 1 / out - 1 : 8) * Math.min(1, up / 4, (25 - up) / 4)) : push;
  };
  const goals = { r: point(pose.r), l: point(pose.l) };
  if (racket && !pose.akimbo) {
    goals.l = add(goals.l, clear(goals.l, 12), 1 - both);
    const meant = goals.r;
    for (let i = 0; i < 3; i++) {
      const held = arm(hand_side, 'r', goals.r), way = lies(held);
      let push = clear(held.hand, 12, 5);
      for (let up = 10; up <= 54; up += 6) {
        const other = clear(add(held.hand, way, up), 11, 5);
        if (length(other) > length(push)) push = other;
      }
      goals.r = add(add(goals.r, push), UP, Math.max(0, 1 - held.hand[1] - way[1] * 55)); // and off the ground
    }
    // With both hands on it the racket stays where the other arm gets to it as well.
    if (both) {
      const away = add(add(goals.r, aimed, 6.4), arm(-hand_side, 'l', goals.l).shoulder, -1), far = length(away);
      goals.r = add(goals.r, away, (-both * Math.max(0, far - UPPER_ARM - FOREARM + 0.5)) / (far || 1));
    }
    if (pose.memory) goals.r = add(meant, eased(pose.memory, add(goals.r, meant, -1), time, pose.swings ? 0.12 : 1.2));
  }
  let shaft = aimed, palm = [0, 0, 1], strung = palm;
  // The palm goes where the forearm can have it, and the strings lie as the stroke needs them: players change their grip too.
  const palm_of = ({ shoulder, elbow, along }) => {
    const upper = unit(add(elbow, shoulder, -1)), face = strung_as(shaft), was = pose.memory?.palm;
    const hard = (way) => strain(upper, along, shaft, way, hand_side) - (was ? 0.6 * Math.sign(dot(way, was)) : 0);
    const flat = frame(shaft, times(face, hard(face) <= hard(times(face, -1)) ? 1 : -1));
    let sum = [0, 0, 0];
    for (let angle = -1.2; angle < 1.3; angle += 0.2) {
      const way = add(times(flat.z, Math.cos(angle)), flat.x, Math.sin(angle));
      sum = add(sum, way, Math.exp(-(0.2 * angle * angle + strain(upper, along, shaft, way, hand_side)) / 0.03));
    }
    const now = unit(sum), { memory } = pose;
    if (!memory) return [now, face];
    // Both roll round the handle and never jump. The strings look the same from both sides, so only the hand turns right round.
    const rolled = (key, to) => {
      if (!memory[key] || gone < 0 || gone >= 2) return memory[key] = to;
      const from = unit(add(memory[key], shaft, -dot(memory[key], shaft))), aside = cross(shaft, from), angle = Math.atan2(dot(to, aside), dot(to, from));
      const turned = clamp(angle * (1 - Math.exp(-3 * gone)), -ROLL * gone, ROLL * gone);
      return memory[key] = add(times(from, Math.cos(turned)), aside, Math.sin(turned));
    };
    return [rolled('palm', now), rolled('face', memory.face && dot(memory.face, face) < 0 ? times(face, -1) : face)];
  };
  const hold = {};
  for (const [side, key] of [[hand_side, 'r'], [-hand_side, 'l']]) {
    // The other hand of a two-handed backhand holds the racket above the first.
    const goal = key === 'l' && both ? between(goals.l, add(hold.r.hand, shaft, 6.4), both) : goals[key];
    const held = hold[key] = eased_arm(side, key, goal), { shoulder, elbow, hand } = held;
    if (key === 'r') {
      shaft = pose.memory ? steady(pose.memory, held, lies(held), time) : lies(held);
      if (racket) [palm, strung] = palm_of(held);
    }
    limb(shoulder, elbow, woman ? 3.2 : 4.2, woman ? 2.2 : 2.7, skin);
    tube('calf', elbow, hand, woman ? 2.6 : 3.1, woman ? 2.6 : 3.1, skin);
    tube('tube', between(elbow, hand, 0.66), between(elbow, hand, 0.82), 2.6, 2.6, woman ? '#ffffff' : accent, { gloss: 0.02 });
    // Short sleeves, or straps that leave the shoulders free.
    if (woman ? sleeves : top !== 'tank') {
      const r = woman ? 3.9 : 4.8, sleeve = print === 'yoke' ? accent : outfit;
      // The shirt goes over the shoulder in one slope from the neck.
      limb(add(add(chest, across(yoke, side), woman ? 5 : 6), body.y, woman ? 0 : -0.6), shoulder, r, r - 0.3, sleeve, { gloss: 0.07 });
      tube('sleeve', between(shoulder, elbow, woman ? 0.5 : 0.54), add(shoulder, unit(add(shoulder, elbow, -1)), 2.2), r + 0.2, r + 0.2, sleeve, { gloss: 0.07, stripe: [1, 0.06, 0.06], stripe_color: sleeve === accent ? outfit : accent });
    } else limb(add(add(neck, across(yoke, side), 4.8), body.y, woman ? 0 : -1.9), add(add(chest, across(yoke, side), woman ? 7 : 9.6), body.y, -3), woman ? 1.5 : 2, woman ? 2.2 : 3.4, outfit, { gloss: 0.07 });
  }
  for (const [key, { hand, along, side }] of Object.entries(hold)) {
    if (key === 'r' && racket) continue;
    const palm = frame(along, front), middle = add(hand, along, 1.6);
    bead(middle, [2.1, 2.8, 1.5], skin, {}, palm);
    for (const k of [-1.7, -0.55, 0.6, 1.7]) twig(add(add(middle, palm.x, k), along, 2), add(add(add(middle, palm.x, k), along, pose.happy || both > 0.5 ? 2.2 : 4.2), palm.z, pose.happy || both > 0.5 ? 2.6 : 1), 0.85, 0.75, skin);
    twig(add(middle, palm.x, -side * 1.8), add(add(middle, palm.x, -side * 3), along, 2.4), 0.95, 0.8, skin);
  }
  if (racket) {
    // Held near the end of a long handle, with an open throat and a head larger than the player's own, as this is a game.
    const { hand } = hold.r;
    const flat = frame(shaft, strung), fist = frame(shaft, palm);
    const at = (up, over = 0) => add(add(hand, shaft, up), flat.x, over);
    const near = (up, over) => at(HEAD_AT - (HEAD_AT - up) * 0.84, over * 0.84); // of the head, which is a little smaller than it was drawn
    const shiny = { gloss: 0.75 };
    twig(at(-2.6), at(14), 1.4, 1.2, '#23273c', { gloss: 0.1 });
    bead(at(-3.1), [1.7, 1.1, 1.7], '#f4f6ff', {}, flat);
    for (const side of [-1, 1]) {
      twig(at(13.4, side * 0.6), near(18, side * 3.2), 1.1, 0.95, racket, shiny);
      twig(near(18, side * 3.2), near(26.2, side * 9.6), 0.95, 0.95, racket, shiny);
    }
    twig(near(23.8, -7.4), near(22.2, 0), 0.9, 0.9, racket, shiny);
    twig(near(22.2, 0), near(23.8, 7.4), 0.9, 0.9, racket, shiny);
    put('hoop', at(HEAD_AT), { x: flat.x, y: flat.y, z: flat.z }, [11.9, 15.3, 9.4], racket, shiny);
    const on = (up, over, out) => add(add(add(hand, shaft, up), fist.x, over), fist.z, out);
    bead(at(0.3), [2.7, 3.1, 2.6], skin, {}, fist);
    for (const k of [-1.9, -0.6, 0.7, 2]) twig(on(k, -1.9, 1.3), on(k + 0.2, 1.7, 1.7), 0.92, 0.85, skin);
    twig(on(1.6, 2, 0.6), on(3.6, 0.2, 2), 0.95, 0.8, skin);
    shapes.push({ mesh: 'disc', at: at(HEAD_AT), axes: [flat.x, flat.y, flat.z].map((axis, i) => times(axis, [11.6, 15, 1][i])), color: '#ffffff', strings: 6.4 });
  }

  // The head, which looks a little up at the viewer.
  const below = shapes.length;
  const looking = unit(add(heading(twist * FOLLOWS + gaze), UP, chin + pitch * 0.55 - nod * 0.5));
  const lean = [Math.sin(-pose.head) * -hand_side, Math.cos(pose.head), 0];
  const right = unit(cross(lean, looking)), crown = unit(cross(looking, right));
  const head = { x: right, y: crown, z: looking };
  const on = (x, y, z) => add(add(add(skull, right, x), crown, y), looking, z);
  const shell = (grow, color, plane, more) => oval(skull, HEAD.map((r) => r * grow), color, { clip: plane, ...more }, head);
  put(meta.head_mesh, skull, head, [1, 1, 1], skin, { facing: 1, gloss: 0.08 });
  for (const side of [-1, 1]) {
    bead(on(side * 12.3, -1.2, -0.4), [1.7, 3.2, 2.5], skin, {}, head);
    bead(on(side * 13.2, -1.1, 0.4), [1, 1.9, 1.4], dim(skin, 0.78), {}, head);
  }
  // Under a cap, or above a visor, hair lies flat.
  const silk = { gloss: 0.22 };
  put(meta.hair_mesh, skull, head, [1, 1, 1], hair, silk);
  const line = (slant, from) => [0, -Math.cos(slant), Math.sin(slant), -from];
  const worn = { gloss: 0.08 };
  const strap = band ?? visor, thick = woman ? 0 : Math.max(0, (cut?.side ?? 1) - 1) * 0.7; // over the hair
  if (strap) {
    const slope = 0.12;
    const loop = frame(unit(add(crown, looking, -slope)), looking);
    put('band', on(0, 5.6, 0), { x: loop.x, y: loop.z, z: loop.y }, [12.1 + thick, 12.1 + thick, 11], strap, worn);
    if (!tail && !frizz && band && !woman) {
      const flap = Math.sin(time / 7) * 1.2 - way * hand_side * 4;
      bead(on(3, 4.2, -13), [2, 1.7, 1.3], band, worn, head);
      for (const [dx, long] of [[1.6, 9], [4.6, 7.4]]) twig(on(3.2, 3.8, -13.4), on(3 + dx + flap, 3.8 - long, -15.4), 1, 1.3, band, worn);
    }
  }
  if (cap) {
    shell(1.17, cap, line(0.12, 0.24), worn);
    bead(on(0, 15.8, 0), [1.3, 0.8, 1.3], dim(cap, 0.85), worn, head);
    bead(on(0, 9.4, 12), [1.5, 1.2, 0.8], accent === cap ? '#23273c' : accent, worn, head);
  }
  const peak = cap ?? visor;
  if (peak) oval(on(0, 5, 11.4), [10.6, 1, 9.4], peak, { ...worn, clip: [0, 0, -1, 0.25] }, frame(unit(add(crown, looking, 0.3)), looking));
  if (tail || frizz) {
    const knot = on(0, frizz ? 8 : 5.4, frizz ? -12.4 : -13.4);
    bead(knot, [2.4, 2.4, 1.9], band ?? visor ?? cap ?? accent, worn, head);
    let from = add(knot, looking, -1.6);
    const beads = braid ? 13 : 8;
    for (let i = 0; i < beads; i++) {
      const sway = Math.sin(time / 9 - i * 0.5) * 0.6 - way * hand_side * 2.1, back = [2.6, 1, 0.2, -0.1, -0.2, -0.3][i] ?? -0.2;
      const to = add(from, [sway, i ? (braid ? -2.9 : -3.7) : -1.4, 0].map((v, k) => v - looking[k] * back));
      const thin = 1 - i / (beads * 1.5), color = i % 2 ? hair : dim(hair, braid ? 0.8 : 0.93);
      if (frizz) {
        // A cloud of curls around the tail, lighter towards the ends.
        const wide = 6.4 * Math.sin(((i + 1.2) / (beads + 1)) * Math.PI) ** 0.7;
        const low_lod = scale <= 1.4, curls = low_lod ? 8 : 20, step = low_lod ? 2.5 : 1, base_r = low_lod ? 1.65 : 1.25;
        for (let k = 0; k < curls; k++) {
          const turn = k * step * 2.4 + i * 1.1, r = base_r + (k % 3) * 0.3;
          bead(add(to, [Math.cos(turn) * wide, Math.sin(k * step * 5 + i) * 2.2, Math.sin(turn) * wide * 0.8]), [r, r * 1.5, r], (i * 2 + k) % 5 < 2 && i < 3 ? hair : (k % 2 ? ends : dim(ends, 0.84)), silk);
        }
        bead(to, [wide * 0.92, 3.4, wide * 0.75], dim(ends, 0.8), silk);
      } else if (braid) twig(from, to, 2.5 * thin, 2 * thin, color, silk);
      else limb(from, to, [2, 2.8, 3.1, 3, 2.7, 2.2, 1.6, 1][i], [2.8, 3.1, 3, 2.7, 2.2, 1.6, 1, 0.4][i], color, silk);
      from = to;
    }
  }
  // A head of a real size shrinks towards the neck. Its own width, height and depth stretch it about its middle.
  const { head: small = 0.6 } = look, root = add(chest, body.y, woman ? 3.5 : 6), { skull: ratio } = face;
  const stretched = (v) => [head.x, head.y, head.z].reduce((sum, axis, i) => add(sum, axis, dot(v, axis) * (ratio[i] - 1)), v);
  const shrunk = (at) => between(root, add(skull, stretched(add(at, skull, -1))), small);
  for (const shape of shapes.slice(below)) {
    Object.assign(shape, { head: 1, at: shrunk(shape.at), axes: shape.size ? shape.axes : shape.axes.map((axis) => times(stretched(axis), small)) });
    if (shape.size) shape.size = shape.size.map((v) => v * small);
  }

  return {
    shapes, skin, grip: { ...hold.r, shaft, palm },
    balls: [[shrunk(skull), 13 * small], [between(hip, chest, 0.85), 9.5], [between(hip, chest, 0.45), 8.5], [hip, 9], [hold.r.hand, 3.4], [hold.l.hand, 3.4], [add(hip, UP, -8), woman ? 11 : 6]],
    dat: shrunk(add(skull, crown, -1)), dx: times(right, 1 / 15 / small / ratio[0]), dy: times(crown, 1 / 15 / small / ratio[1]),
  };
}

// All there is to know to draw a figure with its feet at (x, y) of a canvas with this transform. back is for a figure seen from behind, yaw how far it is turned to its left,
// pitch how far from above it is seen, ground the color that reflects onto it, and light the colors of the sun and the sky, if it is not a sunny day.
function plan({ a, d, e, f }, [x, y, size, kit, { time = 0, pose = pose_at('stand', 1, time), back = false, yaw = 0, pitch = 0.12, ground = '#5a78b0', light } = {}]) {
  const look = kit.look ?? EMPTY_LOOK;
  const { build: [wide, tall] = [1, 1], eyes = '#5a3a1c', hair = '#5a3a1c', beard } = look;
  const woman = !kit.shorts;
  const meta = get_look_meta(look, woman);
  const scale = (d * size * tall) / 100, stretch = (a * wide) / (d * tall);
  const view_scale = scale / Math.cos(pitch);
  const [px, py] = [e + x * a, f + y * d];
  const { shapes, skin, ...rest } = build(kit, meta, pose, time, pitch, view_scale);
  const face = face_of(meta, { hair, eyes, beard, woman, skin, face: meta.face }, pose.happy ? 'happy' : pose.sad ? 'sad' : pose.effort ? 'effort' : '', time % BLINK >= BLINK - SHUT, scale < 0.9 ? 128 : scale < 3 ? 256 : 512);
  const view = { scale: view_scale, stretch, yaw: yaw + (back ? Math.PI : 0), pitch };
  // Only the pixels that it fills, as each one is copied several times in every picture.
  const [left, top, right, bottom] = bounds_of(shapes, view), from_x = Math.floor(px + left) - 1, from_y = Math.floor(py + top) - 1;
  return { ...rest, ...view, shapes, face, w: Math.ceil(px + right) + 1 - from_x, h: Math.ceil(py + bottom) + 1 - from_y, from_x, from_y, foot_x: px - from_x, foot_y: py - from_y, ground, light };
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

// Draws figures straight into the WebGL canvas without an intermediate 2D copy.
export function render_sheet(list) {
  const figures = list.map(({ m, how }) => plan(m, how));
  const { canvas, y, w, h } = render(figures);
  return { canvas, y, w, h, figures };
}

// Draws figures next to each other on a canvas of their own, wiped first. Each is { m, how }: the transform of the canvas that it is
// for, and what paint_hero takes after ctx. Returns where each one is on the sheet, { x, w, h }, and where that goes, { from_x, from_y }.
export function paint_sheet(sheet, list) {
  const { canvas, y, w, h, figures } = render_sheet(list);
  clear(sheet, w, h).drawImage(canvas, 0, y, w, h, 0, 0, w, h);
  return figures;
}
// Wiped, and made again only when it is too small, as that is slow.
export function clear(canvas, w, h) {
  const own = canvas.getContext('2d');
  if (canvas.width < w || canvas.height < h) [canvas.width, canvas.height] = [Math.max(canvas.width, w + 32), Math.max(canvas.height, h + 32)];
  own.globalCompositeOperation = 'source-over';
  own.clearRect(0, 0, w, h);
  return own;
}
