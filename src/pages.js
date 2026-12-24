// The pictures of the VS card, the newspaper and the trophy room. src/screens.js decides when they show.
import { board, cell, choice, dots, heading, lettering, NIGHT, ORANGE, write, YELLOW } from './boards.js';
import { OUTFITS } from './career.js';
import { EVENTS } from './players.js';

const INK = '#22201c', PAPER = '#f4ecd8';
export const OUTFIT_X = 45, OUTFIT_STEP = 73; // the row of outfits in the trophy room

const start = (ctx, world) => {
  ctx.setTransform(...world);
  ctx.globalAlpha = 1;
};

function wrap(ctx, text, width, look) {
  ctx.font = `${look.size}px ${look.font}`;
  const lines = [''];
  for (const word of text.split(' ')) {
    const longer = `${lines.at(-1)} ${word}`.trim();
    if (lines.at(-1) && ctx.measureText(longer).width > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  }
  return lines;
}

// The title. The menu's buttons lie over the cells.
const NAME = 'TENNIS GAME', NAME_SIZE = 74, NAME_Y = 92;
const HOP = 11; // steps the ball takes from letter to letter
const MENU = [['EXHIBITION', 170, 196, 260, 38], ['TOURNAMENT', 170, 238, 260, 38], ['GRAND SLAM', 170, 280, 260, 38], ['SETTINGS', 170, 322, 128, 32], ['TROPHIES', 302, 322, 128, 32]];

function ball(ctx, x, y, r) {
  ctx.fillStyle = NIGHT;
  ctx.beginPath();
  ctx.arc(x, y, r + 2.5, 0, 7);
  ctx.fill();
  const paint = ctx.createRadialGradient(x - r / 3, y - r / 3, 0, x, y, r);
  paint.addColorStop(0, '#eaffb0');
  paint.addColorStop(1, '#9be03c');
  ctx.fillStyle = paint;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
  Object.assign(ctx, { strokeStyle: '#ffffff', lineWidth: r / 6 });
  ctx.beginPath();
  ctx.arc(x - r * 1.1, y, r, -0.9, 0.9);
  ctx.stroke();
}

function key(ctx, x, y, w, h, label) {
  for (const [color, dy] of [['#8d93b8', 3], ['#ffffff', 0]]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y + dy, w, h, 4);
    ctx.fill();
  }
  if (typeof label === 'string') return write(ctx, label, x + w / 2, y + h / 2 + 4.5, { size: 13, align: 'center', color: NIGHT });
  // An arrow, turned by label quarters from pointing up.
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

// over() is the number of the menu item under the mouse, or -1.
export function title_page(over) {
  let time = -1; // steps so far; the name stands still until the first
  return {
    step() { time++; },
    paint(ctx, world, part = 0) {
      start(ctx, world);
      ctx.font = `${NAME_SIZE}px f9`;
      const left = 300 - ctx.measureText(NAME).width / 2;
      const letters = [...NAME].map((c, i) => {
        const from = left + ctx.measureText(NAME.slice(0, i)).width;
        const x = from + ctx.measureText(c).width / 2;
        return { c, x, y: NAME_Y + ((x - 300) / 100) ** 2 * 1.6 };
      }).filter(({ c }) => c !== ' ');
      // The ball hops to the last letter and back, and a letter gives way where it lands.
      const now = Math.max(0, time) + (time < 0 ? 0 : part), round = 2 * (letters.length - 1);
      const stop = (n) => letters[n % round < letters.length ? n % round : round - (n % round)];
      const hop = Math.floor(now / HOP), way = (now % HOP) / HOP;
      if (time >= 0) {
        for (const [ago, one] of [[way, stop(hop)], [way + 1, stop(hop + round - 1)]]) one.y += 7 * Math.exp(-ago * 4) * Math.cos(ago * 9);
      }
      lettering(ctx, letters, NAME_SIZE, { top: NAME_Y });
      if (time >= 0) {
        const [a, b] = [stop(hop), stop(hop + 1)];
        ball(ctx, a.x + (b.x - a.x) * way, NAME_Y - 62 - 60 * way * (1 - way), 8);
      }

      board(ctx, 160, 186, 280, 178);
      MENU.forEach(([text, x, y, w, h], i) => {
        const lit = over() === i;
        choice(ctx, text, x, y, w, h, lit && YELLOW, h > 32 ? 28 : 19);
        if (lit && h > 32) ball(ctx, x + 22, y + h / 2, 8);
      });

      board(ctx, 70, 530, 460, 52);
      key(ctx, 107, 536, 20, 17, 0);
      for (const [x, turn] of [[84, 3], [107, 2], [130, 1]]) key(ctx, x, 557, 20, 17, turn);
      write(ctx, 'Move and aim', 162, 561, { size: 14.5 });
      key(ctx, 276, 544, 84, 22, 'Space');
      write(ctx, 'Hit', 370, 561, { size: 14.5 });
      write(ctx, 'First to 3 games', 412, 561, { size: 13, color: YELLOW });
    },
  };
}

// The names to pick from. lit is the number of the one under the mouse or shown.
export const names_page = (names, lit) => (ctx, world) => {
  start(ctx, world);
  names.forEach((name, i) => choice(ctx, name, 40 + 170 * (i >> 3), 98 + 30 * (i % 8), 166, 27, lit() === i && YELLOW));
};

// The names of the bracket, you in yellow and your opponent in orange.
export const bracket_page = (names, opponent) => (ctx, world) => {
  start(ctx, world);
  names.forEach((name, i) => choice(ctx, name, i < 8 ? 40 : 446, 137 + 40 * (i % 8), 114, 26, i === 0 ? YELLOW : i === opponent && '#ff9900', 18));
};

// Paper falling over a champion, `time` steps after it began.
const PAPER_COLOURS = ['#ffe000', '#ff7a00', '#ff5fa2', '#46d3ff', '#9be03c', '#ffffff'];
const confetti = (time) => (ctx, world) => {
  start(ctx, world);
  for (let i = 0; i < 210; i++) {
    const chance = (n) => Math.abs(Math.sin(i * n) * 9999) % 1; // the same for a piece all the way down
    const speed = 1.4 + chance(3.7) * 2;
    const y = ((time * speed + chance(7.3) * 700) % 700) - 50;
    if (y > time * speed) continue; // not thrown yet
    ctx.setTransform(...world);
    ctx.translate(chance(5.1) * 1400 - 400 + 14 * Math.sin(time / 14 + i), y);
    ctx.rotate(time / 11 + i);
    ctx.fillStyle = PAPER_COLOURS[i % PAPER_COLOURS.length];
    ctx.fillRect(-5, -3 * Math.cos(time / 6 + i), 10, 6 * Math.cos(time / 6 + i));
  }
};

// The champion's podium. The figure stands on it, and rows are the results shown so far.
export const ending_page = ({ name, title, rows, time, effects }) => (ctx, world, part) => {
  if (effects) confetti(time)(ctx, world, part);
  start(ctx, world);
  lettering(ctx, [{ c: 'Congratulations!', x: 300, y: 82 }], 56);
  ctx.save();
  ctx.translate(400, 128);
  ctx.scale(3.9, 3.9);
  cup(ctx, 0, 0, true);
  ctx.restore();
  board(ctx, 45, 345, 510, 196);
  if (!rows.length) {
    heading(ctx, title, 300, 394, 35);
    cell(ctx, 65, 414, 470, 104);
    dots(ctx, name, 300, 490, { size: 72, align: 'center', width: 440 });
  }
  rows.forEach(([round, won], i) => {
    const result = i < 4 && won; // the last row is the thanks, in one piece
    const y = 354 + i * 36;
    cell(ctx, 55, y, result ? 170 : 490, 33);
    dots(ctx, result ? round : `${round} ${won}`, result ? 65 : 300, y + 24, { size: 22, align: result ? 'left' : 'center', color: result ? ORANGE : YELLOW, width: result ? 150 : 470 });
    if (!result) return;
    cell(ctx, 229, y, 316, 33);
    dots(ctx, result, 387, y + 24, { size: 22, align: 'center', width: 300 });
  });
};

// The score of the game being played, along the bottom of the match.
export function score_strip(ctx, world, text) {
  if (!text) return;
  start(ctx, world);
  ctx.font = '18px f258';
  const width = ctx.measureText(text).width + 16;
  board(ctx, 8, 571, width + 8, 24);
  cell(ctx, 12, 575, width, 16);
  dots(ctx, text, 20, 589, { size: 18 });
}

export const versus_page = ({ round, place, court, players, forms, past, challenge, done }) => (ctx, world) => {
  start(ctx, world);
  heading(ctx, round, 300, 76, 40);
  write(ctx, place, 300, 104, { size: 14.5, align: 'center' });
  // A corner of the court for each to stand on.
  for (const [i, x] of [[0, 160], [1, 440]]) {
    ctx.fillStyle = court.dust;
    ctx.globalAlpha = 0.22;
    ctx.beginPath();
    ctx.ellipse(x, 302, 88, 20, 0, 0, 7);
    ctx.fill();
    ctx.globalAlpha = 1;
    heading(ctx, players[i].name, x, 360, 29);
    write(ctx, players[i].trait.text, x, 382, { size: 12, align: 'center', width: 250 });
  }
  lettering(ctx, [{ c: 'VS', x: 300, y: 240 }], 72);
  board(ctx, 45, 398, 510, 66);
  for (const [text, x, w, value, hot] of [
    ['FORM', 57, 150, forms[0].toUpperCase(), forms[0] === 'Off day'],
    ['WON', 221, 72, past.won], ['LOST', 307, 72, past.lost],
    ['FORM', 393, 150, forms[1].toUpperCase(), forms[1] === 'Off day'],
  ]) {
    write(ctx, text, x + w / 2, 413, { size: 10.5, align: 'center' });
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
  const ink = { color: INK, caps: false, font: 'f2' };
  const rule = (y, h) => {
    ctx.fillStyle = INK;
    ctx.fillRect(68, y, 464, h);
  };
  write(ctx, 'THE DAILY BACKHAND', 300, 72, { ...ink, size: 43, align: 'center', width: 464 });
  rule(82, 2);
  write(ctx, date, 68, 97, { ...ink, size: 13 });
  write(ctx, place, 532, 97, { ...ink, size: 13, align: 'right' });
  rule(103, 1);
  const big = { ...ink, size: 38, align: 'center' };
  const titles = wrap(ctx, headline, 400, big);
  titles.forEach((text, i) => write(ctx, text, 300, (titles.length > 1 ? 138 : 156) + i * 35, { ...big, width: 464 }));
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
    const look = { ...ink, size: i ? 17 : 21 };
    for (const part of wrap(ctx, text, 236, look)) {
      write(ctx, part, 292, y, look);
      y += look.size + 3;
    }
    y += 9;
  }
  if (!news.length) {
    rule(414, 1);
    write(ctx, 'Weather: sunny, with a chance of aces.', 300, 452, { ...ink, size: 18, align: 'center' });
    return;
  }
  board(ctx, 68, 412, 464, 84);
  cell(ctx, 78, 420, 444, 68);
  const shown = news.slice(0, 3);
  shown.forEach((text, i) => dots(ctx, text.toUpperCase(), 300, 459 - (shown.length - 1) * 10.5 + i * 21, { size: 17, align: 'center', width: 430 }));
};

function cup(ctx, x, y, won) {
  const [light, mid, dark] = won ? ['#fff0a0', '#ffc933', '#b87f10'] : ['#4a5cb8', '#2c3a8c', '#1d2768'];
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
  heading(ctx, 'TROPHIES', 300, 68, 40);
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
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.roundRect(x, 406, OUTFIT_STEP - 7, 58, 6);
    ctx.fill();
    if (worn || over === i) {
      Object.assign(ctx, { strokeStyle: worn ? YELLOW : '#ffffff', lineWidth: 2 });
      ctx.stroke();
    }
    shirt(ctx, x + 33, 428, outfit, ready);
    write(ctx, name, x + 33, 458, { size: 11, align: 'center', color: ready ? '#ffffff' : '#8a8a8a' });
  });
  const one = OUTFITS[over];
  const text = !one ? 'Click an outfit to play in it' : one.open(career) ? (one.id === 'own' ? one.need : `${one.name}: yours`) : `${one.name}: ${one.need}`;
  write(ctx, text, 300, 484, { size: 13.5, align: 'center', color: '#ff9900' });
};
