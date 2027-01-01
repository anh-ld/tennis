// Text, boards and plain shapes, as every picture of the game uses them.
import { navy } from "./grain.js";

export const LABEL = "f1",
  DOTS = "f258"; // fonts of game.json
const SHADED = 14; // labels from this size up have a shadow

export const YELLOW = "#ffff00",
  AMBER = "#ff9900",
  ORANGE = "#ff6600",
  NIGHT = "#0c1240";
// Colors from the top of the letters to the bottom. cold is for a lost match, and flash for the blinking text of a won one.
const LETTERS = {
  true: [
    [0, "#fff27a"],
    [0.5, "#ffe000"],
    [0.52, "#ffb400"],
    [1, "#ff7a00"],
  ],
  flash: [
    [0, "#ffffff"],
    [1, "#fff27a"],
  ],
  cold: [
    [0, "#ffffff"],
    [0.5, "#c9dcff"],
    [0.52, "#8fb0f0"],
    [1, "#5a78cc"],
  ],
};

export const start = (ctx, world) => {
  ctx.setTransform(...world);
  ctx.globalAlpha = 1;
};

export function board(ctx, x, y, w, h) {
  const box = (dx) => {
    ctx.beginPath();
    ctx.roundRect(x + dx, y + dx, w, h, 8);
  };

  ctx.fillStyle = "#00000080";
  box(4);
  ctx.fill();
  ctx.fillStyle = navy(ctx);
  box(0);
  ctx.fill();
  Object.assign(ctx, { strokeStyle: "#ffffff", lineWidth: 2 });
  ctx.stroke();
}

export function cell(ctx, x, y, w, h, color = "#000000") {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

// Text in capitals, and no wider than `width`, if given.
export function write(
  ctx,
  text,
  x,
  y,
  { size = 12, color = "#ffffff", align = "left", font = LABEL, width } = {},
) {
  ctx.font = `${size}px ${font}`;
  ctx.textAlign = align;
  text = String(text).toUpperCase();

  if (font === LABEL && size >= SHADED) {
    ctx.fillStyle = NIGHT;
    ctx.fillText(text, x, y + size * 0.1, width);
  }

  ctx.fillStyle = color;
  ctx.fillText(text, x, y, width);
}

export const dots = (ctx, text, x, y, look) =>
  write(ctx, text, x, y, { color: YELLOW, font: DOTS, ...look });

// A cell with a name in it. lit fills it with that color.
export function choice(ctx, text, x, y, w, h, lit, size = h * 0.74) {
  cell(ctx, x, y, w, h, lit || undefined);
  dots(ctx, text, x + w / 2, y + h / 2 + size * 0.32, {
    size,
    align: "center",
    color: lit ? "#000000" : YELLOW,
    width: w - 8,
  });
}

function sunrise(ctx, y, size, kind = true) {
  const paint = ctx.createLinearGradient(0, y - size * 0.7, 0, y + size * 0.1);

  for (const [at, color] of LETTERS[kind]) paint.addColorStop(at, color);

  return paint;
}

// The logo's letters. parts are { c, x, y } with the baseline y, painted as one, so that no outline covers a neighbour.
export function lettering(
  ctx,
  parts,
  size,
  { align = "center", kind = true, top = parts[0].y } = {},
) {
  Object.assign(ctx, {
    font: `${size}px ${LABEL}`,
    textAlign: align,
    lineJoin: "round",
  });

  const draw = (method, dy = 0) => {
    for (const { c, x, y } of parts) ctx[method](c.toUpperCase(), x, y + dy);
  };

  Object.assign(ctx, { strokeStyle: "#ffffff", lineWidth: size * 0.27 });
  draw("strokeText", size * 0.03);
  Object.assign(ctx, { strokeStyle: NIGHT, lineWidth: size * 0.176 });
  draw("strokeText", size * 0.054);
  draw("strokeText");
  ctx.fillStyle = sunrise(ctx, top, size, kind);
  draw("fillText");
}

// A key of the keyboard. label is its name, or an arrow that points up, turned clockwise by `label` quarter turns.
export function key(ctx, x, y, w, h, label, color = "#ffffff") {
  for (const [paint, dy] of [
    ["#8d93b8", 3],
    [color, 0],
  ]) {
    ctx.fillStyle = paint;
    ctx.beginPath();
    ctx.roundRect(x, y + dy, w, h, 4);
    ctx.fill();
  }

  if (typeof label === "string")
    return write(ctx, label, x + w / 2, y + h / 2 + 4.5, {
      size: 13,
      align: "center",
      color: NIGHT,
    });
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate((label * Math.PI) / 2);
  ctx.fillStyle = NIGHT;
  ctx.beginPath();
  ctx.moveTo(0, -4.5);
  ctx.lineTo(5, 3.5);
  ctx.lineTo(-5, 3.5);
  ctx.fill();
  ctx.restore();
}

// The logo's colors without its outlines. A board is plain enough for the text to stand out without them.
export function heading(ctx, text, x, y, size, align = "center") {
  write(ctx, text, x, y, { size, align, color: sunrise(ctx, y, size) });
}

export function blob(ctx, color, ...points) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const point of points) ctx.lineTo(...point);
  ctx.fill();
}

export function line(ctx, color, width, ...points) {
  Object.assign(ctx, {
    strokeStyle: color,
    lineWidth: width,
    lineCap: "round",
    lineJoin: "round",
  });
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.stroke();
}

export function disc(ctx, color, x, y, r) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
}
