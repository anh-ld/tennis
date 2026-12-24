// What television adds after a game: the last point again in slow motion, then a shot map and the momentum.
import { board, cell, dots, ORANGE, write, YELLOW } from './boards.js';

const KEPT = 170; // steps of the last point
const SLOW = 0.5; // steps shown per step
const WAIT = 25; // steps before the replay starts, so that the result is read first
const COURT_W = 180, COURT_H = 360;

export function createTv({ t, players, shadows, court, winner }) {
  const { mcBall, mcBallShadow } = t;
  const clips = [mcBall, mcBallShadow, ...shadows];
  const shots = []; // where each shot of the match came down: { x, y, side }
  const momentum = [0]; // points won minus points lost, after each point
  let film = [];
  let at = 0, waited = 0, state = 'live'; // live, wait, replay, charts

  const inner = (mc) => [...mc._children.values()].find((child) => child._sprite);
  const shoot = () => ({
    players: players.map((mc) => ({ frame: mc._currentframe, inner: inner(mc)?._currentframe, m: [...mc._m], motion: mc.motion })),
    clips: clips.map((clip) => ({ m: [...clip._m], seen: clip._visible })),
  });
  const between = (a, b, part) => a.map((v, i) => v + (b[i] - v) * part);

  function show(position) {
    const [now, next] = [film[Math.floor(position)], film[Math.ceil(position)]];
    const part = position % 1;
    players.forEach((mc, i) => {
      const { frame, inner: pose, m } = now.players[i];
      if (mc._currentframe !== frame) mc.gotoAndStop(frame);
      if (pose) inner(mc)?.gotoAndStop(pose);
      mc._m = between(m, next.players[i].m, part);
      const [a, b] = [now.players[i].motion, next.players[i].motion];
      mc.motion = a && Object.fromEntries(Object.keys(a).map((key) => [key, a[key] + (b[key] - a[key]) * part]));
    });
    clips.forEach((clip, i) => {
      clip._m = between(now.clips[i].m, next.clips[i].m, part);
      clip._visible = now.clips[i].seen;
    });
  }

  return {
    // The match stands still while the television is on.
    on: () => state === 'replay' || state === 'charts',
    replaying: () => state === 'replay',
    state: () => state,
    shots, momentum,
    landed(x, y, side) { shots.push({ x, y, side }); },
    point(won_by) { momentum.push(momentum.at(-1) + (won_by === 0 ? 1 : -1)); },
    new_point() {
      film = [];
      state = 'live';
    },
    game_over() {
      state = 'wait';
      waited = 0;
    },
    step() {
      if (state === 'live') {
        film.push(shoot());
        if (film.length > KEPT) film.shift();
      } else if (state === 'wait' && ++waited > WAIT) {
        state = film.length > 10 ? 'replay' : 'charts';
        at = 0;
      } else if (state === 'replay') {
        show(at);
        at += SLOW;
        if (at <= film.length - 1) return;
        state = 'charts';
        players.forEach((mc, i) => mc.gotoAndStop(i === winner() ? 'win' : 'lose'));
        mcBall._visible = mcBallShadow._visible = false;
      }
    },
    paint(ctx, world) {
      if (state !== 'replay' && state !== 'charts') return;
      ctx.setTransform(...world);
      ctx.globalAlpha = 1;
      if (state === 'replay') {
        cell(ctx, 474, 46, 100, 24);
        if (at % 10 < 6) {
          ctx.fillStyle = '#ff3b30';
          ctx.beginPath();
          ctx.arc(488, 58, 5, 0, 7);
          ctx.fill();
        }
        dots(ctx, 'REPLAY', 500, 64, { size: 17 });
        return;
      }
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
