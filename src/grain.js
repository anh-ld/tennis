// The fine uneven grain of the courts, and of the boards in front of them.
import { seeded } from "./util.js";
import { NAVY } from "./palette.js";

export function blank(side) {
  const canvas = document.createElement("canvas");

  canvas.width = canvas.height = side;

  return [canvas, canvas.getContext("2d")];
}

// A square of random dots, some lighter and some darker than the ground. strength is their highest alpha, from 0 to 255.
export function speckle(side, random, [light, dark], strength) {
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

const SIDE = 640,
  SCALE = 2; // the piece of a board that repeats, in pixels, and how many of them a unit has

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

  // Soft patches: a few dots enlarged in two steps. They lie three by three, so that the edges fit.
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

// What boards are filled with. unit is how much of the canvas's own space one unit of the stage is.
export function navy(ctx, unit = 1) {
  paint ??= ctx.createPattern(navy_tile(), "repeat");
  paint.setTransform(new DOMMatrix([unit / SCALE, 0, 0, unit / SCALE, 0, 0]));

  return paint;
}
