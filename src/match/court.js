import { blank, speckle } from '../grain.js';
import { clamp, seeded } from '../util.js';
import { COURT_H, COURT_W } from './physics.js';
import { on_screen } from './stage.js';

const SCALE = 3, MARGIN = 120, SIZE = 600 + 2 * MARGIN; // the surface is kept in a picture of the stage and a margin around it, at the size of a large sharp screen
const TILE = 256; // the side of the piece of fine grain that repeats
const pictures = {};
const [OX, OY] = on_screen(0, 0);

// Large soft patches: a few dots enlarged in two steps, so that they stay round.
function patches(ctx, cells, ...dots) {
  const [middle, soft] = blank(cells * 8);
  soft.imageSmoothingQuality = ctx.imageSmoothingQuality = 'high';
  soft.drawImage(speckle(cells, ...dots), 0, 0, cells * 8, cells * 8);
  ctx.drawImage(middle, 0, 0, SIZE, SIZE);
}

// For each surface: the light and the dark tone, how strong the finest grain is, the coarser one, and the patches of
// two sizes. Grass has blades too.
const LOOKS = {
  hard: { tones: [[214, 236, 255], [0, 18, 60]], fine: 36, coarse: 16, patch: [22, 18] },
  clay: { tones: [[255, 214, 170], [92, 30, 4]], fine: 74, coarse: 42, patch: [62, 50] },
  grass: { tones: [[226, 255, 120], [10, 62, 0]], fine: 20, coarse: 0, patch: [28, 30], blades: 26000 },
};

function grain({ tones, fine, coarse, blades }, random) {
  const [canvas, ctx] = blank(TILE * SCALE);
  ctx.drawImage(speckle(TILE * SCALE, random, tones, fine), 0, 0);
  if (coarse) ctx.drawImage(speckle(TILE * SCALE / 2, random, tones, coarse), 0, 0, TILE * SCALE, TILE * SCALE);
  if (!blades) return canvas;
  ctx.scale(SCALE, SCALE);
  ctx.lineWidth = 0.55;
  for (const color of ['#0c4a0026', '#c8f05018', '#0c4a0020', '#e6ff8c22']) {
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (let i = 0; i < blades / 4; i++) {
      const x = random() * TILE, y = random() * TILE, lean = (random() - 0.5) * 2.2, long = 1.6 + random() * 2.4;
      // A blade over the top edge comes back at the bottom, so that the tiles fit.
      for (const at of y < 4 ? [y, y + TILE] : [y]) {
        ctx.moveTo(x, at);
        ctx.quadraticCurveTo(x, at - long * 0.6, x + lean, at - long);
      }
    }
    ctx.stroke();
  }
  return canvas;
}

function cut_lines(ctx, lines) {
  ctx.globalCompositeOperation = 'destination-out';
  Object.assign(ctx, { strokeStyle: '#000000d0', lineCap: 'round' });
  ctx.translate(MARGIN, MARGIN);
  ctx.scale(1 / 20, 1 / 20); // the converted paths count in twentieths
  for (const { d, w, join = 'round' } of lines) {
    ctx.lineWidth = w * 20;
    ctx.lineJoin = join;
    ctx.stroke(new Path2D(d));
  }
}

// Fine grain with soft uneven patches, faint enough for the ball to stand out.
// lines are the painted ones, which stay nearly clean.
function surface_picture(surface, lines) {
  if (pictures[surface]) return pictures[surface];
  const random = seeded(41);
  const look = LOOKS[surface];
  const [canvas, ctx] = blank(SIZE * SCALE);
  ctx.scale(SCALE, SCALE);
  patches(ctx, 9, random, look.tones, look.patch[0]);
  patches(ctx, 34, random, look.tones, look.patch[1]);
  // The grain is finer at the far end of the court.
  const pattern = ctx.createPattern(grain(look, random), 'repeat');
  ctx.fillStyle = pattern;
  const band = 24;
  for (let y = 0; y < SIZE; y += band) {
    const size = (0.72 + 0.28 * y / SIZE) / SCALE;
    pattern.setTransform(new DOMMatrix([size, 0, 0, size, y * 7, y]));
    ctx.fillRect(0, y, SIZE, band);
  }
  cut_lines(ctx, lines);
  return (pictures[surface] = canvas);
}

// Blots with uneven edges, as canvas. amount(noise, out) says how much there is at a place, from 0 to 1, where noise goes from 0 to 1
// and out is how far outside the lines it is, below 0 inside them.
const FINE = 560;
function blots(random, cells, [r, g, b], amount) {
  const [canvas, ctx] = blank(FINE), image = ctx.createImageData(FINE, FINE);
  const dots = Array.from({ length: 4 * cells * cells }, random), soft = (v) => v * v * (3 - 2 * v);
  // They look flat on the ground, so they are wider than high.
  const noise = (x, y, size) => {
    const u = (x / FINE) * size, v = (y / FINE) * size * 1.9, i = Math.floor(u), j = Math.floor(v), [k, l] = [soft(u - i), soft(v - j)];
    const at = (p, q) => dots[(q * cells + p) % dots.length];
    return (at(i, j) * (1 - k) + at(i + 1, j) * k) * (1 - l) + (at(i, j + 1) * (1 - k) + at(i + 1, j + 1) * k) * l;
  };
  for (let y = 0; y < FINE; y++) {
    const down = (y / FINE) * SIZE - MARGIN, vy = (down - OY) * 2, wide = on_screen(1, vy)[0] - OX;
    for (let x = 0; x < FINE; x++) {
      const vx = ((x / FINE) * SIZE - MARGIN - OX) / wide;
      const out = Math.max(Math.abs(vx) - COURT_W, (Math.abs(vy) - COURT_H) / 2 - 14);
      const value = clamp(amount(0.65 * noise(x, y, cells / 3) + 0.35 * noise(x, y, cells), out), 0, 1);
      if (value) image.data.set([r, g, b, 255 * value], 4 * (y * FINE + x));
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

// What the weather leaves on the ground. Puddles show the sky, and hardly any are where the ball bounces. Snow is swept off the court.
const PUDDLES = { hard: 0.4, clay: 0.26, grass: 0.1 };
function cover_ground(ctx, surface, cover) {
  const lay = (...how) => ctx.drawImage(blots(...how), 0, 0, SIZE, SIZE);
  if (cover === 'wet') {
    ctx.fillStyle = surface === 'clay' ? '#3a12002c' : '#06183026';
    ctx.fillRect(0, 0, SIZE, SIZE);
    const more = (out) => 0.05 * clamp(out / 30, -1.6, 1);
    lay(seeded(5), 48, [206, 224, 240], (noise, out) => Math.min(1, (noise + more(out) - 0.725) * 7) * PUDDLES[surface]);
  } else if (cover === 'snow') {
    lay(seeded(12), 24, [240, 247, 255], (noise, out) => Math.min(0.94, (out - 42) / 26 + (noise - 0.5) * 1.1));
    lay(seeded(13), 30, [236, 245, 255], (noise, out) => Math.min(0.2, (noise - 0.5) * 0.9)); // frost
  }
}

let covered = {};
function covered_picture(surface, lines, cover) {
  if (covered.surface === surface && covered.cover === cover) return covered.canvas;
  const [canvas, ctx] = blank(SIZE * SCALE);
  ctx.drawImage(surface_picture(surface, lines), 0, 0);
  ctx.scale(SCALE, SCALE);
  ctx.imageSmoothingQuality = 'high';
  cover_ground(ctx, surface, cover);
  cut_lines(ctx, lines);
  covered = { surface, cover, canvas };
  return canvas;
}

// climate is { cover, dull }, as in src/match/picture.js.
export function paint_surface(ctx, world, { surface, night }, lines, { cover, dull }) {
  ctx.setTransform(...world);
  ctx.globalAlpha = 1;
  ctx.drawImage(cover ? covered_picture(surface, lines, cover) : surface_picture(surface, lines), -MARGIN, -MARGIN, SIZE, SIZE);
  if (night || dull) return;
  const sun = ctx.createLinearGradient(60, 60, 560, 600);
  sun.addColorStop(0, '#fff3c022');
  sun.addColorStop(0.5, '#fff3c000');
  sun.addColorStop(1, '#0a103024');
  ctx.fillStyle = sun;
  ctx.fillRect(-1000, -700, 2600, 2000);
}

const ball_grads = new WeakMap(), shadow_grads = new WeakMap();

// A felt ball with a seam that turns as it flies. It covers the original's drawing exactly.
export function paint_ball(ctx, world, turn) {
  ctx.save();
  ctx.setTransform(...world);
  ctx.translate(0, -3.6);
  ctx.globalAlpha = 1;
  let felt = ball_grads.get(ctx);
  if (!felt) {
    felt = ctx.createRadialGradient(-1.5, -1.8, 0.2, -0.4, -0.5, 4.8);
    felt.addColorStop(0, '#f4ffd2');
    felt.addColorStop(0.35, '#ccff8a');
    felt.addColorStop(0.75, '#93d24e');
    felt.addColorStop(1, '#4d8424');
    ball_grads.set(ctx, felt);
  }
  ctx.fillStyle = felt;
  ctx.beginPath();
  ctx.arc(0, 0, 4.1, 0, 7);
  ctx.fill();
  ctx.clip();
  ctx.rotate(turn);
  Object.assign(ctx, { strokeStyle: '#ffffffd0', lineWidth: 0.7 });
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * 4.6, 0, 3.4, 0, 7);
    ctx.stroke();
  }
  ctx.restore();
}

// height is from 0 on the ground. The shadow stays right under the ball, and is smaller and paler the higher it is.
export function paint_ball_shadow(ctx, world, height) {
  const far = Math.min(1, Math.max(0, height) / 120);
  const size = 6.2 - 1.6 * far;
  ctx.setTransform(...world);
  ctx.scale(size, size * 0.6);
  let dark = shadow_grads.get(ctx);
  if (!dark) {
    dark = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    dark.addColorStop(0, '#050818ff');
    dark.addColorStop(0.6, '#050818ff');
    dark.addColorStop(1, '#05081800');
    shadow_grads.set(ctx, dark);
  }
  ctx.globalAlpha = (230 - 70 * far) / 255;
  ctx.fillStyle = dark;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.globalAlpha = 1;
}
