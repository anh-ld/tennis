// The pictures of the VS card, the newspaper and the trophy room. src/screens.js decides when they show.
import { board, cell, choice, dots, heading, lettering, NIGHT, ORANGE, write, YELLOW } from './boards.js';
import { OUTFITS } from './career.js';
import { path_of } from './draw.js';
import { paint_hero } from './hero.js';
import { EVENTS } from './players.js';
import { pose_at } from './poses.js';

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
const MENU = [['QUICK MATCH', 170, 196, 260, 38], ['EXHIBITION', 170, 238, 260, 38], ['TOURNAMENT', 170, 280, 260, 38], ['GRAND SLAM', 170, 322, 260, 38], ['SETTINGS', 170, 364, 128, 32], ['TROPHIES', 302, 364, 128, 32]];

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
      ctx.font = `${NAME_SIZE}px f1`;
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

      board(ctx, 160, 186, 280, 220);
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

// A round step for a player to stand on, with the surface of the court on top, lit like the players.
function podium(ctx, x, y, r, high, court) {
  const flat = r * 0.24;
  const top = (grow = 0) => {
    ctx.beginPath();
    ctx.ellipse(x, y, r + grow, flat + grow * 0.5, 0, 0, 7);
    ctx.fill();
  };
  ctx.fillStyle = '#0a103060';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.16, y + high + 3, r * 1.08, flat * 1.1, 0, 0, 7);
  ctx.fill();
  const side = ctx.createLinearGradient(x - r, 0, x + r, 0);
  for (const [at, color] of [[0, '#8fa3d8'], [0.25, '#ffffff'], [0.6, '#b4c0e4'], [1, '#4a5a9a']]) side.addColorStop(at, color);
  ctx.fillStyle = side;
  ctx.beginPath();
  ctx.ellipse(x, y + high, r, flat, 0, 0, Math.PI);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  top();
  const [light, dark] = court.ground ? [court.ground['#78bf00'], court.ground['#5f9700']] : ['#78bf00', '#5f9700'];
  const floor = ctx.createRadialGradient(x - r * 0.3, y - flat * 0.3, 0, x, y, r);
  floor.addColorStop(0, light);
  floor.addColorStop(1, dark);
  ctx.fillStyle = floor;
  top(-3);
  // The player's shadow.
  ctx.fillStyle = '#0a103050';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.26, y - flat * 0.1, r * 0.5, flat * 0.42, -0.12, 0, 7);
  ctx.fill();
}

const lit_up = (age, turn) => age >= 6 + turn;
// The names to pick from. lit is the number of the one under the mouse or shown.
// figure() is the player on the podium and since when, in steps. age() is how long the page is open: the names light up in turn.
export const names_page = (names, court, lit, figure, age) => (ctx, world, part = 0) => {
  start(ctx, world);
  podium(ctx, 478, 300, 62, 12, court);
  const { player, time } = figure();
  // They land on it with a small hop.
  if (player) paint_hero(ctx, 482, 304 - 26 * Math.max(0, Math.sin(Math.min(1, (time + part) / 9) * Math.PI)), 165, player, { time: time + part });
  names.forEach((name, i) => choice(ctx, lit_up(age(), i % 8 + 4 * (i >> 3)) ? name : '', 40 + 170 * (i >> 3), 98 + 30 * (i % 8), 166, 27, lit() === i && YELLOW));
};

// The names of the bracket, you in yellow and your opponent in orange. Winners go on along the lines, and losers grow dim.
export const bracket_page = (names, opponent, age, rounds) => (ctx, world) => {
  start(ctx, world);
  const lost = new Set(rounds.flat().map(({ lose }) => lose));
  rounds.forEach((results, round) => results.forEach(({ win, low }) => {
    if (!lit_up(age(), 8 + 4 * round)) return;
    const points = path_of(win, round + 1);
    Object.assign(ctx, { strokeStyle: '#ffd23c', lineWidth: 3, lineJoin: 'round' });
    ctx.beginPath();
    points.slice(2 * round + (round ? 1 : 0)).forEach(([x, y], i) => ctx[i ? 'lineTo' : 'moveTo'](x, y));
    ctx.stroke();
    const [[x1, y], [x2]] = points.slice(-2);
    if (round < 2) write(ctx, `3-${low}`, (x1 + x2) / 2, y - 5, { size: 11, align: 'center' });
  }));
  names.forEach((name, i) => {
    ctx.globalAlpha = lost.has(i) ? 0.4 : 1;
    choice(ctx, lit_up(age(), (i % 8) * 1.5) ? name : '', i < 8 ? 40 : 446, 137 + 40 * (i % 8), 114, 26, i === 0 ? YELLOW : i === opponent && '#ff9900', 18);
  });
  ctx.globalAlpha = 1;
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
export const ending_page = ({ name, title, rows, time, effects, court, champion }) => (ctx, world, part = 0) => {
  if (effects) confetti(time)(ctx, world, part);
  start(ctx, world);
  lettering(ctx, [{ c: 'Congratulations!', x: 300, y: 82 }], 56);
  podium(ctx, 184, 312, 104, 26, court);
  paint_hero(ctx, 180, 320, 148, champion, { time: time + part, pose: pose_at('win', 1, time + part) });
  ctx.save();
  ctx.translate(400, 128);
  ctx.scale(3.9, 3.9);
  cup(ctx, 0, 0, true, effects ? time + part : undefined);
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

// The score of the game being played, at the top of the match, from `left` on.
// turn goes from 0 to 1 while the text flips over.
export function score_strip(ctx, world, text, turn = 1) {
  if (!text) return;
  start(ctx, world);
  ctx.font = '18px f258';
  const width = Math.min(290, ctx.measureText(text).width + 16); // it stays clear of the boards on both sides
  board(ctx, 316 - width / 2, 10, width + 8, 24);
  cell(ctx, 320 - width / 2, 14, width, 16);
  ctx.translate(320, 22);
  ctx.scale(1, Math.max(0.05, Math.abs(1 - 2 * Math.min(1, turn))));
  dots(ctx, text, 0, 6, { size: 18, align: 'center', width: width - 10 });
}

// The last serve's speed and the shots in the rally, in the same row.
export function serve_strip(ctx, world, speed, rally) {
  start(ctx, world);
  board(ctx, 10, 10, 126, 24);
  cell(ctx, 14, 14, 118, 16);
  dots(ctx, speed || '-', 32, 28, { size: 18, align: 'center' });
  write(ctx, 'km/h', 51, 25, { size: 8 });
  write(ctx, 'Rally', 107, 25, { size: 8, align: 'right' });
  dots(ctx, rally || '-', 120, 28, { size: 18, align: 'center', width: 20 });
}

const SLAM = 17; // the step at which VS lands
export const versus_page = ({ round, place, court, players, forms, past, challenge, done, tip, level, time, effects }) => (ctx, world, part = 0) => {
  start(ctx, world);
  // The players walk in from the sides, and VS slams down between them.
  const now = effects ? time() + part : Infinity;
  const hit = now - SLAM;
  if (hit >= 0 && hit < 9) ctx.translate(Math.sin(hit * 2.6) * (9 - hit) * 0.7, Math.cos(hit * 3.1) * (9 - hit) * 0.7);
  heading(ctx, round, 300, 76, 40);
  write(ctx, place, 300, 104, { size: 14.5, align: 'center' });
  for (const [i, x] of [[0, 160], [1, 440]]) {
    podium(ctx, x, 303, 84, 9, court);
    const away = Math.max(0, 1 - Math.max(0, now - 4) / 8) ** 2 * 330;
    paint_hero(ctx, x + (i ? away : -away), 308, 160, players[i], { time: time() + part + i * 40, yaw: i ? -0.3 : 0.3 });
    heading(ctx, players[i].name, x, 360, 29);
    write(ctx, players[i].trait.text, x, 382, { size: 12, align: 'center', width: 250 });
  }
  if (now > SLAM - 5) {
    ctx.save();
    const near = 1 + 4 * Math.max(0, (SLAM - now) / 5) ** 2;
    ctx.globalAlpha = Math.min(1, 1.6 / near);
    ctx.translate(300, 215);
    ctx.scale(near, near);
    lettering(ctx, [{ c: 'VS', x: 0, y: 25 }], 72);
    dots(ctx, level.toUpperCase(), 0, 58, { size: 20, align: 'center' });
    ctx.restore();
  }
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
  if (tip) write(ctx, tip, 300, 484, { size: 13.5, align: 'center', color: YELLOW, width: 510 });
  if (challenge) write(ctx, `Challenge of the day: ${challenge}${done ? ' (done)' : ''}`, 300, 503, { size: 11.5, align: 'center', width: 520 });
};

// The season that waits: who, where, and the cups so far. over() is 0 on Continue and 1 on New season.
export const resume_page = ({ season, player, round, court, time, over }) => (ctx, world, part = 0) => {
  start(ctx, world);
  heading(ctx, 'YOUR SEASON', 300, 78, 40);
  podium(ctx, 165, 290, 78, 12, court);
  paint_hero(ctx, 165, 295, 158, player, { time: time() + part, yaw: 0.25 });
  heading(ctx, player.name, 405, 142, 32);
  write(ctx, `${EVENTS[season.event].name} - ${round}`, 405, 170, { size: 16, align: 'center' });
  EVENTS.forEach(({ name }, i) => {
    const x = 306 + i * 66;
    cup(ctx, x, 200, season.titles.includes(i), time() + part + 150 - i * 14);
    write(ctx, name, x, 274, { size: 10.5, align: 'center', color: i === season.event ? YELLOW : '#ffffff' });
  });
  ['CONTINUE', 'NEW SEASON'].forEach((text, i) => choice(ctx, text, 110, 340 + i * 70, 380, 46, over() === i && YELLOW, 32));
};

export const news_page = ({ others, quote, headline, lead, lines, news, date, place, court, winner, again, level, weather }) => (ctx, world) => {
  start(ctx, world);
  if (level) write(ctx, `Next: level ${level}`, 212, 552, { size: 17, align: 'right' });
  if (again) write(ctx, 'Play again', 388, 552, { size: 17 });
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
  ctx.save();
  ctx.beginPath();
  ctx.rect(68, 186, 208, 214);
  ctx.clip();
  paint_hero(ctx, 166, 424, 150, winner, { time: 8, pose: pose_at('win', 1, 8) });
  ctx.restore();
  Object.assign(ctx, { strokeStyle: INK, lineWidth: 2 });
  ctx.strokeRect(68, 186, 208, 214);
  let y = 202;
  for (const [i, text] of [lead, ...lines.slice(0, quote ? -1 : undefined), ...(quote ? [quote] : [])].entries()) {
    const look = { ...ink, size: i ? 17 : 21 };
    for (const part of wrap(ctx, text, 236, look)) {
      write(ctx, part, 292, y, look);
      y += look.size + 3;
    }
    y += 9;
  }
  if (!news.length) {
    rule(414, 1);
    if (others?.length) {
      write(ctx, 'ELSEWHERE', 300, 434, { ...ink, size: 17, align: 'center' });
      others.slice(0, 3).forEach((text, i) => write(ctx, text, 300, 455 + i * 19, { ...ink, size: 16, align: 'center' }));
      return;
    }
    write(ctx, `Weather: ${weather}.`, 300, 452, { ...ink, size: 18, align: 'center' });
    return;
  }
  board(ctx, 68, 412, 464, 84);
  cell(ctx, 78, 420, 444, 68);
  const shown = news.slice(0, 3);
  shown.forEach((text, i) => dots(ctx, text.toUpperCase(), 300, 459 - (shown.length - 1) * 10.5 + i * 21, { size: 17, align: 'center', width: 430 }));
};

// A cup of polished gold, or of dull blue until it is won.
// A band of light passes over it every so often if time, in steps, is given.
function cup(ctx, x, y, won, time) {
  const metal = (from, to) => {
    const paint = ctx.createLinearGradient(x + from, 0, x + to, 0);
    const tones = won ? ['#b8730a', '#ffd84a', '#fffbe0', '#ffcf3a', '#c98412', '#8a5206', '#e8a92c'] : ['#4a5a9a', '#8d9dd6', '#ccd6f8', '#8696d2', '#5c6cae', '#3c4a88', '#7383c2'];
    [0, 0.16, 0.28, 0.42, 0.68, 0.88, 1].forEach((at, i) => paint.addColorStop(at, tones[i]));
    return paint;
  };
  const shape = (paint, draw) => {
    ctx.fillStyle = paint;
    ctx.beginPath();
    draw();
    ctx.fill();
  };
  for (const side of [-1, 1]) {
    const at = side * 22;
    for (const [paint, wide] of [[won ? '#8a5206' : '#182058', 4.6], [metal(at - 11, at + 11), 3.4]]) {
      Object.assign(ctx, { strokeStyle: paint, lineWidth: wide });
      ctx.beginPath();
      ctx.ellipse(x + at, y + 13, 9, 10.5, 0, 0, 7);
      ctx.stroke();
    }
  }
  shape(metal(-22, 22), () => {
    ctx.moveTo(x - 22, y);
    ctx.lineTo(x + 22, y);
    ctx.bezierCurveTo(x + 21, y + 24, x + 13, y + 34, x + 3.5, y + 38);
    ctx.lineTo(x - 3.5, y + 38);
    ctx.bezierCurveTo(x - 13, y + 34, x - 21, y + 24, x - 22, y);
  });
  // Round at the bottom, so darker there.
  const under = ctx.createLinearGradient(0, y + 12, 0, y + 38);
  under.addColorStop(0, '#3a1a0000');
  under.addColorStop(1, won ? '#5a2a0099' : '#0a104099');
  shape(under, () => {
    ctx.moveTo(x - 21, y + 12);
    ctx.lineTo(x + 21, y + 12);
    ctx.bezierCurveTo(x + 18, y + 28, x + 12, y + 34, x + 3.5, y + 38);
    ctx.lineTo(x - 3.5, y + 38);
    ctx.bezierCurveTo(x - 12, y + 34, x - 18, y + 28, x - 21, y + 12);
  });
  shape(metal(-3.5, 3.5), () => ctx.rect(x - 3.5, y + 37, 7, 9));
  shape(metal(-6, 6), () => ctx.ellipse(x, y + 41, 6, 2.2, 0, 0, 7));
  shape(metal(-13, 13), () => {
    ctx.moveTo(x - 5, y + 45);
    ctx.lineTo(x + 5, y + 45);
    ctx.quadraticCurveTo(x + 8, y + 49, x + 14, y + 50);
    ctx.lineTo(x - 14, y + 50);
    ctx.quadraticCurveTo(x - 8, y + 49, x - 5, y + 45);
  });
  const wood = ctx.createLinearGradient(x - 16, 0, x + 16, 0);
  for (const [at, color] of won ? [[0, '#3a2012'], [0.3, '#9a6238'], [1, '#26130a']] : [[0, '#10184a'], [0.3, '#2f3d90'], [1, '#0c1240']]) wood.addColorStop(at, color);
  shape(wood, () => ctx.roundRect(x - 16, y + 49.5, 32, 7, 1.6));
  // The mouth: a rim, and the inside in shade.
  shape(metal(-24, 24), () => ctx.ellipse(x, y, 24, 5, 0, 0, 7));
  shape(won ? '#7a4a06' : '#141c52', () => ctx.ellipse(x, y - 0.3, 20.5, 3.4, 0, 0, 7));
  if (!won) return;
  if (time !== undefined) {
    const at = x - 60 + ((time * 1.7) % 190);
    const band = ctx.createLinearGradient(at, y, at + 16, y + 8);
    [['#ffffff00', 0], ['#ffffffd0', 0.5], ['#ffffff00', 1]].forEach(([color, stop]) => band.addColorStop(stop, color));
    shape(band, () => {
      ctx.moveTo(x - 22, y);
      ctx.lineTo(x + 22, y);
      ctx.bezierCurveTo(x + 21, y + 24, x + 13, y + 34, x + 3.5, y + 38);
      ctx.lineTo(x - 3.5, y + 38);
      ctx.bezierCurveTo(x - 13, y + 34, x - 21, y + 24, x - 22, y);
    });
  }
  // A star of light, which twinkles.
  const star = time === undefined ? 1 : 0.75 + 0.45 * Math.sin(time / 9);
  shape('#ffffffe6', () => {
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 1 : 5.5 * star, turn = (i * Math.PI) / 4;
      ctx.lineTo(x - 11 + r * Math.cos(turn), y + 9 + r * Math.sin(turn));
    }
  });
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
export const trophies_page = ({ career, challenge, done, over, time }) => (ctx, world) => {
  start(ctx, world);
  heading(ctx, 'TROPHIES', 300, 68, 40);
  EVENTS.forEach(({ name }, i) => {
    const x = 105 + i * 130;
    cup(ctx, x, 90, career.titles[i] > 0, time === undefined ? time : time + 150 - i * 14);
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
