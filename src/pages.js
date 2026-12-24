// The pictures of the screens around a match. src/screens.js decides when they show.
import { board, cell, choice, dots, heading, lettering, NIGHT, ORANGE, start, write, YELLOW } from './boards.js';
import { OUTFITS } from './career.js';
import { path_of } from './draw.js';
import { paint_hero } from './hero.js';
import { EVENTS, turf_of } from './players.js';
import { pose_at } from './poses.js';
import { winner_games } from './rules.js';
import { icon, WEATHER } from './weather.js';

export const SKIES = [null, ...Object.keys(WEATHER)];
const OUTFIT_X = 45;
export const OUTFIT_STEP = 73; // the row of outfits in the trophy room

function wrap(ctx, text, width, size) {
  ctx.font = `${size}px f1`;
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
const MENU = [['QUICK MATCH', 170, 212, 260, 38], ['TOURNAMENT', 170, 254, 260, 38], ['GRAND SLAM', 170, 296, 260, 38], ['SETTINGS', 170, 338, 128, 32], ['TROPHIES', 302, 338, 128, 32]];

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
  // An arrow that points up, turned clockwise by `label` quarter turns.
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

      board(ctx, 160, 202, 280, 178);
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
  const [light, dark] = turf_of(court);
  const floor = ctx.createRadialGradient(x - r * 0.3, y - flat * 0.3, 0, x, y, r);
  floor.addColorStop(0, light);
  floor.addColorStop(1, dark);
  ctx.fillStyle = floor;
  top(-3);
  ctx.fillStyle = '#0a103050';
  ctx.beginPath();
  ctx.ellipse(x + r * 0.26, y - flat * 0.1, r * 0.5, flat * 0.42, -0.12, 0, 7);
  ctx.fill();
}

const lit_up = (age, turn) => age >= 6 + turn;
// The names to pick from. lit is the number of the one under the mouse or shown.
// taken() is the number of the player you picked, while you pick an opponent, or -1.
// figure() is the player on the podium and since when, in steps. age() is how long the page is open: the names light up in turn.
export const names_page = (names, court, lit, figure, age, taken) => (ctx, world, part = 0) => {
  start(ctx, world);
  podium(ctx, 478, 300, 62, 12, court);
  const { player, time } = figure();
  if (player) paint_hero(ctx, 482, 304 - 26 * Math.max(0, Math.sin(Math.min(1, (time + part) / 9) * Math.PI)), 165, player, { time: time + part });
  names.forEach((name, i) => choice(ctx, lit_up(age(), i % 8 + 4 * (i >> 3)) ? name : '', 40 + 170 * (i >> 3), 98 + 30 * (i % 8), 166, 27, taken() === i ? '#ff9900' : lit() === i && YELLOW));
};

// The kinds of weather to choose from for a quick match. null is any weather.
export const SKY_STEP = 75;
export const skies_page = (chosen, over) => (ctx, world) => {
  start(ctx, world);
  board(ctx, 34, 90, 532, 60);
  SKIES.forEach((kind, i) => {
    const x = 39 + i * SKY_STEP, lit = kind === chosen;
    cell(ctx, x, 95, 72, 50, lit ? YELLOW : kind === over ? '#33330a' : undefined);
    if (kind) {
      ctx.save();
      ctx.translate(x + 36, 113);
      if (lit) {
        ctx.fillStyle = NIGHT; // white clouds and snow need a dark ground
        ctx.beginPath();
        ctx.roundRect(-20, -15, 40, 29, 5);
        ctx.fill();
      }
      ctx.scale(0.9, 0.9);
      icon(ctx, kind);
      ctx.restore();
    } else dots(ctx, '?', x + 36, 122, { size: 26, align: 'center', color: lit ? '#000000' : YELLOW });
    dots(ctx, kind ? WEATHER[kind].name : 'Any', x + 36, 141, { size: 14, align: 'center', color: lit ? '#000000' : YELLOW });
  });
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
    if (round < 2) write(ctx, `${winner_games(low)}-${low}`, (x1 + x2) / 2, y - 5, { size: 11, align: 'center' });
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
    if (y > time * speed) continue;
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

const SLAM = 17; // the step at which VS lands
export const versus_page = ({ round, place, court, players, forms, past, challenge, done, tip, habit, level, time, effects }) => (ctx, world, part = 0) => {
  start(ctx, world);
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
  if (habit) write(ctx, `${players[1].name} remembers: ${habit}`, 300, 504, { size: 13, align: 'center', width: 510 });
  if (challenge) write(ctx, `Challenge of the day: ${challenge}${done ? ' (done)' : ''}`, 300, 568, { size: 11.5, align: 'center', width: 520 });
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

// The report after a match. news are the titles, challenge, outfits and records just earned, and others the round's other matches.
export const report_page = ({ headline, quip, names, score, won, you, them, longest, news, others, place, court, winner, again, time }) => (ctx, world, part = 0) => {
  start(ctx, world);
  const size = 30, titles = wrap(ctx, headline.toUpperCase(), 360, size); // clear of the back button
  titles.forEach((text, i) => heading(ctx, text, 300, (titles.length > 1 ? 62 : 77) + i * 32, size));
  write(ctx, place, 300, 116, { size: 14.5, align: 'center' });
  const below = news.length || others.length;
  const y = below ? 0 : 40;
  podium(ctx, 150, 322 + y, 84, 9, court);
  paint_hero(ctx, 150, 327 + y, 140, winner, { time: time() + part, pose: pose_at('win', 1, time() + part) });

  board(ctx, 268, 134 + y, 287, 218);
  names.forEach((name, i) => write(ctx, name, 422 + i * 83, 151 + y, { size: 12.5, align: 'center', width: 78 }));
  [
    ['Games', ...score], ['Winners', you.winners, them.winners], ['Aces', you.aces, them.aces], ['Double faults', you.faults, them.faults],
    ['Fastest km/h', you.fastest || '-', them.fastest || '-'], ['Longest rally', longest],
  ].forEach(([text, ...values], row) => {
    const top = 159 + y + row * 31;
    write(ctx, text, 279, top + 18, { size: 12.5, width: 98 });
    values.forEach((value, i) => {
      const w = values.length > 1 ? 80 : 163, x = 382 + i * 83;
      cell(ctx, x, top, w, 27);
      dots(ctx, value, x + w / 2, top + 20, { size: 22, align: 'center', color: !row && won === !!i ? ORANGE : YELLOW });
    });
  });

  if (below) board(ctx, 45, 364, 510, 112);
  if (news.length) {
    cell(ctx, 55, 374, 490, 92);
    const shown = news.slice(0, 3);
    shown.forEach((text, i) => dots(ctx, text.toUpperCase(), 300, 426 - (shown.length - 1) * 13 + i * 26, { size: 19, align: 'center', width: 474 }));
  } else {
    if (below) write(ctx, 'Other matches', 300, 381, { size: 12.5, align: 'center' });
    others.slice(0, 3).forEach(([first, low, second], i) => {
      const top = 388 + i * 28;
      for (const [text, x, w, color] of [[first, 55, 198, YELLOW], [`${winner_games(low)} - ${low}`, 257, 86, YELLOW], [second, 347, 198, ORANGE]]) {
        cell(ctx, x, top, w, 24);
        dots(ctx, text, x + w / 2, top + 18, { size: 19, align: 'center', color, width: w - 8 });
      }
    });
  }
  write(ctx, quip, 300, 499, { size: 13.5, align: 'center', color: YELLOW, width: 510 });
  if (again) write(ctx, 'Play again', 372, 537, { size: 15 });
  write(ctx, 'Report by anh-ld', 552, 568, { size: 9, align: 'right', color: '#8fb0f0' });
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
  const bowl = () => {
    ctx.moveTo(x - 22, y);
    ctx.lineTo(x + 22, y);
    ctx.bezierCurveTo(x + 21, y + 24, x + 13, y + 34, x + 3.5, y + 38);
    ctx.lineTo(x - 3.5, y + 38);
    ctx.bezierCurveTo(x - 13, y + 34, x - 21, y + 24, x - 22, y);
  };
  shape(metal(-22, 22), bowl);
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
  write(ctx, 'anh-ld', x, y + 54.7, { size: 4.6, align: 'center', color: won ? '#ffd84a' : '#8d9dd6' }); // the maker's engraving
  shape(metal(-24, 24), () => ctx.ellipse(x, y, 24, 5, 0, 0, 7));
  shape(won ? '#7a4a06' : '#141c52', () => ctx.ellipse(x, y - 0.3, 20.5, 3.4, 0, 0, 7));
  if (!won) return;
  if (time !== undefined) {
    const at = x - 60 + ((time * 1.7) % 190);
    const band = ctx.createLinearGradient(at, y, at + 16, y + 8);
    [['#ffffff00', 0], ['#ffffffd0', 0.5], ['#ffffff00', 1]].forEach(([color, stop]) => band.addColorStop(stop, color));
    shape(band, bowl);
  }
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
