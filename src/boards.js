const LABEL = 'f1', DOTS = 'f258', LOGO = LABEL;
export const NAVY = ['#2b3fa8', '#121a55'];
const SHADED = 14; // labels from this size up have a shadow
export const YELLOW = '#ffff00', ORANGE = '#ff6600', NIGHT = '#0c1240';
// Colours from the top of the letters to the bottom. cold is for a lost match, and flash for the blinking text of a won one.
const LETTERS = {
  true: [[0, '#fff27a'], [0.5, '#ffe000'], [0.52, '#ffb400'], [1, '#ff7a00']],
  flash: [[0, '#ffffff'], [1, '#fff27a']],
  cold: [[0, '#ffffff'], [0.5, '#c9dcff'], [0.52, '#8fb0f0'], [1, '#5a78cc']],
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
  ctx.fillStyle = '#00000080';
  box(4);
  ctx.fill();
  const paint = ctx.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, w * 0.6);
  NAVY.forEach((color, i) => paint.addColorStop(i, color));
  ctx.fillStyle = paint;
  box(0);
  ctx.fill();
  Object.assign(ctx, { strokeStyle: '#ffffff', lineWidth: 2 });
  ctx.stroke();
}

export function cell(ctx, x, y, w, h, color = '#000000') {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

// Text in capitals, and no wider than `width`, if given.
export function write(ctx, text, x, y, { size = 12, color = '#ffffff', align = 'left', font = LABEL, width } = {}) {
  ctx.font = `${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  text = String(text).toUpperCase();
  if (font === LABEL && size >= SHADED && typeof ctx.fillStyle === 'string' && color !== NIGHT) {
    ctx.fillStyle = NIGHT;
    ctx.fillText(text, x, y + size * 0.1, width);
    ctx.fillStyle = color;
  }
  ctx.fillText(text, x, y, width);
}
export const dots = (ctx, text, x, y, look) => write(ctx, text, x, y, { color: YELLOW, font: DOTS, ...look });

// A cell with a name in it. lit fills it with that colour.
export function choice(ctx, text, x, y, w, h, lit, size = h * 0.74) {
  cell(ctx, x, y, w, h, lit || undefined);
  dots(ctx, text, x + w / 2, y + h / 2 + size * 0.32, { size, align: 'center', color: lit ? '#000000' : YELLOW, width: w - 8 });
}

function sunrise(ctx, y, size, kind = true) {
  const paint = ctx.createLinearGradient(0, y - size * 0.7, 0, y + size * 0.1);
  for (const [at, color] of LETTERS[kind]) paint.addColorStop(at, color);
  return paint;
}

// The logo's letters. parts are { c, x, y } with the baseline y, painted as one, so that no outline covers a neighbour.
export function lettering(ctx, parts, size, { align = 'center', kind = true, top = parts[0].y } = {}) {
  Object.assign(ctx, { font: `${size}px ${LOGO}`, textAlign: align, lineJoin: 'round' });
  const draw = (method, dy = 0) => { for (const { c, x, y } of parts) ctx[method](c.toUpperCase(), x, y + dy); };
  Object.assign(ctx, { strokeStyle: '#ffffff', lineWidth: size * 0.27 });
  draw('strokeText', size * 0.03);
  Object.assign(ctx, { strokeStyle: NIGHT, lineWidth: size * 0.176 });
  draw('strokeText', size * 0.054);
  draw('strokeText');
  ctx.fillStyle = sunrise(ctx, top, size, kind);
  draw('fillText');
}
// The logo's colours without its outlines. A board is plain enough for the text to stand out without them.
export function heading(ctx, text, x, y, size, align = 'center') {
  write(ctx, text, x, y + size * 0.1, { size, align, color: NIGHT });
  write(ctx, text, x, y, { size, align, color: sunrise(ctx, y, size) });
}

// The score at the top of the match: the server's name, games and points, then the receiver's points, games and name.
// turn goes from 0 to 1 while the board flips over.
export function score_strip(ctx, world, score, turn = 1) {
  if (!score) return;
  const { names, games, points } = score;
  start(ctx, world);
  ctx.font = `18px ${DOTS}`;
  const wide = (text, most) => Math.min(most, ctx.measureText(text.toUpperCase()).width);
  const [left, right] = names.map((name) => wide(name, 92)); // so that it stays clear of the boards on both sides
  const middle = wide(points, 84), GAME = 18, GAP = 7;
  const width = left + right + middle + 2 * GAME + 6 * GAP;
  board(ctx, 316 - width / 2, 10, width + 8, 24);
  cell(ctx, 320 - width / 2, 14, width, 16);
  ctx.translate(320 - width / 2, 22);
  ctx.scale(1, Math.max(0.05, Math.abs(1 - 2 * Math.min(1, turn))));
  let x = GAP;
  const text = (it, w) => {
    dots(ctx, it, x, 6, { size: 18, width: w });
    x += w + GAP;
  };
  const won = (count) => {
    choice(ctx, count, x, -8, GAME, 16, YELLOW, 18);
    x += GAME + GAP;
  };
  text(names[0], left);
  won(games[0]);
  text(points, middle);
  won(games[1]);
  text(names[1], right);
}

export function serve_strip(ctx, world, speed, rally) {
  start(ctx, world);
  board(ctx, 10, 10, 126, 24);
  cell(ctx, 14, 14, 118, 16);
  dots(ctx, speed || '-', 32, 28, { size: 18, align: 'center' });
  write(ctx, 'km/h', 51, 25, { size: 8 });
  write(ctx, 'Rally', 107, 25, { size: 8, align: 'right' });
  dots(ctx, rally || '-', 120, 28, { size: 18, align: 'center', width: 20 });
}
