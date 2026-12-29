// Says why a point ended: by how much a ball was out, or what was wrong with your swing.
import { lettering } from '../ink.js';
import { clamp } from '../util.js';
import { COURT_H, COURT_W, HIT_Z, SERVE_H, service_half } from './physics.js';
import { RESULT_FAULT, RESULT_MISS, RESULT_OUT } from './states.js';

const CM_ALONG = 3.3, CM_ACROSS = 2.3; // to a court unit, as on a real court of 8.23 by 23.77 metres

export function out_by({ mcBall: { vx, vy, side }, rally_cnt, serve_pos }) {
  const serve = rally_cnt <= 1, forward = side === 0 ? -vy : vy;
  if (forward < 0) return 'NET';
  const long = (forward - (serve ? SERVE_H : COURT_H)) * CM_ALONG;
  const [x1, x2] = serve ? service_half(serve_pos, side) : [-COURT_W, COURT_W];
  const wide = Math.max(x1 - vx, vx - x2) * CM_ACROSS;
  const by = Math.max(long, wide);
  return `${long > wide ? 'LONG' : 'WIDE'} ${by < 100 ? `${Math.ceil(by)} CM` : `${(by / 100).toFixed(1)} M`}`;
}

function miss_of({ mcBall, mcPlayer0: { vy, hit_y1, hit_y2 } }) {
  const ahead = mcBall.vy - vy;
  if (ahead < hit_y1) return 'TOO EARLY';
  if (ahead > hit_y2) return 'TOO LATE';
  return mcBall.vh > HIT_Z ? 'TOO HIGH' : 'TOO FAR';
}

// How far inside the lines a ball came down, in the court's units, where below 0 is out, and which way out is from the nearest line.
// Null for a ball that did not cross the net.
export function line_call({ vx, vy, side }, serve, serve_pos) {
  const forward = side === 0 ? -vy : vy, [x1, x2] = serve ? service_half(serve_pos, side) : [-COURT_W, COURT_W];
  if (forward < 0) return null;
  const lines = [[vx - x1, [-1, 0]], [x2 - vx, [1, 0]], [(serve ? SERVE_H : COURT_H) - forward, [0, side === 0 ? -1 : 1]]];
  const [by, away] = lines.reduce((a, b) => (b[0] < a[0] ? b : a));
  return { by, away };
}

export function create_reasons(t) {
  let missed = null; // your last swing that met no ball
  let why = null;
  const say_at = (text, { _x, _y }, below) => { why = { c: text, x: clamp(_x, 55, 545), y: clamp(_y + below, 75, 570) }; };
  return {
    new_point() { why = missed = null; },
    whiffed() { missed = { shot: t.rally_cnt, text: miss_of(t) }; },
    result(res) {
      if (!t.rally_cnt) return; // a toss that nobody hit
      if (res === RESULT_OUT || res === RESULT_FAULT) say_at(out_by(t), t.mcBallShadow, 20);
      else if (res === RESULT_MISS && t.mcBall.side === 1 && missed?.shot === t.rally_cnt) say_at(missed.text, t.mcPlayer0, 24);
    },
    paint(ctx, world) {
      if (!why || !t.play_result) return;
      ctx.setTransform(...world);
      ctx.globalAlpha = 1;
      lettering(ctx, [why], 19);
    },
  };
}
