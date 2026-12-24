import { board_colours } from './boards.js';

// The stadium around the court: stands, fans, umpire, judges and ball kids. Drawing only: nothing in the match reads
// it, and it draws from its own random numbers, so that matches play the same with or without it.
const ROWS = 17, ROW = 24, SEAT = 21; // rows a side, and the space between rows and seats
const SKIN = ['#f3cfa6', '#e0ac78', '#b97a4b', '#7d4e2d'], HAIR = ['#2b1a10', '#5a3a1c', '#c79a4b', '#1b1b22'];
const SHIRTS = ['#f4f4f4', '#ffd34d', '#7fc4ff', '#ff8f7a', '#c9b6ff', '#9fe08a'];
const GAME_WON = 19; // from this frame on the message clip shows a game or match won
const LONG_RALLY = 8;

const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const pick = (list, random) => list[Math.floor(random() * list.length)];
const shade = (color, light) => `#${[1, 3, 5].map((i) => Math.min(255, Math.round(parseInt(color.slice(i, i + 2), 16) * light)).toString(16).padStart(2, '0')).join('')}`;

// The foot of the stand on one side (-1 left, 1 right) at height y. It leans like the court's own lines.
const edge = (side, y) => 300 + side * (308 + y * 0.075);

function seat_fans(kits, random, { crowd = SHIRTS, hats = 0, hat }) {
  const fans = [];
  const add = (x, y, side, size) => {
    if (random() < 0.07) return; // an empty seat
    const roll = random();
    const fan_of = roll < 0.4 ? 0 : roll < 0.7 ? 1 : -1;
    fans.push({ x, y, side, size, fan_of, shirt: fan_of < 0 ? pick(crowd, random) : kits[fan_of], skin: pick(SKIN, random), hair: pick(HAIR, random), beat: random() * 6.3, flag: fan_of >= 0 && random() < 0.16, flash: 0, hat: random() < hats ? hat : null });
  };
  for (const side of [-1, 1]) {
    for (let row = ROWS - 1; row >= 0; row--) {
      for (let y = -10 + (row % 2) * (SEAT / 2); y < 640; y += SEAT) add(edge(side, y) + side * (22 + row * ROW), y - row * 3, side, 0.9 + y / 3000);
    }
  }
  for (let x = -20; x < 620; x += SEAT) add(x, 9, 0, 0.88);
  return fans;
}

export function createStadium({ t, court, kits, sign, effects, city = {}, sun = () => 0 }) {
  const random = seeded(77);
  const fans = seat_fans(kits, random, city);
  const { night } = court;
  const [light, dark] = board_colours(court);
  // Standing around the court. Judges stand on the lines and call; kids crouch by the net.
  const crew = [
    { kind: 'judge', x: 72, y: 122 }, { kind: 'judge', x: 528, y: 122 }, { kind: 'judge', x: 22, y: 486 }, { kind: 'judge', x: 578, y: 486 },
    { kind: 'kid', x: 78, y: 296 }, { kind: 'kid', x: 519, y: 318 }, { kind: 'umpire', x: 549, y: 292 },
  ];
  let clock = 0, cheer = 0, cheer_for = -1, wave = -1, call = 0, was = '';

  // Watches the match once a step.
  function step() {
    clock++;
    cheer = Math.max(0, cheer - 1);
    call = Math.max(0, call - 1);
    if (wave >= 0 && ++wave > 90) wave = -1;
    const now = `${t.play_result} ${t.play_winner} ${t.mcMes._currentframe >= GAME_WON}`;
    if (now !== was) {
      if (t.play_result === 1 || t.play_result === 2) call = 30;
      if (t.play_winner >= 0 && t.play_result) [cheer, cheer_for] = [20 + 3 * Math.min(12, t.rally_cnt), t.play_winner];
      if (t.mcMes._currentframe >= GAME_WON) wave = 0;
      was = now;
    }
    if (!effects) return;
    const chance = match_point() ? 0.6 : cheer ? 0.15 : 0;
    if (random() < chance) pick(fans, random).flash = 4;
    for (const fan of fans) if (fan.flash) fan.flash--;
  }

  // Someone is one point from the match.
  const match_point = () => [0, 1].some((i) => t.gpoint[i] >= 2 && t.gpoint[i] > t.gpoint[1 - i] && t.point[i] >= 3 && t.point[i] > t.point[1 - i]) && t.play_winner < 0;

  // How far a fan is out of the seat, from 0 to 1.
  function rise(fan) {
    if (!effects) return 0;
    const hop = Math.abs(Math.sin(clock * 0.35 + fan.beat));
    if (wave >= 0) {
      const along = (fan.side || 1) < 0 ? 640 - fan.y : 640 + fan.y; // up the left side, along the far end, down the right
      return Math.max(0, 1 - Math.abs(along - wave * 16) / 90);
    }
    if (cheer) return fan.fan_of === cheer_for ? 0.35 + 0.65 * hop : fan.fan_of < 0 ? 0.3 * hop : 0;
    return t.rally_cnt >= LONG_RALLY && !t.play_result ? 0.14 * hop : 0;
  }

  // Small pictures, drawn once for each look and size.
  let pictures = new Map(), drawn_at = 0;
  function picture(key, scale, draw) {
    if (scale !== drawn_at) [pictures, drawn_at] = [new Map(), scale];
    if (!pictures.has(key)) {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = Math.ceil(36 * scale);
      const ctx = canvas.getContext('2d');
      ctx.setTransform(scale, 0, 0, scale, 18 * scale, 26 * scale);
      draw(ctx);
      pictures.set(key, canvas);
    }
    return pictures.get(key);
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
  // Shoulders, a shaded half as on the players, and arms that are down or up.
  const body = (shirt, skin, up) => (ctx) => {
    if (up) {
      line(ctx, skin, 2.4, [-5, -7], [-8, -16]);
      line(ctx, skin, 2.4, [5, -7], [8, -16]);
    }
    blob(ctx, shirt, [-6.5, 4], [-6, -6], [-3, -9], [3, -9], [6, -6], [6.5, 4]);
    blob(ctx, shade(shirt, 0.78), [1, 4], [2, -9], [3, -9], [6, -6], [6.5, 4]);
  };
  const head = (skin, hair, facing, hat) => (ctx) => {
    disc(ctx, hair, -facing * 0.9, -13, 4.4);
    disc(ctx, skin, facing * 0.8, -12.2, 3.5);
    blob(ctx, hair, [-4.2, -14], [-2.5, -17], [2.5, -17], [4.2, -14]);
    if (!hat) return;
    blob(ctx, hat, [-7, -13.6], [7, -13.6], [6, -15], [4, -15.4], [3.4, -18.6], [-3.4, -18.6], [-4, -15.4], [-6, -15]);
    blob(ctx, shade(hat, 0.6), [-4, -15.2], [4, -15.2], [3.8, -16.2], [-3.8, -16.2]);
  };

  function draw_fans(ctx, world, list) {
    const [scale] = world;
    const eyes = t.mcBall._visible ? t.mcBall._y : 300;
    const over = 500 / 600 * (ctx.canvas.height / scale); // no seat further out than the window shows
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    for (const fan of list) {
      const px = world[4] + fan.x * scale;
      if (px < -20 * scale || px > ctx.canvas.width + 20 * scale || Math.abs(fan.x - 300) > 300 + over * 2) continue;
      const up = rise(fan);
      const size = 36 * scale * fan.size;
      const put = (image, dx, dy) => ctx.drawImage(image, px + dx * scale - size / 2, world[5] + (fan.y + dy) * scale - (size * 26) / 36, size, size);
      const lift = -7 * up;
      const arms = up > 0.45;
      if (fan.flag && arms) {
        const tilt = Math.sin(clock * 0.4 + fan.beat) * 5;
        ctx.setTransform(scale, 0, 0, scale, px, world[5] + (fan.y + lift) * scale);
        line(ctx, '#e8e8e8', 1.2, [8, -15], [8 + tilt * 0.4, -30]);
        blob(ctx, fan.shirt, [8 + tilt * 0.4, -30], [21 + tilt * 0.4, -28 + tilt * 0.4], [20, -21 + tilt * 0.4], [8 + tilt * 0.2, -22]);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      }
      put(picture(`body ${fan.shirt} ${fan.skin} ${arms}`, scale, body(fan.shirt, fan.skin, arms)), 0, lift);
      // Heads turn after the ball.
      const facing = -fan.side;
      const look = Math.max(-1, Math.min(1, (eyes - fan.y) / 160));
      put(picture(`head ${fan.skin} ${fan.hair} ${facing} ${fan.hat}`, scale, head(fan.skin, fan.hair, facing, fan.hat)), fan.side ? facing * (1 - Math.abs(look)) : (t.mcBall._x - fan.x) / 200, lift + (fan.side ? look * 1.6 : 0.6));
      if (fan.flash) {
        ctx.globalAlpha = fan.flash / 4;
        disc(ctx, '#ffffff', px, world[5] + (fan.y - 12) * scale, 5 * scale);
        ctx.globalAlpha = 1;
      }
    }
  }

  function draw_crew(ctx) {
    const [kit, trousers] = [shade(light, 1.25), '#e9e4d2'];
    for (const { kind, x, y } of crew) {
      const m = ctx.getTransform();
      ctx.translate(x, y);
      ctx.fillStyle = '#00000055';
      ctx.beginPath();
      ctx.ellipse(kind === 'umpire' ? 4 : 0, 1, kind === 'umpire' ? 17 : 9, 4, 0, 0, 7);
      ctx.fill();
      const facing = x < 300 ? 1 : -1;
      if (kind === 'umpire') {
        // A high chair, seen from the front.
        for (const side of [-1, 1]) line(ctx, '#d9d4c4', 2.4, [side * 12, 0], [side * 7, -34]);
        for (const rung of [-8, -17, -26]) line(ctx, '#b3ad9b', 1.8, [-11, rung], [11, rung]);
        blob(ctx, dark, [-10, -33], [10, -33], [10, -37], [-10, -37]);
        blob(ctx, light, [-9, -37], [9, -37], [9, -56], [-9, -56]);
        ctx.translate(0, -41);
      } else if (kind === 'kid') {
        blob(ctx, trousers, [-6, 0], [-6, -6], [6, -6], [6, 0]);
        ctx.translate(0, -7);
      } else {
        for (const side of [-1, 1]) line(ctx, trousers, 3.6, [side * 2.4, -1], [side * 2.4, -13]);
        ctx.translate(0, -15);
      }
      body(kind === 'umpire' ? '#23304a' : kit, SKIN[1], false)(ctx);
      if (kind === 'judge' && call) line(ctx, SKIN[1], 2.6, [facing * -5, -6], [facing * -17, -9]); // out!
      ctx.translate(Math.max(-1.4, Math.min(1.4, (t.mcBall._x - x) / 120)), 0);
      head(SKIN[kind === 'kid' ? 0 : 1], HAIR[kind === 'judge' ? 0 : 1], facing)(ctx);
      ctx.setTransform(m);
    }
  }

  // Behind the players and the ball.
  function paint(ctx, world) {
    ctx.globalAlpha = 1;
    if (night) draw_floodlights(ctx, world);
    for (const side of [-1, 1]) {
      const x = (y, out) => edge(side, y) + side * out;
      const strip = (color, from, to) => blob(ctx, color, [x(-40, from), -40], [x(-40, to), -40], [x(660, to), 660], [x(660, from), 660]);
      ctx.setTransform(...world);
      strip('#00000030', -14 - (side < 0 ? sun() * 11 : 0), 0); // its shadow on the ground, longer as the sun sinks
      strip(shade(dark, 0.55), 0, 1200);
      for (let row = 0; row < ROWS; row++) strip(shade(row % 2 ? dark : light, 0.62 + 0.012 * row), 14 + row * ROW, 14 + row * ROW + ROW - 4);
      for (const aisle of [120, 330, 540]) blob(ctx, shade(dark, 1.5), [x(aisle, 14), aisle], [x(aisle, 420), aisle - 50], [x(aisle, 420), aisle - 42], [x(aisle, 14), aisle + 8]);
    }
    ctx.setTransform(...world);
    blob(ctx, shade(dark, 0.7), [-20, -40], [620, -40], [620, 14], [-20, 14]);
    draw_fans(ctx, world, fans);
    ctx.setTransform(...world);
    blob(ctx, '#00000030', [0, 26], [600, 26], [600, 34], [0, 34]);
    blob(ctx, light, [-6, 13], [606, 13], [606, 27], [-6, 27]);
    line(ctx, '#ffffff', 1.5, [-6, 13], [606, 13]);
    // The walls in front of the first row carry the name of the place.
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = '11px f9';
    for (const x of [250, 420]) ctx.fillText(sign, x, 24);
    for (const side of [-1, 1]) {
      const x = (y, out) => edge(side, y) + side * out;
      blob(ctx, light, [x(-40, 0), -40], [x(-40, 13), -40], [x(660, 13), 660], [x(660, 0), 660]);
      line(ctx, '#ffffff', 1.5, [x(-40, 13), -40], [x(660, 13), 660]);
      if (city.wall) {
        // Flower boxes at the foot of the wall.
        const [leaf, flower] = city.wall;
        blob(ctx, leaf, [x(-40, -7), -40], [x(-40, 1), -40], [x(660, 1), 660], [x(660, -7), 660]);
        for (let y = -34; y < 660; y += 11) disc(ctx, flower, x(y, -3 + ((y * 7) % 5) / 2), y, 1.9);
      }
      for (const y of [120, 300, 480]) {
        ctx.setTransform(...world);
        ctx.translate(x(y, 6.5), y);
        ctx.rotate(side * (Math.PI / 2 - 0.075));
        ctx.fillStyle = '#ffffff';
        ctx.fillText(sign, 0, 4);
      }
      ctx.setTransform(...world);
    }
    draw_crew(ctx);
    if (night) draw_lights(ctx, world);
  }

  // Four pools of light on the court, from the lamps in the corners.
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

  // The court stays bright at night and the stands sink into the dark.
  function draw_lights(ctx, world) {
    ctx.setTransform(...world);
    for (const side of [-1, 1]) blob(ctx, '#05031488', [edge(side, -40), -40], [edge(side, -40) + side * 1200, -40], [edge(side, 660) + side * 1200, 660], [edge(side, 660), 660]);
    fans.forEach((fan, i) => {
      if (i % 9 === 0 && Math.sin(clock * 0.05 + fan.beat) > -0.4) disc(ctx, '#fff6d8', fan.x + 5, fan.y - 8, 1.3);
    });
    draw_lamps(ctx, world);
  }

  // Over the players: on match point the edges go a little darker.
  let gloom = 0;
  function paint_over(ctx, world) {
    gloom = Math.max(0, Math.min(1, gloom + (effects && match_point() ? 0.05 : -0.08)));
    if (!gloom) return;
    ctx.setTransform(...world);
    const paint = ctx.createRadialGradient(300, 300, 250, 300, 300, 620);
    paint.addColorStop(0, '#00000000');
    paint.addColorStop(1, '#000000cc');
    ctx.globalAlpha = gloom;
    ctx.fillStyle = paint;
    ctx.fillRect(-1000, -700, 2600, 2000);
  }

  return { step, paint, paint_over, match_point, rise, fans, calling: () => call > 0 };
}
