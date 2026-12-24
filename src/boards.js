// The scoreboard's look, for everything drawn by code: a coloured board with a white edge, black cells and yellow dots.
const LABEL = 'f9', DOTS = 'f258';
export const YELLOW = '#ffff00', ORANGE = '#ff6600';

// A court's own board colours. Grass keeps the original's green.
export const board_colours = ({ board = {} } = {}) => [board['#018b5a'] ?? '#018b5a', board['#00482f'] ?? '#00482f'];

const box = (ctx, x, y, w, h, r) => {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
};

export function board(ctx, x, y, w, h, court) {
  const [light, dark] = board_colours(court);
  ctx.fillStyle = '#00000080';
  box(ctx, x + 4, y + 4, w, h, 8);
  ctx.fill();
  const paint = ctx.createRadialGradient(x + w / 2, y + h / 2, 0, x + w / 2, y + h / 2, w * 0.6);
  paint.addColorStop(0, light);
  paint.addColorStop(1, dark);
  ctx.fillStyle = paint;
  box(ctx, x, y, w, h, 8);
  ctx.fill();
  Object.assign(ctx, { strokeStyle: '#ffffff', lineWidth: 2 });
  ctx.stroke();
}

export function cell(ctx, x, y, w, h) {
  ctx.fillStyle = '#000000';
  ctx.fillRect(x, y, w, h);
}

// Text no wider than `width`, if given.
export function write(ctx, text, x, y, { size = 12, color = '#ffffff', align = 'left', font = LABEL, width } = {}) {
  ctx.font = `${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(String(text), x, y, width);
}
export const dots = (ctx, text, x, y, look) => write(ctx, text, x, y, { color: YELLOW, font: DOTS, ...look });
