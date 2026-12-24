import { board, cell, dots, ORANGE, write, YELLOW } from './boards.js';
import { animation, inner } from './figures.js';
import { COURT_H, COURT_W } from './rules.js';
import { clamp } from './util.js';

const KEPT = 170; // steps of the last point
const WAIT = 25; // steps before the replay starts, so that the result is read first
const SLOW = 0.5, SLOWEST = 0.16; // steps of the point shown in one step of the replay, and around the last hit
const CLOSE = 3; // how many steps before and after the last hit are the slowest
const TRAIL = 7;

const mix = (a, b, k) => a + (b - a) * k;

// Which part of a film to show, from which place. A match point is seen again from two more.
// Each cut is { angle, start, end, slow }, with the winner's last hit at the step `last` of the film.
export function direct(film, big, winner) {
  const hits = film.flatMap(({ count }, i) => (i && count > film[i - 1].count ? [i] : []));
  if (!hits.length) return null;
  const last = hits.findLast((i) => film[i].side === winner) ?? hits.at(-1), over = film.findIndex(({ result }, i) => i >= last && result);
  const end = Math.min(film.length - 1, last + 42, Math.max(over < 0 ? film.length - 1 : over, last + 14) + 4);
  const start = Math.max(0, (hits[hits.indexOf(last) - 1] ?? last) - 6), turn = Math.max(start, last - 9);
  const cuts = [{ angle: 'net', start, end: turn, slow: SLOW }, { angle: 'behind', start: turn, end, slow: SLOW }].filter((cut) => cut.end > cut.start);
  if (big) cuts.push({ angle: 'facing', start: last - 7, end: Math.min(end, last + 13), slow: 0.45 }, { angle: 'close', start: last - 5, end: Math.min(end, last + 12), slow: 0.4 });
  for (const it of cuts) it.start = Math.max(0, it.start);
  return { cuts, last };
}

// Where the camera stands for an angle, and what it looks at. back is how far behind the net the hitter is by now. hitter and ball are places at that moment, and way is 1 if the hitter is at the bottom.
export function place(angle, { hitter, ball, way, back = 0 }) {
  const side = hitter.x > 0 ? -1 : 1;
  if (angle === 'behind') return { from: [hitter.x + side * 62, 58, way * Math.min(590, Math.max(Math.abs(hitter.y), back) + 165)], to: [mix(hitter.x, ball.x, 0.6), 30, way * 60], zoom: 0.95 };
  if (angle === 'facing') return { from: [hitter.x * 0.5 - 50 * side, 58, -way * 45], to: [hitter.x + clamp((ball.x - hitter.x) * 0.5, -45, 45), 28 + Math.min(30, ball.h * 0.3), hitter.y], zoom: 1.7 };
  if (angle === 'close') return { from: [hitter.x + side * 95, 20, way * (Math.abs(hitter.y) - 120)], to: [hitter.x - side * 8, 34, hitter.y], zoom: 1.05 };
  return { from: [290, 62, way * -30], to: [ball.x * 0.7, 20 + ball.h * 0.5, ball.y * 0.85], zoom: 1.05 };
}

// make_camera gives the painter of src/camera.js, called once it is needed. big() says whether the match is over.
export function createTv({ t, players, shadows, court, winner, figures, make_camera, big }) {
  const { mcBall, mcBallShadow } = t;
  const shots = []; // where each shot of the match came down: { x, y, side }
  const momentum = [0]; // points won minus points lost, after each point
  let film = [], plan = null, cut = 0, camera = null;
  let at = 0, before = 0, waited = 0, clock = 0, state = 'live'; // live, wait, replay, charts

  const shoot = () => ({
    ball: { x: mcBall.vx, y: mcBall.vy, h: Math.max(0, mcBall.vh), seen: mcBall._visible }, count: t.rally_cnt, side: mcBall.side, result: t.play_result,
    players: players.map((mc) => ({ x: mc.vx, y: mc.vy, plain: animation(mc), frame: inner(mc)?._currentframe ?? 1, motion: mc.motion })),
  });
  const between = (a, b, part) => a && Object.fromEntries(Object.keys(a).map((key) => [key, typeof a[key] === 'number' ? mix(a[key], b[key], part) : a[key]]));
  const moment = (position) => {
    const i = Math.min(film.length - 1, Math.max(0, Math.floor(position))), next = Math.min(film.length - 1, i + 1), part = clamp(position - i, 0, 1);
    return { now: film[i], next: film[next], part };
  };
  const ball_at = (position) => {
    const { now, next, part } = moment(position);
    return between(now.ball, next.ball, part);
  };
  // The camera follows the ball softly.
  const followed = (position) => {
    const sum = { x: 0, y: 0, h: 0 };
    for (let i = -8; i <= 8; i++) for (const key in sum) sum[key] += ball_at(position + i)[key] / 17;
    return sum;
  };

  function draw_replay(ctx, part) {
    const position = mix(before, at, part), { now, next, part: k } = moment(position);
    const cast = players.map((mc, i) => {
      const [a, b] = [now.players[i], next.players[i]];
      const run = a.plain === 'left' || a.plain === 'right';
      const frame = a.frame + (b.plain === a.plain ? (b.frame >= a.frame ? b.frame - a.frame : run ? 1 : 0) * k : 0);
      const { pose, swoosh, kit } = figures[i].filmed({ plain: a.plain, frame, motion: a.motion && between(a.motion, b.motion, k) });
      const [x, y] = [mix(a.x, b.x, k), mix(a.y, b.y, k)], near = i === 0;
      const away = Math.atan2(now.ball.x - x, now.ball.y - y) - (near ? Math.PI : 0);
      const gaze = clamp(Math.atan2(Math.sin(away), Math.cos(away)), -1, 1) * (mc.hand < 0 ? 1 : -1) - (pose.twist ?? 0) * 0.35;
      return { x, y, near, hand: mc.hand, kit, swoosh, pose: { ...pose, gaze } };
    });
    const { side } = film[plan.last], hitter = film[plan.last].players[side];
    const shot = place(plan.cuts[cut].angle, { hitter, ball: followed(position), way: side === 0 ? 1 : -1, back: Math.abs(cast[side].y) });
    const ball = ball_at(position);
    const trail = now.count ? Array.from({ length: TRAIL * 2 }, (_, i) => ball_at(position - (i + 1) / 2)).map(({ x, h, y }) => [x, h + 3.6, y]) : [];
    camera(ctx, shot, { ball: { ...ball, trail }, players: cast, cheer: now.result ? 1 : 0, time: clock + part });
  }

  const hide = (hidden) => [...players, ...shadows, mcBall, mcBallShadow].forEach((clip) => { clip._visible = !hidden; });

  function show_charts() {
    state = 'charts';
    hide(false);
    players.forEach((mc, i) => mc.gotoAndStop(i === winner() ? 'win' : 'lose'));
    mcBall._visible = mcBallShadow._visible = false;
  }

  return {
    on: () => state === 'replay' || state === 'charts',
    replaying: () => state === 'replay',
    landed(x, y, side) { shots.push({ x, y, side }); },
    point(won_by) { momentum.push(momentum.at(-1) + (won_by === 0 ? 1 : -1)); },
    new_point() {
      if (state === 'replay') hide(false); // skipped with Space
      film = [];
      state = 'live';
    },
    // Space at the end of the match, where no new point ends the replay.
    skip() { if (state === 'replay') show_charts(); },
    game_over() {
      state = 'wait';
      waited = 0;
    },
    step() {
      clock++;
      if (state === 'live') {
        film.push(shoot());
        if (film.length > KEPT) film.shift();
      } else if (state === 'wait' && ++waited > WAIT) {
        plan = direct(film, big(), winner());
        state = plan ? 'replay' : 'charts';
        if (!plan) return;
        cut = 0;
        before = at = plan.cuts[0].start;
        hide(true);
      } else if (state === 'replay') {
        const { end, slow } = plan.cuts[cut];
        before = at;
        at += Math.abs(at - plan.last) < CLOSE ? SLOWEST : slow;
        if (at < end) return;
        if (++cut < plan.cuts.length) {
          before = at = plan.cuts[cut].start;
          return;
        }
        show_charts();
      }
    },
    paint(ctx, world, part = 1) {
      if (state !== 'live') camera ??= make_camera(); // while waiting, as the replay must not start with a pause
      if (state !== 'replay' && state !== 'charts') return;
      if (state === 'replay') {
        draw_replay(ctx, part);
        ctx.setTransform(...world);
        ctx.globalAlpha = 1;
        cell(ctx, 474, 46, 100, 24);
        if (clock % 20 < 12) {
          ctx.fillStyle = '#ff3b30';
          ctx.beginPath();
          ctx.arc(488, 58, 5, 0, 7);
          ctx.fill();
        }
        dots(ctx, 'REPLAY', 500, 64, { size: 17 });
        write(ctx, 'Space: skip', 524, 84, { size: 11, align: 'center' });
        return;
      }
      ctx.setTransform(...world);
      ctx.globalAlpha = 1;
      // On the loser's side of the court, so that the winner's celebration stays in view.
      const top = winner() === 0 ? 65 : 410;
      board(ctx, 45, top, 510, 76);
      draw_shots(ctx, 57, top + 18);
      draw_momentum(ctx, 262, top + 18);
    },
  };

  // The court lying on its side, you on the left.
  function draw_shots(ctx, x, y) {
    const [w, h] = [190, 50];
    write(ctx, 'SHOT MAP', x, y - 6, { size: 10.5 });
    write(ctx, 'YOU', x + 118, y - 6, { size: 10.5, color: YELLOW });
    write(ctx, 'THEM', x + 152, y - 6, { size: 10.5, color: ORANGE });
    cell(ctx, x, y, w, h);
    const place = (vx, vy) => [x + w / 2 - (vy / COURT_H) * (w / 2 - 14), y + h / 2 + (vx / COURT_W) * (h / 2 - 7)];
    Object.assign(ctx, { strokeStyle: '#ffffff88', lineWidth: 1 });
    ctx.beginPath();
    for (const [a, b] of [[[-180, -360], [180, -360]], [[180, -360], [180, 360]], [[180, 360], [-180, 360]], [[-180, 360], [-180, -360]], [[-180, 0], [180, 0]], [[-180, -200], [180, -200]], [[-180, 200], [180, 200]], [[0, -200], [0, 200]]]) {
      ctx.moveTo(...place(...a));
      ctx.lineTo(...place(...b));
    }
    ctx.stroke();
    for (const shot of shots) {
      const [px, py] = place(Math.max(-215, Math.min(215, shot.x)), Math.max(-400, Math.min(400, shot.y)));
      ctx.fillStyle = shot.side === 0 ? YELLOW : ORANGE;
      ctx.beginPath();
      ctx.arc(px, py, 1.7, 0, 7);
      ctx.fill();
    }
  }

  function draw_momentum(ctx, x, y) {
    const [w, h] = [281, 50];
    write(ctx, 'MOMENTUM', x, y - 6, { size: 10.5 });
    cell(ctx, x, y, w, h);
    dots(ctx, t.pname[0], x + 6, y + 13, { size: 12 });
    dots(ctx, t.pname[1], x + 6, y + h - 5, { size: 12, color: ORANGE });
    const most = Math.max(4, ...momentum.map(Math.abs));
    const place = (value, i) => [x + 4 + ((w - 8) * i) / Math.max(1, momentum.length - 1), y + h / 2 - (value / most) * (h / 2 - 5)];
    Object.assign(ctx, { strokeStyle: '#ffffff55', lineWidth: 1, lineJoin: 'round' });
    ctx.beginPath();
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x + w, y + h / 2);
    ctx.stroke();
    Object.assign(ctx, { strokeStyle: YELLOW, lineWidth: 2 });
    ctx.beginPath();
    momentum.forEach((value, i) => ctx[i ? 'lineTo' : 'moveTo'](...place(value, i)));
    ctx.stroke();
  }
}
