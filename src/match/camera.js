// A television camera in the stadium: it draws a moment of the match from any place, with the court as a solid scene.
// Places are [x, height, y] in the court's own units, as in src/match/physics.js: y = 0 is the net and the near baseline is at 360.
// Drawing only.
import { paint_ball } from './court.js';
import { dim, paint_hero, ROOM } from '../figure/hero.js';
import { turf_of } from '../courts.js';
import { LABEL } from '../ink.js';
import { COURT_H, COURT_W, NET_H, SERVE_H } from './physics.js';
import { TALL } from './stage.js';
import { pick, seeded } from '../util.js';
import { sub, dot, unit, cross } from '../vectors.js';

const MOST = 300; // the most pixels a figure is painted tall. A closer one is enlarged, as the light on it costs time for every pixel
const NEAR = 12; // nothing closer than this is drawn
const SIDE = 330, END = 620; // where the walls stand
const WALL = 46, ROWS = 11, STEP = 28, RISE = 19, SEAT = 28;
export const LINE = 5, MARK = 3.4; // how wide the lines are, and half of the mark a ball leaves
const CELL_W = 14, CELL_H = 22; // a fan on the sheet, with a clear edge

// The lens: from where, looking at what. zoom is the picture's height over the height it shows one unit away.
function lens({ from, to, zoom }, width, height) {
  const ahead = unit(sub(to, from)), right = unit(cross(ahead, [0, 1, 0])), up = cross(right, ahead);
  const f = zoom * height;
  const seen = (p) => { const d = sub(p, from); return [dot(d, right), dot(d, up), dot(d, ahead)]; };
  const flat = ([x, y, z]) => [width / 2 + (x * f) / z, height / 2 - (y * f) / z];
  return {
    from, right,
    // Where a place is in the picture, and how many pixels a unit is there, or null behind the camera.
    at(p) {
      const v = seen(p);
      return v[2] < NEAR ? null : [...flat(v), f / v[2]];
    },
    // A flat shape, cut off where it passes the camera.
    shape(ctx, points) {
      const all = points.map(seen), cut = [];
      all.forEach((a, i) => {
        const b = all[(i + 1) % all.length];
        if (a[2] >= NEAR) cut.push(a);
        if ((a[2] >= NEAR) !== (b[2] >= NEAR)) {
          const k = (NEAR - a[2]) / (b[2] - a[2]);
          cut.push(a.map((v, n) => v + (b[n] - v) * k));
        }
      });
      if (cut.length < 3) return;
      ctx.beginPath();
      for (const v of cut) ctx.lineTo(...flat(v));
      ctx.closePath();
      ctx.fill();
    },
  };
}

export function create_camera({ court, signs, climate = {}, fans, fan_sheet }) {
  const random = seeded(31);
  const [light, dark] = court.walls, [inside, outside] = turf_of(court);
  // The fans on a sheet of their own: small, so that they are out of focus, and paler than the players.
  const large = fan_sheet();
  const place_of = new Map([...large.places.values()].map((place, i) => [place, [(i % 32) * CELL_W, Math.floor(i / 32) * CELL_H]]));
  const sheet = document.createElement('canvas');
  [sheet.width, sheet.height] = [32 * CELL_W, Math.ceil(place_of.size / 32) * CELL_H];
  const own = sheet.getContext('2d');
  own.imageSmoothingQuality = 'high';
  for (const [from, [x, y]] of place_of) own.drawImage(large.canvas, ...from, large.wide, large.high, x + 1, y + 1, CELL_W - 2, CELL_H - 2);
  Object.assign(own, { globalCompositeOperation: 'source-atop', globalAlpha: 0.5, fillStyle: dim(light, 0.62) });
  own.fillRect(0, 0, sheet.width, sheet.height);

  // The four stands. place(along, out, height) is a spot on one of them, out from its wall.
  const stands = [
    { long: SIDE, place: (a, out, h) => [a, h, -END - out] }, { long: SIDE, place: (a, out, h) => [-a, h, END + out] },
    { long: END, place: (a, out, h) => [-SIDE - out, h, -a] }, { long: END, place: (a, out, h) => [SIDE + out, h, a] },
  ].map((stand) => {
    const seats = [];
    for (let row = 0; row < ROWS; row++) for (let a = -stand.long - row * STEP; a < stand.long + row * STEP; a += SEAT) {
      if (random() > 0.07) seats.push({ p: stand.place(a + random() * 5, 10 + row * STEP, WALL + 4 + row * RISE), look: place_of.get(large.place_of(pick(fans, random))), beat: random() * 6.3 });
    }
    return { ...stand, seats };
  });

  function paint_stand(ctx, view, { long, place, seats }, cheer, time) {
    const quad = (color, a1, a2, out1, h1, out2, h2) => {
      ctx.fillStyle = color;
      view.shape(ctx, [place(a1, out1, h1), place(a2, out1, h1), place(a2, out2, h2), place(a1, out2, h2)]);
    };
    for (let row = ROWS - 1; row >= 0; row--) {
      const wide = long + (row + 1) * STEP, out = row * STEP, h = WALL + row * RISE;
      quad(dim(row % 2 ? dark : light, 0.5), -wide, wide, out, h, out + STEP, h);
      quad(dim(dark, 0.62), -wide, wide, out + STEP, h, out + STEP, h + RISE);
    }
    for (let i = seats.length - 1; i >= 0; i--) {
      const { p, look: [from_x, from_y], beat } = seats[i];
      const spot = view.at(p);
      if (!spot || spot[0] < -40 || spot[0] > ctx.canvas.width + 40) continue;
      const [x, y, size] = spot, k = size * 1.35;
      ctx.drawImage(sheet, from_x, from_y, CELL_W, CELL_H, x - 10 * k, y - 30 * k - cheer * Math.abs(Math.sin(time * 0.3 + beat)) * 10 * k, 20 * k, 34 * k);
    }
    quad(light, -long, long, 0, 0, 0, WALL);
    quad(dim(light, 1.35), -long, long, 0, WALL, 0, WALL + 3);
    quad('#00000040', -long, long, 0, 0, 0, 7);
    const wide = 200, count = Math.floor((2 * long) / wide);
    for (let i = 0; i < count; i++) {
      const middle = (i - (count - 1) / 2) * wide;
      const [a, b, c] = [[middle, 14], [middle + 10, 14], [middle, 24]].map(([along, h]) => view.at(place(along, 0, h)));
      if (!a || !b || !c || a[2] > ctx.canvas.height / 90) continue; // one right beside the camera is only a blur
      ctx.save();
      ctx.setTransform((b[0] - a[0]) / 10, (b[1] - a[1]) / 10, (a[0] - c[0]) / 10, (a[1] - c[1]) / 10, a[0], a[1]);
      Object.assign(ctx, { font: `24px ${LABEL}`, textAlign: 'center', fillStyle: '#ffffffd8' });
      ctx.fillText(signs[i % signs.length], 0, 0, 150);
      ctx.restore();
    }
  }

  // Scuffs on the ground: { x, y, long, wide, color }.
  const patches = Array.from({ length: 150 }, (_, i) => ({
    x: (random() - 0.5) * 2 * SIDE, y: (random() - 0.5) * 2 * END, long: 1.5 + random() * 6, wide: 1 + random() * 2.5, color: i % 2 ? '#ffffff16' : '#00000014',
  }));
  const oval = (x, y, rx, ry, corners = 9) => Array.from({ length: corners }, (_, i) => [x + rx * Math.cos((i / corners) * 6.283), 0, y + ry * Math.sin((i / corners) * 6.283)]);
  const flat = (x1, y1, x2, y2) => [[x1, 0, y1], [x2, 0, y1], [x2, 0, y2], [x1, 0, y2]];
  function paint_ground(ctx, view) {
    ctx.fillStyle = climate.cover === 'snow' ? '#e8f0fa' : outside;
    view.shape(ctx, flat(-SIDE, -END, SIDE, END));
    ctx.fillStyle = outside;
    if (climate.cover === 'snow') view.shape(ctx, flat(-COURT_W - 36, -COURT_H - 70, COURT_W + 36, COURT_H + 70)); // swept
    ctx.fillStyle = inside;
    view.shape(ctx, flat(-COURT_W, -COURT_H, COURT_W, COURT_H));
    for (const { x, y, long, wide, color } of patches) {
      ctx.fillStyle = color;
      view.shape(ctx, oval(x, y, wide, long));
    }
    if (climate.cover === 'wet') for (const { x, y, wide } of patches.slice(0, 40)) {
      ctx.fillStyle = '#d2e2f040';
      view.shape(ctx, oval(x, y, wide * 8, wide * 6, 20));
    }
    // The stand on the left keeps the sun off.
    ctx.fillStyle = court.night || climate.dull ? '#00000000' : '#0a103030';
    view.shape(ctx, flat(-SIDE, -END, -SIDE + 60, END));
    ctx.fillStyle = '#ffffff';
    const w = LINE / 2;
    for (const side of [-1, 1]) {
      view.shape(ctx, flat(side * COURT_W - w, -COURT_H, side * COURT_W + w, COURT_H));
      view.shape(ctx, flat(-COURT_W, side * COURT_H - w, COURT_W, side * COURT_H + w));
      view.shape(ctx, flat(-COURT_W, side * SERVE_H - w, COURT_W, side * SERVE_H + w));
      view.shape(ctx, flat(-w, side * COURT_H - 12, w, side * COURT_H));
    }
    view.shape(ctx, flat(-w, -SERVE_H, w, SERVE_H));
  }

  function shade(ctx, view, x, y, wide, alpha) {
    ctx.fillStyle = `rgba(8, 12, 40, ${alpha})`;
    view.shape(ctx, oval(x, y, wide, wide * 0.8, 24));
  }

  function paint_net(ctx, view) {
    const long = COURT_W + 26, top = (x) => NET_H - 5 * (1 - Math.abs(x) / long);
    ctx.fillStyle = '#0a103038';
    view.shape(ctx, [[-long, 0, 0], [long, 0, 0], [long, top(long), 0], [0, top(0), 0], [-long, top(long), 0]]);
    ctx.strokeStyle = '#f4f6ff66';
    ctx.beginPath();
    const thread = (a, b) => {
      const [p, q] = [view.at(a), view.at(b)];
      if (p && q) { ctx.moveTo(p[0], p[1]); ctx.lineTo(q[0], q[1]); }
    };
    ctx.lineWidth = 1;
    for (let x = -long; x <= long; x += 6) thread([x, 0, 0], [x, top(x), 0]);
    for (let part = 0; part < 1; part += 1 / 7) for (const side of [-1, 1]) thread([side * long, top(long) * part, 0], [0, top(0) * part, 0]);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    for (const side of [-1, 1]) view.shape(ctx, [[side * long, top(long) + 2, 0], [0, top(0) + 2, 0], [0, top(0) - 4, 0], [side * long, top(long) - 4, 0]]);
    view.shape(ctx, [[-2, 0, 0], [2, 0, 0], [2, top(0), 0], [-2, top(0), 0]]);
    ctx.fillStyle = '#23273c';
    for (const x of [-long, long]) view.shape(ctx, [[x - 3, 0, 0], [x + 3, 0, 0], [x + 3, NET_H + 5, 0], [x - 3, NET_H + 5, 0]]);
  }

  // Where a point of a pose is on the court. near is the player at the bottom.
  const on_court = ({ x, y, hand, near }, [a, b, c = 0]) => [x + (a * hand * (near ? 1 : -1) * TALL) / 100, (-b * TALL) / 100, y + (c * (near ? -1 : 1) * TALL) / 100];

  const close_up = document.createElement('canvas');
  function paint_player(ctx, view, player, time) {
    const { x, y, near, kit, pose, swoosh } = player;
    const spot = view.at([x, 0, y]);
    if (!spot) return;
    if (swoosh) {
      ctx.fillStyle = '#ffffff';
      for (let i = 1; i < swoosh.length; i++) {
        ctx.globalAlpha = 0.5 * (i / swoosh.length) ** 1.6;
        const [[a, b], [c, d]] = [swoosh[i - 1], swoosh[i]].map((ends) => ends.map((p) => on_court(player, p)));
        view.shape(ctx, [a, b, d, c]);
      }
      ctx.globalAlpha = 1;
    }
    const [dx, dy] = [view.from[0] - x, view.from[2] - y], far = Math.hypot(dx, dy);
    // How far the way they face is turned from the camera, to the right of the picture.
    const facing = near ? -1 : 1;
    const yaw = Math.atan2((facing * -dx) / far, (facing * dy) / far);
    const size = Math.min(MOST, TALL * spot[2]), grown = (TALL * spot[2]) / size;
    const foot = [(ROOM.side * size) / 100, (ROOM.above * size) / 100];
    close_up.width = Math.ceil(2 * foot[0]); // also wipes it
    close_up.height = Math.ceil(foot[1] + (ROOM.below * size) / 100);
    paint_hero(close_up.getContext('2d'), ...foot, size, kit, { time, pose, yaw, pitch: Math.atan2(view.from[1] - TALL / 2, far), ground: inside, light: climate.light });
    ctx.drawImage(close_up, spot[0] - foot[0] * grown, spot[1] - foot[1] * grown, close_up.width * grown, close_up.height * grown);
  }

  // now: { ball: { x, y, h, seen, trail }, players, mark, cheer, time }. mark is where a ball came down: { x, y }
  return (ctx, where, { ball, players, mark, cheer = 0, time }) => {
    const { width, height } = ctx.canvas;
    const view = lens(where, width, height);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    const sky = ctx.createLinearGradient(0, 0, 0, height * 0.6);
    for (const [i, color] of (court.night ? ['#070b2a', '#27307a'] : climate.sky ?? ['#3d9df2', '#d4efff']).entries()) sky.addColorStop(i, color);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    const depth = ([x, , y]) => Math.hypot(x - where.from[0], y - where.from[2]);
    for (const stand of stands.toSorted((a, b) => depth(b.place(0, 0, 0)) - depth(a.place(0, 0, 0)))) paint_stand(ctx, view, stand, cheer, time);
    paint_ground(ctx, view);
    if (climate.grade) {
      Object.assign(ctx, { globalCompositeOperation: 'multiply', fillStyle: climate.grade });
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'source-over';
    }
    for (const { x, y } of players) shade(ctx, view, x, y, 17, 0.34);
    if (mark) {
      ctx.fillStyle = '#0a1030c8';
      view.shape(ctx, oval(mark.x, mark.y, MARK, MARK, 24));
    }
    if (ball.seen) shade(ctx, view, ball.x, ball.y, 5, 0.4);
    const things = [{ y: 0, paint: () => paint_net(ctx, view) }, ...players.map((player) => ({ y: player.y, paint: () => paint_player(ctx, view, player, time) }))];
    if (ball.seen) things.push({ y: ball.y, paint: () => {
      ball.trail.forEach(([x, h, y], i) => {
        const spot = view.at([x, h, y]);
        if (!spot) return;
        ctx.fillStyle = `rgba(226, 255, 170, ${0.3 * (1 - i / ball.trail.length)})`;
        ctx.beginPath();
        ctx.arc(spot[0], spot[1], 4.6 * spot[2] * (1 - i / ball.trail.length), 0, 7);
        ctx.fill();
      });
      const spot = view.at([ball.x, ball.h, ball.y]);
      if (spot) paint_ball(ctx, [spot[2], 0, 0, spot[2], spot[0], spot[1]], (ball.x + ball.y) / 9);
    } });
    for (const { paint } of things.toSorted((a, b) => Math.abs(b.y - where.from[2]) - Math.abs(a.y - where.from[2]))) paint();
  };
}
