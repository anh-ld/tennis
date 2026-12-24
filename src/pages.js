// The pictures of the VS card, the newspaper and the trophy room. src/screens.js decides when they show.
import { board, cell, dots, ORANGE, write, YELLOW } from './boards.js';
import { OUTFITS } from './career.js';
import { EVENTS } from './players.js';

const INK = '#22201c', PAPER = '#f4ecd8';
export const OUTFIT_X = 45, OUTFIT_STEP = 73; // the row of outfits in the trophy room

const start = (ctx, world) => {
  ctx.setTransform(...world);
  ctx.globalAlpha = 1;
};

function wrap(ctx, text, width, look) {
  ctx.font = `${look.size}px ${look.font ?? 'f9'}`;
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (lines.at(-1) && ctx.measureText(longer).width > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}

export const versus_page = ({ round, place, court, players, forms, past, challenge, done }) => (ctx, world) => {
  start(ctx, world);
  write(ctx, round, 300, 74, { size: 32, align: 'center' });
  write(ctx, place, 300, 98, { size: 15, align: 'center' });
  // A corner of the court for each to stand on.
  for (const [i, x] of [[0, 160], [1, 440]]) {
    ctx.fillStyle = court.dust;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.ellipse(x, 302, 88, 20, 0, 0, 7);
    ctx.fill();
    ctx.globalAlpha = 1;
    write(ctx, players[i].name, x, 362, { size: 24, align: 'center', color: i ? '#ffffff' : '#ff9900' });
    write(ctx, players[i].trait.text, x, 382, { size: 12, align: 'center', width: 250 });
  }
  write(ctx, 'VS', 300, 238, { size: 58, align: 'center', color: '#ff9900' });
  board(ctx, 45, 398, 510, 66, court);
  for (const [text, x, w, value, hot] of [
    ['FORM', 57, 150, forms[0].toUpperCase(), forms[0] === 'Off day'],
    ['WON', 221, 72, past.won], ['LOST', 307, 72, past.lost],
    ['FORM', 393, 150, forms[1].toUpperCase(), forms[1] === 'Off day'],
  ]) {
    write(ctx, text, x + w / 2, 413, { size: 10, align: 'center' });
    cell(ctx, x, 419, w, 34);
    dots(ctx, value, x + w / 2, 443, { size: 21, align: 'center', color: hot ? ORANGE : YELLOW, width: w - 8 });
  }
  write(ctx, `Challenge of the day: ${challenge}${done ? ' (done)' : ''}`, 300, 488, { size: 13, align: 'center', width: 520 });
};

export const news_page = ({ headline, lead, lines, news, date, place, court }) => (ctx, world) => {
  start(ctx, world);
  ctx.fillStyle = '#00000066';
  ctx.fillRect(56, 36, 500, 478);
  ctx.fillStyle = PAPER;
  ctx.fillRect(50, 30, 500, 478);
  const ink = { color: INK };
  const rule = (y, h) => {
    ctx.fillStyle = INK;
    ctx.fillRect(68, y, 464, h);
  };
  write(ctx, 'THE DAILY BACKHAND', 300, 72, { ...ink, size: 36, align: 'center', width: 464 });
  rule(82, 2);
  write(ctx, date, 68, 97, { ...ink, size: 11 });
  write(ctx, place, 532, 97, { ...ink, size: 11, align: 'right' });
  rule(103, 1);
  const big = { ...ink, size: 31, align: 'center' };
  const titles = wrap(ctx, headline, 464, big);
  titles.forEach((text, i) => write(ctx, text, 300, (titles.length > 1 ? 136 : 152) + i * 33, { ...big, width: 464 }));
  // The photo: the winner on the court of the match.
  const [ground, line] = [court.ground?.['#78bf00'] ?? '#78bf00', court.ground?.['#5f9700'] ?? '#5f9700'];
  ctx.fillStyle = line;
  ctx.fillRect(68, 186, 208, 214);
  ctx.fillStyle = ground;
  ctx.fillRect(68, 296, 208, 104);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(68, 316, 208, 4);
  Object.assign(ctx, { strokeStyle: INK, lineWidth: 2 });
  ctx.strokeRect(68, 186, 208, 214);
  let y = 202;
  for (const [i, text] of [lead, ...lines].entries()) {
    const look = { ...ink, size: i ? 14 : 17 };
    for (const part of wrap(ctx, text, 236, look)) {
      write(ctx, part, 292, y, look);
      y += look.size + 5;
    }
    y += 9;
  }
  if (!news.length) {
    rule(414, 1);
    write(ctx, 'Weather: sunny, with a chance of aces.', 300, 452, { ...ink, size: 15, align: 'center' });
    return;
  }
  board(ctx, 68, 412, 464, 84, court);
  cell(ctx, 78, 420, 444, 68);
  const shown = news.slice(0, 3);
  shown.forEach((text, i) => dots(ctx, text.toUpperCase(), 300, 459 - (shown.length - 1) * 10.5 + i * 21, { size: 17, align: 'center', width: 430 }));
};

function cup(ctx, x, y, won) {
  const [light, mid, dark] = won ? ['#fff0a0', '#ffc933', '#b87f10'] : ['#33343f', '#26262f', '#1b1b22'];
  const shape = (color, draw) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    draw();
    ctx.fill();
  };
  Object.assign(ctx, { strokeStyle: mid, lineWidth: 4 });
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(x + side * 21, y + 14, 9, 11, 0, 0, 7);
    ctx.stroke();
  }
  const bowl = (from, to) => () => {
    ctx.moveTo(x + from, y);
    ctx.lineTo(x + to, y);
    ctx.quadraticCurveTo(x + to, y + 34, x + Math.min(to, 4), y + 38);
    ctx.lineTo(x + Math.max(from, -4), y + 38);
    ctx.quadraticCurveTo(x + from, y + 34, x + from, y);
  };
  shape(mid, bowl(-22, 22));
  shape(dark, bowl(8, 22));
  shape(light, bowl(-17, -10));
  shape(mid, () => ctx.rect(x - 3.5, y + 36, 7, 12));
  shape(dark, () => ctx.roundRect(x - 15, y + 47, 30, 8, 2));
  shape(light, () => ctx.roundRect(x - 24, y - 4, 48, 6, 3));
}

function shirt(ctx, x, y, color, lit) {
  ctx.globalAlpha = lit ? 1 : 0.35;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [i, [dx, dy]] of [[-8, -14], [-4, -11], [4, -11], [8, -14], [19, -6], [14, 3], [10, 0], [10, 16], [-10, 16], [-10, 0], [-14, 3], [-19, -6]].entries()) ctx[i ? 'lineTo' : 'moveTo'](x + dx, y + dy);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}

// over is the number of the outfit under the mouse, or -1.
export const trophies_page = ({ career, challenge, done, over }) => (ctx, world) => {
  start(ctx, world);
  write(ctx, 'Trophies', 300, 66, { size: 36, align: 'center' });
  EVENTS.forEach(({ name }, i) => {
    const x = 105 + i * 130;
    cup(ctx, x, 90, career.titles[i] > 0);
    write(ctx, name, x, 164, { size: 13, align: 'center' });
    write(ctx, career.titles[i] ? `x ${career.titles[i]}` : '-', x, 181, { size: 12, align: 'center', color: '#ff9900' });
  });
  board(ctx, 45, 194, 270, 158);
  const rows = [
    ['Matches won', `${career.won} / ${career.played}`], ['Best winning run', career.best_streak], ['Longest rally', career.longest || '-'],
    ['Fastest serve', career.fastest ? `${career.fastest} KM/H` : '-'], ['Most aces', career.aces], ['Tournaments', career.cups], ['Grand Slams', career.slams],
  ];
  rows.forEach(([text, value], i) => {
    write(ctx, text, 57, 215 + i * 20, { size: 12 });
    cell(ctx, 200, 202 + i * 20, 104, 18);
    dots(ctx, value, 299, 216 + i * 20, { size: 15, align: 'right', width: 94 });
  });
  board(ctx, 325, 194, 230, 158);
  write(ctx, 'RIVALS', 337, 211, { size: 11 });
  write(ctx, 'WON', 484, 211, { size: 11, align: 'center' });
  write(ctx, 'LOST', 527, 211, { size: 11, align: 'center' });
  const rivals = Object.entries(career.rivals).sort(([, a], [, b]) => b.won + b.lost - a.won - a.lost).slice(0, 6);
  for (let i = 0; i < 6; i++) {
    const y = 217 + i * 21;
    const [name = '', { won = '', lost = '' } = {}] = rivals[i] ?? [];
    for (const [x, w] of [[335, 124], [463, 41], [508, 39]]) cell(ctx, x, y, w, 19);
    dots(ctx, name, 341, y + 14, { size: 15, width: 114 });
    dots(ctx, won, 484, y + 14, { size: 15, align: 'center' });
    dots(ctx, lost, 527, y + 14, { size: 15, align: 'center', color: ORANGE });
  }
  board(ctx, 45, 362, 510, 34);
  write(ctx, 'TODAY', 57, 383, { size: 12 });
  cell(ctx, 105, 368, 440, 22);
  dots(ctx, done ? 'DONE! COME BACK TOMORROW' : challenge.toUpperCase(), 325, 384, { size: 15, align: 'center', width: 428 });
  OUTFITS.forEach(({ id, name, outfit = '#ffffff', open }, i) => {
    const x = OUTFIT_X + i * OUTFIT_STEP;
    const ready = open(career), worn = career.outfit === id;
    ctx.fillStyle = worn ? '#ffffff33' : '#00000066';
    ctx.beginPath();
    ctx.roundRect(x, 406, OUTFIT_STEP - 7, 58, 6);
    ctx.fill();
    if (worn || over === i) {
      Object.assign(ctx, { strokeStyle: worn ? '#ff9900' : '#ffffff', lineWidth: 2 });
      ctx.stroke();
    }
    shirt(ctx, x + 33, 428, outfit, ready);
    write(ctx, name, x + 33, 458, { size: 11, align: 'center', color: ready ? '#ffffff' : '#8a8a8a' });
  });
  const one = OUTFITS[over];
  const text = !one ? 'Click an outfit to play in it' : one.open(career) ? (one.id === 'own' ? one.need : `${one.name}: yours`) : `${one.name}: ${one.need}`;
  write(ctx, text, 300, 484, { size: 14, align: 'center', color: '#ff9900' });
};
