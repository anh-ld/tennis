// The television: it looks closely at a ball that decided a point near a line. After a game it shows the last point again, the winner from near by, and then the charts of the match.
import { gaze_at } from '../figure/poses.js';
import { board, cell, disc, dots, lettering, line, ORANGE, start, write, YELLOW } from '../ink.js';
import { match_over } from '../score.js';
import { clamp, mix } from '../util.js';
import { LINE, MARK } from './camera.js';
import { COURT_H, COURT_W, SERVE_H } from './physics.js';
import { line_call, out_by } from './reasons.js';
import { RESULT_VOLLEY } from './states.js';

const KEPT = 170; // steps of the last point
const WAIT = 10; // steps before the replay starts
const GUARD = 20; // steps of a replay in which Space does nothing, as it was meant for what was there before
const SLOW = 0.5, SLOWEST = 0.16; // steps of the point shown in one step of the replay, and around the last hit
const CLOSE = 3; // how many steps before and after the last hit are the slowest
const TRAIL = 7;
const CLOSE_CALL = 11; // how near a line a ball must come down for a closer look, in the court's units
const REVIEW = 45, FLY = 20, BEFORE = 6; // steps that the look takes and that the ball flies in it, and steps of the point before the bounce
const REVIEW_GUARD = 8; // steps of it in which Space does nothing
const WINNER = 66; // steps that the winner is shown, long enough for every celebration of src/figure/poses.js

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
  if (angle === 'winner') return { from: [hitter.x - side * 45, 50, hitter.y - way * 150], to: [hitter.x, 40, hitter.y], zoom: 1.15 };
  return { from: [290, 62, way * -30], to: [ball.x * 0.7, 20 + ball.h * 0.5, ball.y * 0.85], zoom: 1.05 };
}

// The place for a look at the mark at (x, y), along the line, from far to near as `near` goes from 0 to 1.
export function place_review({ x, y }, [across], near) {
  const far = mix(230, 58, near), aside = across ? [-across * far * 0.2, -Math.sign(y) * far] : [-(Math.sign(x) || 1) * far, -Math.sign(y) * far * 0.2];
  return { from: [x + aside[0], mix(150, 50, near), y + aside[1]], to: [x, 0, y], zoom: 1.1 };
}

// make_camera gives the painter of src/match/camera.js, called once it is needed.
export function create_tv(t, who, figures, make_camera) {
  const { mcBall, mcBallShadow } = t;
  const players = [t.mcPlayer0, t.mcPlayer1];
  const shots = []; // where each shot of the match came down: { x, y, side }
  const momentum = [0]; // points won minus points lost, after each point
  let film = [], plan = null, cut = 0, camera = null;
  let at = 0, before = 0, waited = 0, shown = 0, clock = 0, state = 'live'; // live, review, wait, replay, winner, charts
  let landed = null; // where the last shot came down
  let call; // that shot, if it decided the point near a line, or null. Undefined until the point is over
  let after_review = null;

  const shoot = () => ({
    ball: { x: mcBall.vx, y: mcBall.vy, h: Math.max(0, mcBall.vh), seen: mcBall._visible }, count: t.rally_cnt, side: mcBall.side, result: t.play_result,
    players: players.map((mc, i) => ({ x: mc.vx, y: mc.vy, ...figures[i].moment() })),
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
    for (let i = -8; i <= 8; i++) {
      const ball = ball_at(position + i);
      for (const key in sum) sum[key] += ball[key] / 17;
    }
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
      const gaze = gaze_at(away, pose, mc.hand < 0, a.plain);
      return { x, y, near, hand: mc.hand, kit, swoosh, pose: { ...pose, gaze } };
    });
    const { side } = film[plan.last], hitter = film[plan.last].players[side];
    const shot = place(plan.cuts[cut].angle, { hitter, ball: followed(position), way: side === 0 ? 1 : -1, back: Math.abs(cast[side].y) });
    const ball = ball_at(position);
    const trail = now.count ? Array.from({ length: TRAIL * 2 }, (_, i) => ball_at(position - (i + 1) / 2)).map(({ x, h, y }) => [x, h + 3.6, y]) : [];
    camera(ctx, shot, { ball: { ...ball, trail }, players: cast, cheer: now.result ? 1 : 0, time: clock + part });
  }

  // The celebration goes by its own time, which starts with its first picture. By the net there is no room for the camera.
  function draw_winner(ctx, part) {
    const way = (i) => (i ? -1 : 1), { game_winner } = t;
    const cast = players.map((mc, i) => {
      const { pose, kit } = figures[i].filmed({ plain: i === game_winner ? who[i].look?.cheer ?? 'fist' : 'lose', frame: 1 });
      return { x: mc.vx, y: way(i) * Math.max(200, Math.abs(mc.vy)), near: i === 0, hand: mc.hand, kit, swoosh: null, pose: { ...pose, gaze: 0 } };
    });
    camera(ctx, place('winner', { hitter: cast[game_winner], way: way(game_winner) }), { ball: { seen: false }, players: cast, cheer: 1, time: clock + part });
  }

  const hide = (hidden) => [...players, t.mcShadow0, t.mcShadow1, mcBall, mcBallShadow].forEach((clip) => { clip._visible = !hidden; });

  function show_charts() {
    state = 'charts';
    camera?.release?.();
    hide(false);
    players.forEach((mc, i) => mc.gotoAndStop(i === t.game_winner ? 'win' : 'lose'));
    mcBall._visible = mcBallShadow._visible = false;
  }

  function start_replay() {
    plan = direct(film, match_over(t.gpoint), t.game_winner);
    state = plan ? 'replay' : 'charts';
    if (!plan) return;
    cut = shown = 0;
    before = at = plan.cuts[0].start;
    hide(true);
  }

  function judge() {
    call = null;
    const line = landed && t.play_result !== RESULT_VOLLEY && line_call(landed.ball, landed.serve, t.serve_pos);
    if (!line || Math.abs(line.by) > CLOSE_CALL) return;
    // The rules go by the middle of the ball, so a ball that is out is drawn clear of the line.
    const out = line.by < 0, clear = out ? LINE / 2 + MARK : 0, [dx, dy] = line.away.map((way) => way * clear);
    call = { from: landed.from, away: line.away, out, why: out ? out_by(t) : '', dx, dy, x: landed.ball.vx + dx, y: landed.ball.vy + dy };
  }

  function end_review() {
    state = 'live';
    camera?.release?.();
    hide(false);
    after_review();
  }

  function draw_review(ctx, world, part) {
    const time = Math.max(0, shown - 1 + part), near = 1 - (1 - Math.min(1, time / (FLY + 6))) ** 2;
    const nudged = (position) => { const { x, y, ...ball } = ball_at(position); return { ...ball, x: x + call.dx, y: y + call.dy }; };
    const position = mix(before, at, part), down = position >= film.indexOf(call.from) + 1;
    const trail = Array.from({ length: TRAIL * 2 }, (_, i) => nudged(position - (i + 1) / 2)).map(({ x, h, y }) => [x, h + 3.6, y]);
    camera(ctx, place_review(call, call.away, near), { ball: { ...nudged(position), trail }, players: [], mark: down && call, time: clock + part });
    start(ctx, world);
    cell(ctx, 474, 46, 100, 24);
    dots(ctx, 'HAWK-EYE', 524, 64, { size: 17, align: 'center' });
    if (shown >= REVIEW_GUARD) {
      cell(ctx, 484, 71, 80, 19);
      write(ctx, 'Space: skip', 524, 84, { size: 11, align: 'center' });
    }
    if (!down) return;
    const pop = 1 + 0.7 * (1 - Math.min(1, (time - FLY) / 5)) ** 2;
    lettering(ctx, [{ c: call.out ? 'OUT' : 'IN!', x: 300, y: 505 }], 64 * pop, { kind: call.out ? true : 'flash' });
    if (call.why) lettering(ctx, [{ c: call.why, x: 300, y: 542 }], 22);
  }

  const won_by = (side) => momentum.push(momentum.at(-1) + (side === 0 ? 1 : -1));

  return {
    on: () => state === 'review' || state === 'replay' || state === 'winner' || state === 'charts',
    replaying: () => state === 'review' || state === 'replay' || state === 'winner',
    bounced() {
      if (mcBall.bound === 1 && !t.play_result) shots.push({ x: mcBall.vx, y: mcBall.vy, side: mcBall.side });
      if (call !== undefined) return;
      if (mcBall.bound === 1 && t.rally_cnt) landed = { from: film.at(-1), ball: { vx: mcBall.vx, vy: mcBall.vy, side: mcBall.side }, serve: t.rally_cnt === 1 };
      if (t.play_result) judge();
    },
    // Takes a closer look, if the last ball needs one, and then goes on.
    review(then) {
      const from = call ? film.indexOf(call.from) : -1;
      if (from < 0) return then();
      state = 'review';
      after_review = then;
      shown = 0;
      before = at = from + 1 - BEFORE;
      hide(true);
    },
    reviewing: () => state === 'review',
    // A press of Space skips it, and must not serve or swing.
    review_takes_space() {
      if (state !== 'review') return false;
      if (shown >= REVIEW_GUARD) shown = REVIEW;
      return true;
    },
    point() { won_by(t.play_winner); },
    left() {
      camera?.release?.();
      camera = null;
    },
    new_point() {
      camera?.release?.();
      film = [];
      landed = null;
      call = undefined;
      state = 'live';
    },
    // Space starts a replay that waits, and skips one that plays. Only from the charts does it go on to the next game.
    takes_space() {
      if (state === 'winner' || (state === 'replay' && shown >= GUARD)) {
        show_charts();
        return true;
      }
      if (state === 'wait') start_replay();
      return state === 'replay';
    },
    game() {
      won_by(t.game_winner);
      state = 'wait';
      waited = 0;
    },
    before_step() {
      clock++;
      if (state === 'review') {
        before = at;
        at += shown < FLY ? BEFORE / FLY : 0.3;
        if (++shown > REVIEW) end_review();
      }
      if (state === 'live') {
        film.push(shoot());
        if (film.length > KEPT) film.shift();
      } else if (state === 'wait' && ++waited > WAIT) start_replay();
      else if (state === 'replay') {
        shown++;
        const { end, slow } = plan.cuts[cut];
        before = at;
        at += Math.abs(at - plan.last) < CLOSE ? SLOWEST : slow;
        if (at < end) return;
        if (++cut < plan.cuts.length) {
          before = at = plan.cuts[cut].start;
          return;
        }
        state = 'winner';
        shown = 0;
      } else if (state === 'winner' && ++shown > WINNER) show_charts();
    },
    paint(ctx, world, part = 1) {
      if (state !== 'live' || call) camera ??= make_camera(); // while waiting, as a replay must not start with a pause
      if (state === 'live' || state === 'wait') return;
      if (state === 'review') return draw_review(ctx, world, part);
      if (state === 'winner') {
        draw_winner(ctx, part);
        start(ctx, world);
        lettering(ctx, [{ c: t.pname[t.game_winner], x: 300, y: 540 }], 52);
        cell(ctx, 484, 71, 80, 19);
        write(ctx, 'Space: skip', 524, 84, { size: 11, align: 'center' });
        return;
      }
      if (state === 'replay') {
        draw_replay(ctx, part);
        ctx.setTransform(...world);
        ctx.globalAlpha = 1;
        cell(ctx, 474, 46, 100, 24);
        if (clock % 20 < 12) disc(ctx, '#ff3b30', 488, 58, 5);
        dots(ctx, 'REPLAY', 500, 64, { size: 17 });
        if (shown >= GUARD) write(ctx, 'Space: skip', 524, 84, { size: 11, align: 'center' });
        return;
      }
      ctx.setTransform(...world);
      ctx.globalAlpha = 1;
      // Beside the score, so that both players stay in view.
      draw_shots(ctx, 14);
      draw_momentum(ctx, 464);
    },
  };

  // The frame of a chart. Gives the place inside it: [x, y, w, h].
  function chart(ctx, x, name) {
    board(ctx, x, 194, 122, 170);
    write(ctx, name, x + 10, 211, { size: 10.5 });
    cell(ctx, x + 10, 218, 102, 122);
    return [x + 10, 218, 102, 122];
  }

  // The court with you at the bottom.
  function draw_shots(ctx, left) {
    const [x, y, w, h] = chart(ctx, left, 'SHOT MAP');
    write(ctx, 'YOU', x, y + h + 15, { size: 10.5, color: YELLOW });
    write(ctx, 'THEM', x + w, y + h + 15, { size: 10.5, color: ORANGE, align: 'right' });
    const place = (vx, vy) => [x + w / 2 + (vx / COURT_W) * 28, y + h / 2 + (vy / COURT_H) * 48];
    Object.assign(ctx, { strokeStyle: '#ffffff88', lineWidth: 1 });
    ctx.beginPath();
    for (const [a, b] of [...[-COURT_H, COURT_H, 0, -SERVE_H, SERVE_H].map((y) => [[-COURT_W, y], [COURT_W, y]]), ...[-COURT_W, COURT_W].map((x) => [[x, -COURT_H], [x, COURT_H]]), [[0, -SERVE_H], [0, SERVE_H]]]) {
      ctx.moveTo(...place(...a));
      ctx.lineTo(...place(...b));
    }
    ctx.stroke();
    for (const shot of shots) {
      disc(ctx, shot.side === 0 ? YELLOW : ORANGE, ...place(clamp(shot.x, -215, 215), clamp(shot.y, -400, 400)), 1.7);
    }
  }

  function draw_momentum(ctx, left) {
    const [x, y, w, h] = chart(ctx, left, 'MOMENTUM');
    dots(ctx, t.pname[0], x + 6, y + 13, { size: 12 });
    dots(ctx, t.pname[1], x + 6, y + h - 5, { size: 12, color: ORANGE });
    const most = Math.max(4, ...momentum.map(Math.abs));
    const place = (value, i) => [x + 4 + ((w - 8) * i) / Math.max(1, momentum.length - 1), y + h / 2 - (value / most) * (h / 2 - 5)];
    line(ctx, '#ffffff55', 1, [x, y + h / 2], [x + w, y + h / 2]);
    line(ctx, YELLOW, 2, ...momentum.map(place));
  }
}
