// The stadium around the court: stands, fans, umpire and ball kids. Drawing only: nothing in the match reads
// it, and it draws from its own random numbers, so that matches play the same with or without it.
import { dim, paint_hero } from './hero.js';
import { turf_of } from './players.js';
import { CREW } from './poses.js';
import { GAME_WON, match_over } from './rules.js';
import { pick, seeded } from './util.js';

const ROWS = 17, ROW = 24, SEAT = 21; // rows a side, and the space between rows and seats
const SKIN = ['#f0c8a0', '#d9a676', '#a86f45', '#74492c'], HAIR = ['#2b1a10', '#5a3a1c', '#b08a48', '#1b1b22'];
const SHIRTS = ['#f4f4f4', '#ffd34d', '#7fc4ff', '#ff8f7a', '#c9b6ff', '#9fe08a'];
const SHARP = 1.3, FADE = 0.52; // the stands are painted with this many pixels a unit on every screen, and faded this much, so that the ball stands out
const FAN_W = 20, FAN_H = 34;
const CHEER_STEP = 3; // steps between two pictures of a cheering crowd
const MAKER = 'ANH-LD', FLAG_RED = '#da251d', FLAG_YELLOW = '#ffff00'; // hidden in the stadium: a sign that looks like a sponsor's, a star on a ball kid's cap, and a fan with the star of Vietnam on the shirt, and its flag in the wave
const ROOM = 70; // the side of a picture of one of the crew

// The foot of the stand on one side (-1 left, 1 right) at height y. It leans like the court's own lines.
const edge = (side, y) => 300 + side * (308 + y * 0.075);
// A place on that stand, out from its foot.
const beside = (side) => (y, out) => edge(side, y) + side * out;

function seat_fans(kits, random, { crowd = SHIRTS, hats = 0, hat }) {
  const fans = [];
  const add = (x, y, side, size) => {
    if (random() < 0.07) return;
    const roll = random();
    const fan_of = roll < 0.4 ? 0 : roll < 0.7 ? 1 : -1;
    const cap = random() < hats ? hat : random() < 0.12 ? pick(crowd, random) : undefined;
    fans.push({
      x, y, side, size, fan_of, shirt: kits[fan_of] ?? pick(crowd, random), skin: pick(SKIN, random), top: cap ?? pick(HAIR, random),
      beat: random() * 6.3, flag: fan_of >= 0 && random() < 0.16, phone: random() < 0.25, flash: 0,
    });
  };
  for (const side of [-1, 1]) {
    for (let row = ROWS - 1; row >= 0; row--) {
      for (let y = -10 + (row % 2) * (SEAT / 2); y < 640; y += SEAT) add(edge(side, y) + side * (22 + row * ROW), y - row * 3, side, 0.9 + y / 3000);
    }
  }
  for (let x = -20; x < 620; x += SEAT) add(x, 9, 0, 0.88);
  return fans;
}

export function createStadium({ t, court, kits, signs, effects, city = {}, sun = () => 0, day = '' }) {
  const random = seeded(77);
  const fans = seat_fans(kits, random, city);
  const far = (fan) => Math.hypot(fan.x - edge(-1, 215) + 46, fan.y - 215);
  const for_vietnam = (list) => list.forEach((fan) => Object.assign(fan, { shirt: FLAG_RED, flag: true }));
  for_vietnam([fans.reduce((best, fan) => (far(fan) < far(best) ? fan : best))]);
  if (day.endsWith('-09-02')) for_vietnam(fans.filter((_, i) => i % 3 === 0)); // Vietnam's National Day
  const { night } = court;
  const [light, dark] = court.walls;
  const crew = [{ kind: 'umpire', x: 549, y: 292 }, { kind: 'kid', x: 42, y: 300 }, { kind: 'kid', x: 566, y: 336 }];
  let party = 0; // steps since the match was won
  let fade = FADE;
  let clock = 0, cheer = 0, cheer_for = -1, wave = -1, was = '';

  // The secret of the title: every fan is for Vietnam, and a wave shows the flags.
  function all_for_vietnam() {
    for_vietnam(fans);
    [wave, kept, seen, sheet, fade] = [0, '', '', null, 0.12]; // a true red, for there is no ball to follow
  }

  function step() {
    clock++;
    cheer = Math.max(0, cheer - 1);
    if (wave >= 0 && ++wave > 90) wave = -1;
    const now = `${t.play_result} ${t.play_winner} ${t.mcMes._currentframe >= GAME_WON}`;
    if (now !== was) {
      if (t.play_winner >= 0 && t.play_result) [cheer, cheer_for] = [20 + 3 * Math.min(12, t.rally_cnt), t.play_winner];
      if (t.mcMes._currentframe >= GAME_WON) wave = 0;
      was = now;
    }
    if (!effects) return;
    party = match_won() ? party + 1 : 0;
    if (cheer && random() < 0.1) pick(fans, random).flash = 4;
    for (const fan of fans) if (fan.flash) fan.flash--;
  }

  const match_won = () => t.mcMes._currentframe >= GAME_WON && match_over(t.gpoint);

  const match_point = () => [0, 1].some((i) => t.gpoint[i] >= 2 && t.gpoint[i] > t.gpoint[1 - i] && t.point[i] >= 3 && t.point[i] > t.point[1 - i]) && t.play_winner < 0;

  // How far a fan is out of the seat, from 0 to 1. They sit still during a point.
  function rise(fan) {
    if (!effects) return 0;
    const hop = Math.abs(Math.sin(clock * 0.35 + fan.beat));
    if (wave >= 0) {
      const along = (fan.side || 1) < 0 ? 640 - fan.y : 640 + fan.y; // up the left side, along the far end, down the right
      return Math.max(0, 1 - Math.abs(along - wave * 16) / 90);
    }
    if (cheer) return fan.fan_of === cheer_for ? 0.35 + 0.65 * hop : fan.fan_of < 0 ? 0.3 * hop : 0;
    return 0;
  }

  const blob = (ctx, color, ...points) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.fill();
  };
  const line = (ctx, color, width, ...points) => {
    Object.assign(ctx, { strokeStyle: color, lineWidth: width, lineCap: 'round', lineJoin: 'round' });
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  };
  const disc = (ctx, color, x, y, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
  };
  const star = (ctx, x, y, r) => blob(ctx, FLAG_YELLOW, ...Array.from({ length: 10 }, (_, i) => {
    const out = i % 2 ? r * 0.4 : r, turn = (i * Math.PI) / 5;
    return [x + out * Math.sin(turn), y - out * Math.cos(turn)];
  }));
  // A fan is only a body and a head, lit from above: no face, arms or legs.
  function paint_fan(own, { shirt, skin, top }) {
    own.fillStyle = shirt;
    own.beginPath();
    own.roundRect(2, 13, 16, 21, [7, 7, 4, 4]);
    own.fill();
    if (shirt === FLAG_RED) star(own, 10, 22, 4.5);
    disc(own, skin, 10, 8.5, 5.6);
    own.fillStyle = top;
    own.beginPath();
    own.arc(10, 8, 6, Math.PI, 0);
    own.fill();
    own.globalCompositeOperation = 'source-atop';
    const light = own.createLinearGradient(3, 2, 15, FAN_H);
    [['#ffffff48', 0], ['#ffffff00', 0.4], ['#00000070', 1]].forEach(([color, stop]) => light.addColorStop(stop, color));
    own.fillStyle = light;
    own.fillRect(0, 0, FAN_W, FAN_H);
    own.globalCompositeOperation = 'source-over';
  }
  // Each set of colours is painted once, all on one sheet, which takes less memory and time than a picture each.
  let sheet = null;
  function fan_sheet() {
    if (sheet) return sheet;
    const looks = [...new Map(fans.map((fan) => [fan.shirt + fan.skin + fan.top, fan])).values()];
    const [wide, high] = [2 * FAN_W + 4, 2 * FAN_H + 4]; // with a clear edge
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [32 * wide, Math.ceil(looks.length / 32) * high];
    const own = canvas.getContext('2d'), places = new Map();
    looks.forEach((fan, i) => {
      const place = [(i % 32) * wide + 2, Math.floor(i / 32) * high + 2];
      own.setTransform(2, 0, 0, 2, ...place);
      paint_fan(own, fan);
      places.set(fan.shirt + fan.skin + fan.top, place);
    });
    return (sheet = { canvas, wide: 2 * FAN_W, high: 2 * FAN_H, places, place_of: ({ shirt, skin, top }) => places.get(shirt + skin + top) });
  }

  function draw_fans(ctx, world) {
    const [scale] = world, { canvas, wide, high, place_of } = fan_sheet();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const fan of fans) {
      const px = world[4] + fan.x * scale;
      if (px < -24 * scale || px > ctx.canvas.width + 24 * scale) continue;
      const up = rise(fan);
      const lift = -11 * up;
      if (fan.flag && wave >= 0 && up > 0.45) {
        const tilt = Math.sin(clock * 0.4 + fan.beat) * 5;
        ctx.setTransform(scale, 0, 0, scale, px, world[5] + (fan.y + lift) * scale);
        line(ctx, '#e8e8e8', 1.2, [9, -24], [9 + tilt * 0.4, -43]);
        blob(ctx, fan.shirt, [9 + tilt * 0.4, -43], [23 + tilt * 0.4, -41 + tilt * 0.4], [22, -33 + tilt * 0.4], [9 + tilt * 0.2, -34]);
        if (fan.shirt === FLAG_RED) star(ctx, 15.7 + tilt * 0.35, -37.7 + tilt * 0.2, 3.6);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
      const size = scale * fan.size;
      ctx.drawImage(canvas, ...place_of(fan), wide, high, px - FAN_W / 2 * size, world[5] + (fan.y + 12 + lift) * scale - FAN_H * size, FAN_W * size, FAN_H * size);
    }
  }

  // A band along a whole stand.
  function strip(ctx, side, color, from, to) {
    const x = beside(side);
    blob(ctx, color, [x(-40, from), -40], [x(-40, to), -40], [x(660, to), 660], [x(660, from), 660]);
  }

  function draw_stands(ctx, world) {
    ctx.setTransform(...world);
    for (const side of [-1, 1]) {
      const x = beside(side);
      strip(ctx, side, dim(dark, 0.55), 0, 1200);
      for (let row = 0; row < ROWS; row++) {
        const at = 14 + row * ROW, color = dim(row % 2 ? dark : light, 0.62 + 0.012 * row);
        strip(ctx, side, dim(dark, 0.4), at - 4, at);
        strip(ctx, side, color, at, at + ROW - 4);
        strip(ctx, side, '#00000038', at + ROW - 11, at + ROW - 4);
      }
      for (const aisle of [120, 330, 540]) blob(ctx, dim(dark, 1.5), [x(aisle, 14), aisle], [x(aisle, 420), aisle - 50], [x(aisle, 420), aisle - 42], [x(aisle, 14), aisle + 8]);
    }
    blob(ctx, dim(dark, 0.7), [-20, -40], [620, -40], [620, 14], [-20, 14]);
    draw_fans(ctx, world);
    // Faded towards the colour of the stands, but not where there are none.
    ctx.globalCompositeOperation = 'source-atop';
    ctx.globalAlpha = fade;
    ctx.fillStyle = dim(light, 0.62);
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  // The stands are kept as one picture, painted again only while the crowd moves.
  const crowd_now = () => (effects && (cheer || wave >= 0) ? Math.floor(clock / CHEER_STEP) : 'still');
  let stands = null, kept = '';
  function paint_stands(ctx, world) {
    const { width, height } = ctx.canvas;
    const soft = Math.min(1, SHARP / world[0]);
    const key = `${width} ${height} ${world} ${crowd_now()}`;
    if (key !== kept) {
      kept = key;
      stands ??= document.createElement('canvas');
      stands.width = Math.ceil(width * soft); // also wipes it
      stands.height = Math.ceil(height * soft);
      draw_stands(stands.getContext('2d'), world.map((v) => v * soft));
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(stands, 0, 0, stands.width / soft, stands.height / soft);
  }
  function paint_flashes(ctx, world) {
    ctx.setTransform(...world);
    for (const { x, y, flash } of fans) {
      if (!flash) continue;
      ctx.globalAlpha = flash / 8;
      disc(ctx, '#ffffff', x, y - 16, 4);
    }
    ctx.globalAlpha = 1;
  }

  const posed = {};
  function crew_picture(i, scale) {
    const made = posed[i];
    if (made?.scale === scale) return made.picture;
    const { kind, x } = crew[i];
    const picture = document.createElement('canvas');
    picture.width = picture.height = Math.ceil(ROOM * scale);
    const own = picture.getContext('2d');
    own.scale(picture.width / ROOM, picture.width / ROOM);
    const kit = kind === 'umpire' ? { outfit: '#23304a', shorts: '#e9e4d2' } : { outfit: dim(light, 1.25), shorts: '#23304a' };
    const look = { hair: HAIR[i % 3], cap: kind === 'umpire' ? undefined : dim(light, 1.25), cut: 'swept', skin: [1, 0.72, 0.9][i % 3] };
    paint_hero(own, ROOM / 2, ROOM * 0.86, { kid: 38, umpire: 42 }[kind], { ...kit, look, left: x > 300 }, { time: 20, pose: CREW[kind], yaw: (300 - x) / 520, pitch: 0.42, ground: turf_of(court)[0] });
    posed[i] = { picture, scale };
    return picture;
  }
  function draw_crew(ctx, wall) {
    for (const [i, { kind, x, y }] of crew.entries()) {
      const m = ctx.getTransform();
      ctx.translate(x, y);
      ctx.fillStyle = '#00000055';
      ctx.beginPath();
      // Away from the sun, like the players' own.
      const long = { umpire: 24, kid: 10 }[kind];
      ctx.ellipse(long * 0.6, -long * 0.22, long, 4, -0.38, 0, 7);
      ctx.fill();
      if (kind === 'umpire') {
        for (const side of [-1, 1]) line(ctx, '#8d8776', 2.2, [side * 9, -5], [side * 6, -34]);
        for (const rung of [-8, -17, -26]) {
          line(ctx, '#7c7565', 3, [-10.5, rung + 1], [10.5, rung + 1]);
          line(ctx, '#e2dccb', 1.8, [-10.5, rung], [10.5, rung]);
        }
        for (const side of [-1, 1]) {
          line(ctx, '#a39c89', 3.4, [side * 12.5, 0], [side * 8, -34]);
          line(ctx, '#f3eee0', 1.6, [side * 12.5 - 0.7, -1], [side * 8 - 0.7, -34]);
        }
        blob(ctx, dim(dark, 0.8), [-11, -32], [11, -32], [11, -36], [-11, -36]);
        blob(ctx, wall(0, -60, 0, -36), [-9, -36], [9, -36], [8, -58], [-8, -58]);
        blob(ctx, dim(light, 1.45), [-8, -58], [8, -58], [7.4, -60], [-7.4, -60]);
        for (const side of [-1, 1]) line(ctx, dim(dark, 1.4), 2.6, [side * 10, -44], [side * 11, -36]);
      }
      ctx.drawImage(crew_picture(i, m.a), -ROOM / 2, -ROOM * 0.86 - (kind === 'umpire' ? 26 : 0), ROOM, ROOM);
      if (i === 2) star(ctx, -3.7, -25.1, 1.9);
      ctx.setTransform(m);
    }
  }

  // What is behind the players and the ball stands still nearly always, so it is kept as one picture too.
  let scene = null, seen = '';
  function paint(ctx, world, paint_ground) {
    const { width, height } = ctx.canvas;
    const key = `${width} ${height} ${world} ${crowd_now()} ${sun()}`;
    if (key !== seen) {
      seen = key;
      scene ??= document.createElement('canvas');
      if (scene.width !== width || scene.height !== height) [scene.width, scene.height] = [width, height];
      const own = scene.getContext('2d');
      own.setTransform(1, 0, 0, 1, 0, 0);
      own.clearRect(0, 0, width, height);
      paint_ground?.(own);
      paint_scene(own, world);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(scene, 0, 0);
    paint_flashes(ctx, world);
  }
  // Gives the memory back at once, which can be 20 MB.
  function free() {
    for (const picture of [scene, stands]) if (picture) picture.width = picture.height = 0;
    scene = stands = null;
    seen = kept = '';
  }

  function paint_scene(ctx, world) {
    // The front of a wall, darker towards the ground.
    const wall = (...from_to) => {
      const front = ctx.createLinearGradient(...from_to);
      front.addColorStop(0, dim(light, 1.12));
      front.addColorStop(1, dim(light, 0.7));
      return front;
    };
    ctx.globalAlpha = 1;
    if (night) draw_floodlights(ctx, world);
    for (const side of [-1, 1]) {
      ctx.setTransform(...world);
      strip(ctx, side, '#0a103048', side < 0 ? -22 - sun() * 11 : -4, 0); // its shadow on the ground, away from the sun and longer as it sinks
    }
    paint_stands(ctx, world);
    ctx.setTransform(...world);
    blob(ctx, '#00000030', [0, 26], [600, 26], [600, 34], [0, 34]);
    blob(ctx, wall(0, 13, 0, 27), [-6, 13], [606, 13], [606, 27], [-6, 27]);
    blob(ctx, dim(light, 1.45), [-6, 11], [606, 11], [606, 14.5], [-6, 14.5]);
    line(ctx, '#ffffff', 1.5, [-6, 13], [606, 13]);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '11px f1';
    for (const side of [-1, 1]) {
      const x = beside(side);
      blob(ctx, wall(x(300, 13), 300, x(300, 0), 300), [x(-40, 0), -40], [x(-40, 13), -40], [x(660, 13), 660], [x(660, 0), 660]);
      blob(ctx, dim(light, 1.45), [x(-40, 11.5), -40], [x(-40, 15), -40], [x(660, 15), 660], [x(660, 11.5), 660]);
      line(ctx, '#ffffff', 1.5, [x(-40, 13), -40], [x(660, 13), 660]);
      if (city.wall) {
        const [leaf, flower] = city.wall;
        blob(ctx, leaf, [x(-40, -7), -40], [x(-40, 1), -40], [x(660, 1), 660], [x(660, -7), 660]);
        for (let y = -34; y < 660; y += 11) disc(ctx, flower, x(y, -3 + ((y * 7) % 5) / 2), y, 1.9);
      }
      // The city in the middle. The end wall stays bare, for the score is in front of it.
      for (const [y, name] of [[120, side < 0 ? signs[2] : MAKER], [300, signs[0]], [480, signs[side < 0 ? 3 : 1]]]) {
        ctx.setTransform(...world);
        ctx.translate(x(y, 6.5), y);
        ctx.rotate(side * (Math.PI / 2 - 0.075));
        ctx.fillStyle = '#ffffff';
        ctx.fillText(name, 0, 4);
      }
      ctx.setTransform(...world);
    }
    draw_crew(ctx, wall);
    if (night) draw_lights(ctx, world);
  }

  function draw_floodlights(ctx, world) {
    for (const [x, y] of [[190, 190], [410, 190], [170, 430], [430, 430]]) {
      ctx.setTransform(world[0], 0, 0, world[3] * 0.7, world[4] + x * world[0], world[5] + y * world[3]);
      const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, 190);
      pool.addColorStop(0, '#c9d4ff44');
      pool.addColorStop(1, '#c9d4ff00');
      ctx.fillStyle = pool;
      ctx.fillRect(-190, -190, 380, 380);
    }
  }
  function draw_lamps(ctx, world) {
    for (const side of [-1, 1]) for (const y of [36, 560]) {
      const x = edge(side, y) + side * 34;
      ctx.setTransform(world[0], 0, 0, world[3], world[4] + x * world[0], world[5] + y * world[3]);
      const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 80);
      glow.addColorStop(0, '#fffbe0cc');
      glow.addColorStop(1, '#fffbe000');
      ctx.fillStyle = glow;
      ctx.fillRect(-80, -80, 160, 160);
      line(ctx, '#23243a', 4, [0, 8], [0, 40]);
      blob(ctx, '#23243a', [-17, -11], [17, -11], [17, 10], [-17, 10]);
      for (const lx of [-11, 0, 11]) for (const ly of [-5, 4]) disc(ctx, '#fffdf0', lx, ly, 3.8);
    }
  }

  function draw_lights(ctx, world) {
    ctx.setTransform(...world);
    for (const side of [-1, 1]) blob(ctx, '#05031488', [edge(side, -40), -40], [edge(side, -40) + side * 1200, -40], [edge(side, 660) + side * 1200, 660], [edge(side, 660), 660]);
    fans.forEach((fan, i) => {
      if (i % 9 === 0) disc(ctx, '#fff6d8', fan.x + 5, fan.y - 8, 1.3);
    });
    draw_lamps(ctx, world);
  }

  function draw_confetti(ctx, world) {
    ctx.setTransform(...world);
    ctx.globalAlpha = Math.min(1, party / 6);
    const colors = [kits[t.gpoint[0] > t.gpoint[1] ? 0 : 1], '#ffd21f', '#ffffff', '#ff6a9a'];
    for (let i = 0; i < 110; i++) {
      const fall = 2.4 + (i % 7) * 0.35, y = party * fall - ((i * 53) % 420);
      if (y < -10 || y > 620) continue;
      ctx.fillStyle = colors[i % 4];
      ctx.fillRect(((i * 197) % 900) - 150 + 12 * Math.sin(party * 0.07 + i), y, 6, 1 + 4 * Math.abs(Math.sin(party * 0.13 + i)));
    }
    ctx.globalAlpha = 1;
  }

  // Over the players: on match point the edges go a little darker.
  let gloom = 0;
  function paint_over(ctx, world) {
    if (party) draw_confetti(ctx, world);
    gloom = Math.max(0, Math.min(1, gloom + (effects && match_point() ? 0.05 : -0.08)));
    if (!gloom) return;
    ctx.setTransform(...world);
    const paint = ctx.createRadialGradient(300, 300, 250, 300, 300, 620);
    paint.addColorStop(0, '#00000000');
    paint.addColorStop(1, '#000000cc');
    ctx.globalAlpha = gloom;
    ctx.fillStyle = paint;
    ctx.fillRect(-1000, -700, 2600, 2000);
    // The lights of the phones, which the dark does not dim.
    for (const fan of fans) {
      if (!fan.phone || rise(fan) > 0.02) continue;
      const [x, y] = [fan.x + 4 * (fan.side || 1), fan.y - 17];
      ctx.globalAlpha = gloom * 0.6;
      disc(ctx, '#dff0ff48', x, y, 6);
      disc(ctx, '#ffffff', x, y, 1.6);
    }
  }

  return { fan_sheet, free, all_for_vietnam, step, paint, paint_over, match_point, rise, fans };
}
