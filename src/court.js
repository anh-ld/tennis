// The surface of the court and the ball, lit like the players. Drawing only.
const SCALE = 2, MARGIN = 120, SIZE = 600 + 2 * MARGIN; // the surface is kept in a picture of the stage and a margin around it
const TILE = 256; // the side of the piece of fine grain that repeats
const pictures = {};

function blank(side) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  return [canvas, canvas.getContext('2d')];
}

// A square of random dots, some lighter and some darker than the ground. strength is their highest alpha, from 0 to 255.
function speckle(side, random, [light, dark], strength) {
  const [canvas, ctx] = blank(side);
  const image = ctx.createImageData(side, side);
  for (let i = 0; i < image.data.length; i += 4) {
    const value = random() + random() - 1; // mostly weak, seldom strong
    image.data.set(value > 0 ? light : dark, i);
    image.data[i + 3] = Math.abs(value) * strength;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

// Large soft patches: a few dots blown up, in two goes so that they stay round.
function patches(ctx, cells, ...dots) {
  const [middle, soft] = blank(cells * 8);
  soft.imageSmoothingQuality = ctx.imageSmoothingQuality = 'high';
  soft.drawImage(speckle(cells, ...dots), 0, 0, cells * 8, cells * 8);
  ctx.drawImage(middle, 0, 0, SIZE, SIZE);
}

// For each surface: the light and the dark tone, how strong the finest grain is, the coarser one, and the patches of
// two sizes. Grass has blades too.
const LOOKS = [
  { tones: [[214, 236, 255], [0, 18, 60]], fine: 36, coarse: 16, patch: [22, 18] },
  { tones: [[255, 214, 170], [92, 30, 4]], fine: 74, coarse: 42, patch: [62, 50] },
  { tones: [[226, 255, 120], [10, 62, 0]], fine: 20, coarse: 0, patch: [28, 30], blades: 26000 },
];

function grain({ tones, fine, coarse, blades }, random) {
  const [canvas, ctx] = blank(TILE * SCALE);
  ctx.drawImage(speckle(TILE * SCALE, random, tones, fine), 0, 0);
  if (coarse) ctx.drawImage(speckle(TILE * SCALE / 2, random, tones, coarse), 0, 0, TILE * SCALE, TILE * SCALE);
  if (!blades) return canvas;
  ctx.scale(SCALE, SCALE);
  ctx.lineWidth = 0.55;
  // Layer on layer, the lit ones last.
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
  Object.assign(ctx, { strokeStyle: '#000000d0', lineCap: 'round', lineJoin: 'round' });
  ctx.translate(MARGIN, MARGIN);
  ctx.scale(1 / 20, 1 / 20); // the converted paths count in twentieths
  for (const { d, w } of lines) {
    ctx.lineWidth = w * 20;
    ctx.stroke(new Path2D(d));
  }
}

// Fine grain with soft uneven patches, faint enough for the ball to stand out.
// lines are the painted ones, which stay nearly clean.
function surface_picture(surface, lines) {
  if (pictures[surface]) return pictures[surface];
  let seed = 41;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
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

// The same ground when it is wet or icy. Only the last one is kept.
let tinted = {};
function tinted_picture(surface, lines, tint) {
  if (tinted.surface === surface && tinted.tint === tint) return tinted.canvas;
  const [canvas, ctx] = blank(SIZE * SCALE);
  ctx.drawImage(surface_picture(surface, lines), 0, 0);
  ctx.fillStyle = tint;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(SCALE, SCALE);
  cut_lines(ctx, lines);
  tinted = { surface, tint, canvas };
  return canvas;
}

export function paint_surface(ctx, world, { surface = 0, night }, lines, tint) {
  ctx.setTransform(...world);
  ctx.globalAlpha = 1;
  ctx.drawImage(tint ? tinted_picture(surface, lines, tint) : surface_picture(surface, lines), -MARGIN, -MARGIN, SIZE, SIZE);
  if (night) return;
  // Sunlight from the upper left.
  const sun = ctx.createLinearGradient(60, 60, 560, 600);
  sun.addColorStop(0, '#fff3c022');
  sun.addColorStop(0.5, '#fff3c000');
  sun.addColorStop(1, '#0a103024');
  ctx.fillStyle = sun;
  ctx.fillRect(-1000, -700, 2600, 2000);
}

// A felt ball with a seam that turns as it flies. It covers the original's drawing exactly.
export function paint_ball(ctx, world, turn) {
  ctx.setTransform(...world);
  ctx.translate(0, -3.6);
  ctx.globalAlpha = 1;
  const felt = ctx.createRadialGradient(-1.5, -1.8, 0.2, -0.4, -0.5, 4.8);
  felt.addColorStop(0, '#f4ffd2');
  felt.addColorStop(0.35, '#ccff8a');
  felt.addColorStop(0.75, '#93d24e');
  felt.addColorStop(1, '#4d8424');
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
}

// height is from 0 on the ground. The shadow stays right under the ball, and is smaller and paler the higher it is.
export function paint_ball_shadow(ctx, world, height) {
  const far = Math.min(1, Math.max(0, height) / 120);
  const size = 6.2 - 1.6 * far;
  ctx.setTransform(...world);
  ctx.scale(1, 0.6);
  ctx.globalAlpha = 1;
  const dark = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
  const alpha = Math.round(230 - 70 * far).toString(16);
  dark.addColorStop(0, `#050818${alpha}`);
  dark.addColorStop(0.6, `#050818${alpha}`);
  dark.addColorStop(1, '#05081800');
  ctx.fillStyle = dark;
  ctx.fillRect(-size, -size, 2 * size, 2 * size);
}
