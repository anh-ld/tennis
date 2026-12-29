// What makes the match look alive, and can be switched off: the ball and its trail, dust, sparks, long shadows and a net that shakes.
import { how_far } from '../figure/poses.js';
import { lettering } from '../ink.js';
import { multiply } from '../movie.js';
import { mix } from '../util.js';
import { paint_ball, paint_ball_shadow } from './court.js';
import { create_motion } from './motion.js';
import { COURT_H, COURT_W, NET_H, SERVE_H, SMASH } from './physics.js';
import { burst, FOOT, NET_Y } from './stage.js';
import { PS_SERVE, PS_STROKE, RESULT_MISS } from './states.js';
import { isEntitled } from '../systems/entitlements.js';

// The trail of a serve or smash, and of a shot with a lot of spin.
const HOT = () => '#ffc46b', SPINNING = () => '#a8ecff', MUCH_SPIN = 8;
const COSMIC = ['#ffd23c', '#ff5fa2', '#46d3ff', '#b6f04a'];
const CHALK = () => '#ffffff';
const DOTS = 9, DOTS_A_STEP = 3; // so close that they join up
const BRUSH = 7, SHAKE = 24; // how closely over the net a ball makes it shake, and for how many steps
const SEEN = 18; // steps of the mark over the computer's head that says it saw your shot coming
const JOLT = 9; // steps that a smash shakes the picture
const HIT_STOP = 2; // steps with the one of the hit, as the picture stands still until the last
const SAVE = 5; // the step of a stroke at which a player at full stretch slides or lands

const hide_drawing = (clip) => { for (const child of clip._children.values()) child._visible = false; };

// The players' own shapes on the court, from their feet away from the sun on the left, in place of the original's discs.
// The sun sinks from game to game, and stands high on a hot day. The lamps of a night match make a short shadow. Under clouds there
// is only a soft one around the feet.
function lay_shadow(clip, mc, i, cast, { night, dull, high, mirror, sun }) {
  hide_drawing(clip);
  let dark = null;
  clip.paint = (ctx, world) => {
    if (!mc._visible) return;
    const reach = night ? 0.45 : (high ? 0.45 : 0.75) + 0.1 * sun();
    const feet = multiply(world, [1, 0, 0, 1, 0, FOOT * mc._m[3]]);
    ctx.setTransform(...multiply(feet, dull ? [1.3, 0, 0, 0.5, 0, -1] : [1, 0, 0, 0.36, 2, -2]));
    if (!dark) {
      dark = ctx.createRadialGradient(0, 0, 0, 0, 0, 19);
      dark.addColorStop(0.2, '#0a103088');
      dark.addColorStop(1, '#0a103000');
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = dark;
    ctx.fillRect(-19, -19, 38, 38);
    if (mirror) cast.mirror(i, ctx, multiply(feet, [1, 0, 0, -0.75, 0, 0]));
    if (!dull) cast.shadow(i, ctx, multiply(feet, [1, 0, -reach, 0.42, 0, 0]), high ? '#0a103098' : '#0a103078');
  };
}

// light is { night, dull, high, mirror, sun() }, as in src/match/picture.js.
export function create_effects(t, court, played, cast, light) {
  const { mcBall, mcBallShadow, mcNet, mcTrail, mcDust, mcSpark } = t;
  const players = [t.mcPlayer0, t.mcPlayer1], clouds = [t.mcStep0, t.mcStep1];
  const motions = players.map((mc, i) => create_motion(mc, mcBall, i === 0, played));
  const dust = () => court.dust;
  const path = []; // where the ball was drawn in the last steps, newest first
  let shaking = 0, was_vy = 0;
  let jolt = 0, played_on = false;
  t.jolt = () => jolt / JOLT;
  // A smash, an ace or a save holds the picture for a step. Only the picture: the match and the keys go on.
  let hit_stop = 0;
  t.hit_stop = () => hit_stop > 0;
  let saw = 0; // steps left of that mark
  let waiting = 0; // steps the server has bounced the ball

  [t.mcShadow0, t.mcShadow1].forEach((clip, i) => lay_shadow(clip, players[i], i, cast, light));
  hide_drawing(mcBallShadow);
  mcBallShadow.paint = (ctx, world) => paint_ball_shadow(ctx, world, mcBall.vh);
  mcBall.paint = (ctx, world) => paint_ball(ctx, world, (mcBall._x + mcBall._y) / 9);

  function on_line() {
    const { vx, vy } = mcBall;
    const near = (a, b) => Math.abs(a - b) < 7;
    if (t.rally_cnt <= 1) return near(Math.abs(vy), SERVE_H) || near(vx, 0) || near(Math.abs(vx), COURT_W);
    return near(Math.abs(vy), COURT_H) || near(Math.abs(vx), COURT_W);
  }

  function shake_net() {
    if (mcBall.moving === 1 && was_vy * mcBall.vy < 0 && Math.abs(mcBall.vh - NET_H) < BRUSH) shaking = SHAKE;
    was_vy = mcBall.vy;
    if (!shaking) return;
    shaking--;
    mcNet._y = NET_Y + 2.6 * (shaking / SHAKE) * Math.sin(shaking * 1.4);
  }

  function dust_of_saves() {
    players.forEach((mc, i) => {
      if (mc.stat !== PS_STROKE || mc.cnt !== SAVE || mc.stroke_type === SMASH || !mc.motion.met || how_far(mc.motion) < 0.5) return;
      burst(clouds[i], { _x: mc._x + Math.sign(mc.motion.x) * mc.hand * (i ? -1 : 1) * 24, _y: mc._y }, 130, 110);
    });
  }

  function draw_trail() {
    if (mcBall._visible && mcBall.moving === 1 && t.rally_cnt) path.unshift([mcBall._x, mcBall._y - 3]);
    else path.length = 0;
    path.length = Math.min(path.length, DOTS / DOTS_A_STEP + 1);
    for (let i = 0; i < DOTS; i++) {
      const dot = mcTrail[`mcDot${i}`];
      const back = (i + 1) / DOTS_A_STEP;
      const [from, to] = [path[Math.floor(back)], path[Math.ceil(back)]];
      dot._visible = !!to;
      if (!to) continue;
      [dot._x, dot._y] = [0, 1].map((n) => mix(from[n], to[n], back % 1));
      dot._xscale = dot._yscale = 90 - 7 * i;
    }
  }

  function bounce_before_serve(ctx, world) {
    const mc = players[t.server];
    if (mc.stat !== PS_SERVE) return;
    const x = mc._x + (t.server ? -15 : 15) * mc.hand, y = mc._y + FOOT * mc._m[3], up = 19 * Math.abs(Math.sin(waiting * 0.2));
    const at = (dy) => multiply(world, [1, 0, 0, 1, x, y - dy]);
    paint_ball_shadow(ctx, at(0), up);
    paint_ball(ctx, at(3 + up), waiting / 9);
  }

  return {
    struck({ side }) {
      const smash = players[side].stroke_type === SMASH;
      if (smash && t.rally_cnt > 1) jolt = JOLT; // not a serve, which is struck in the same way
      const { motion } = players[side], saved = !smash && motion?.met && how_far(motion) > 0.5;
      if (jolt === JOLT || saved) hit_stop = HIT_STOP;
      burst(mcSpark, mcBall, smash ? 160 : saved ? 65 : 100);
      const cosmic = isEntitled('custom_ball_trails') && t.rally_cnt >= 5 ? () => COSMIC[t.rally_cnt % COSMIC.length] : null;
      mcTrail.tint = smash ? HOT : cosmic ?? (mcBall.spin >= MUCH_SPIN ? SPINNING : null);
    },
    result(res) { if (res === RESULT_MISS && t.rally_cnt === 1) hit_stop = HIT_STOP; }, // an ace
    expected() { saw = SEEN; },
    bounced() {
      const chalky = mcBall.bound === 1 && on_line();
      mcDust.tint = chalky ? CHALK : dust;
      burst(mcDust, mcBall, chalky ? 170 : 100);
    },
    moved() {
      played_on = true;
      for (const motion of motions) motion.step();
      shake_net();
      dust_of_saves();
      saw = Math.max(0, saw - 1);
      waiting = players[t.server].stat === PS_SERVE ? waiting + 1 : 0;
    },
    step() {
      jolt = Math.max(0, jolt - 1);
      hit_stop = Math.max(0, hit_stop - 1);
      draw_trail();
      // Once a point is over the match stands still, but a player in the middle of a hop still lands.
      if (!played_on) for (const motion of motions) motion.step();
      played_on = false;
    },
    paint(ctx, world) {
      bounce_before_serve(ctx, world);
      if (!saw) return;
      const { _x, _y } = players[1];
      ctx.setTransform(...world);
      ctx.globalAlpha = Math.min(1, saw / 5);
      lettering(ctx, [{ c: '!', x: _x, y: _y - 48 - Math.min(6, SEEN - saw) }], 26);
      ctx.globalAlpha = 1;
    },
  };
}
