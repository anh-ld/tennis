// Grain of courts and boards.
import { seeded } from "./util.js";
import { NAVY } from "./palette.js";

export function blank(side) {
  const canvas = document.createElement("canvas");

  canvas.width = canvas.height = side;

  return [canvas, canvas.getContext("2d")];
}

// Random light and dark dots. strength: max alpha, 0..255.
export function speckle(side, random, [light, dark], strength) {
  const [canvas, ctx] = blank(side);
  const image = ctx.createImageData(side, side);

  for (let i = 0; i < image.data.length; i += 4) {
    const value = random() + random() - 1; // mostly weak

    image.data.set(value > 0 ? light : dark, i);
    image.data[i + 3] = Math.abs(value) * strength;
  }

  ctx.putImageData(image, 0, 0);

  return canvas;
}

const SIDE = 640,
  SCALE = 2; // repeating tile in pixels, pixels a unit

const TONES = [
  [150, 178, 255],
  [4, 8, 54],
];
let paint = null;

function navy_tile() {
  const random = seeded(29),
    [tile, ctx] = blank(SIDE);

  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, SIDE, SIDE);

  // Soft patches: dots enlarged twice, laid 3 x 3 so edges fit.
  for (const [cells, strength] of [
    [4, 34],
    [14, 30],
  ]) {
    const dots = speckle(cells, random, TONES, strength),
      [middle, soft] = blank(cells * 24);
    const [nine, own] = blank(cells * 3);

    for (let i = 0; i < 9; i++)
      own.drawImage(dots, (i % 3) * cells, Math.floor(i / 3) * cells);
    soft.imageSmoothingQuality = ctx.imageSmoothingQuality = "high";
    soft.drawImage(nine, 0, 0, cells * 24, cells * 24);
    ctx.drawImage(middle, -SIDE, -SIDE, 3 * SIDE, 3 * SIDE);
  }

  ctx.drawImage(speckle(SIDE, random, TONES, 52), 0, 0);
  ctx.drawImage(speckle(SIDE / 2, random, TONES, 26), 0, 0, SIDE, SIDE);

  return tile;
}

// Board fill. unit: canvas size of 1 stage unit.
export function navy(ctx, unit = 1) {
  paint ??= ctx.createPattern(navy_tile(), "repeat");
  paint.setTransform(new DOMMatrix([unit / SCALE, 0, 0, unit / SCALE, 0, 0]));

  return paint;
}
