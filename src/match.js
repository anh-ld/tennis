// The match: rules, ball physics and computer player.
// Ported function by function from the original (reference/scripts/282-frame_1.as), quirks included.
// State lives on the clip `t`, as it did in Flash.
import { call_game, call_score } from './umpire.js';
import { createBrain, level_of } from './brain.js';
import { createMarks } from './marks.js';
import { createFigure } from './figures.js';
import { createMotion } from './motion.js';
import { multiply, recolour } from './player.js';
import { COURTS, EVENTS, HOME, VISITOR } from './players.js';
import { lettering } from './boards.js';
import { score_strip, serve_strip } from './pages.js';
import { paint_ball, paint_ball_shadow, paint_surface } from './court.js';
import { createStadium } from './stadium.js';
import { createTv } from './tv.js';
import { createSky, in_weather, WEATHER } from './weather.js';

// Skill 6 changes nothing, so a neutral match repeats the original's arithmetic.
const NEUTRAL = 6;
const SPREAD_PER_CONTROL = 0.12;
const REACH_PER_NET = 3, POWER_PER_NET = 0.03;
const HEIGHT_PER_SPIN = 0.03, SPEED_PER_SPIN = 0.02;
const TIRED_PER_SHOT = 0.02, TIRED_FLOOR = 0.7; // running lost per shot once a rally is longer than the stamina
const SMASH_H = 70;
const NERVES = 1.25; // the server's spread on a break point
const APPLAUSE_QUIET = 0.3, APPLAUSE_PER_SHOT = 0.05; // volume, up to 1

const COURT_W = 180, COURT_H = 360, SERVE_H = 200;
const SCREEN_OX = 300, SCREEN_OY = 300;
const NET_H = 40, TOSS_H = 50, GRAVITY = 0.8;
const PS_WAIT = 1, PS_STROKE = 3, PS_SERVE = 4, PS_TOSS = 5, PS_FREEZE = 6, PS_AFTER = 7; // player state
const ST_FORE = 1, ST_BACK = 2, ST_SMASH = 3; // stroke type
const HIT_X1_FORE = -10, HIT_X2_FORE = 60;
const HIT_X1_BACK = -60, HIT_X2_BACK = 10;
const HIT_X1_SMASH = -30, HIT_X2_SMASH = 50;
const HIT_Y1 = -120, HIT_Y2 = 80, HIT_Z = 120;
const WM_WAIT = 1, WM_MOVE = 2; // the computer standing or running
const RESULT_FAULT = 1, RESULT_OUT = 2, RESULT_MISS = 3, RESULT_VOLLEY = 4;
// The serve speed shown is the ball's real speed scaled: a typical Serve 1 reads about 130 km/h and Serve 10 about 220.
const KMH_PER_SPEED = 20 / 3, KMH_OFFSET = -53, KMH_FLOOR = 50, KMH_CEILING = 263;
const SND_APPLAUSE_MATCH = 1, SND_APPLAUSE_POINT = 2, SND_HIT = 3, SND_BOUNCE = 4;
const HOT = recolour(() => '#ffc46b'); // the trail of a serve or smash
const SPINNING = recolour(() => '#a8ecff'); // the trail of a shot with a lot of spin
const MUCH_SPIN = 8;
// What each celebration does to the winner's figure, by the steps since it began.
const CHEERS = {
  jump: (n) => ({ up: 22 * Math.abs(Math.sin(n * 0.24)) }),
  fist: (n) => (n % 30 < 14 ? { up: 7 * Math.abs(Math.sin(n * 0.45)), tall: 1 + 0.05 * Math.sin(n * 0.9) } : {}),
  spin: (n) => (n < 42 ? { up: 5, turn: n * 0.3 } : {}),
  bow: (n) => ({ bow: Math.max(0, Math.sin(n * 0.12)) }),
  point: (n) => ({ tall: 1 + 0.08 * Math.max(0, Math.sin(n * 0.15)), turn: 0.7 * Math.sin(n * 0.16) }),
  dance: (n) => ({ side: 9 * Math.sin(n * 0.3), up: 5 * Math.abs(Math.sin(n * 0.3)), turn: 0.8 * Math.sin(n * 0.3) }),
};
const FEET = 9; // how far below its origin a player's drawing stands
const signs_of = ({ name, boards }) => [name, ...boards]; // an exhibition is played in the city known for the court
const FLIP = 8; // steps the score takes to flip over
const BRUSH = 7, SHAKE = 24; // how closely over the net a ball makes it shake, and for how many steps
const NEAR_MISS = 25, ROAR_AFTER = 7; // court units, shots
const LEFT = 37, UP = 38, RIGHT = 39, DOWN = 40, SPACE = 32;

function match(t, movie) {
  const { mcBall, mcBallShadow, mcBound, mcMes, mcNet } = t;
  const players = [t.mcPlayer0, t.mcPlayer1];
  const shadows = [t.mcShadow0, t.mcShadow1];
  const { random } = movie;
  const { season, modern, weather } = t._parent;
  const court = in_weather(t._parent.court, weather);
  const { run = 1, stamina: strength = 0, dull } = weather ? WEATHER[weather.kind] : {};
  const { effects } = movie.settings;
  const event = season && EVENTS[season.event];
  const marks = createMarks({ surface: court.surface, effects });
  const lines = movie.game.shapes[t.mcGround._id].paths.filter(({ stroke }) => stroke);
  const sky = weather && createSky(weather, effects);
  const soft_light = court.night || dull;
  const long_shadows = modern && effects && !soft_light;
  const sun = () => (long_shadows && t.gpoint ? Math.min(5, t.gpoint[0] + t.gpoint[1]) : 0);
  // Players cast their own shape on the court from their feet, away from the sun on the left, in place of the original's
  // disc. The sun sinks from game to game. The lamps of a night match make a short shadow.
  const figures = players.map((mc, i) => createFigure(mc, t._parent.players[i].outfit ? t._parent.players[i] : [HOME, VISITOR][i], i === 0, court.ground?.['#78bf00'] ?? '#78bf00', modern && effects ? mcBall : null));
  players.forEach((mc, i) => { mc.instead = figures[i].paint; });
  const motions = modern && effects ? players.map((mc, i) => createMotion(mc, mcBall, i === 0)) : [];
  if (modern && effects) shadows.forEach((shadow, n) => {
    for (const disc of shadow._children.values()) disc._visible = false;
    shadow.paint = (ctx, world) => {
      if (!players[n]._visible) return;
      const reach = soft_light ? 0.45 : 0.75 + 0.1 * sun();
      const feet = multiply(world, [1, 0, 0, 1, 0, FEET * players[n]._m[3]]);
      ctx.setTransform(...multiply(feet, [1, 0, 0, 0.36, 2, -2]));
      const dark = ctx.createRadialGradient(0, 0, 0, 0, 0, 19);
      dark.addColorStop(0.2, '#0a103088');
      dark.addColorStop(1, '#0a103000');
      ctx.globalAlpha = 1;
      ctx.fillStyle = dark;
      ctx.fillRect(-19, -19, 38, 38);
      figures[n].shadow(ctx, multiply(feet, [1, 0, -reach, 0.42, 0, 0]), '#0a103078');
    };
  });
  const play = (id, volume, heard) => movie.onSound(id, { loops: 1, stop: false, volume, ...heard });
  // Where a sound comes from. The original's were all in the middle.
  const pan_of = (x) => Math.max(-0.7, Math.min(0.7, x / COURT_W / 2));
  const keydata = {};
  let pad_vart, pad_hori, pad_trig;
  // What the table after a game shows. Display only: nothing in the match reads it.
  const stats = [0, 1].map(() => ({ aces: 0, faults: 0, winners: 0, fastest: 0 }));
  let longest = 0;
  const { mcStats } = t;
  // What television shows after a game.
  const tv = modern && effects ? createTv({ t, players, shadows, court, winner: () => t.game_winner }) : null;
  let points = 0, was_behind = false; // for the newspaper
  let brain = null; // the computer's decisions, or null for the original computer
  let expected = false; // it saw your last shot coming
  let missed = null; // your last swing that met no ball
  let why = null; // the text that says why the point ended, and where
  let saw = 0; // steps left of the mark over its head that says so
  let leaving = false; // your ball is going out, so it lets it go
  let running = 0, last_x = 0; // which way you run

  function init_game() {
    t.serve_pos = 1;
    t.play_winner = -1;
    t.fault_cnt = 0;
    t.point = [0, 0];
    t.score_txt = `${t.pname[t.server]} 0 - 0 ${t.pname[t.receiver]}`;
    init_play();
  }

  function init_play() {
    tv?.new_point();
    t.rally_cnt = 0;
    t.play_result = 0;
    why = missed = null;
    mcMes.gotoAndStop('inplay');
    t.rally_txt = '';
    mcStats._visible = false;
    for (let i = 0; i < 2; i++) {
      const mc = players[i];
      mc.vy = COURT_H + 20;
      if (i === 1) mc.vy *= -1;
      if (t.server === i) {
        mc.vx = t.serve_pos * 20;
        start_serve(i);
      } else {
        mc.vx = (t.serve_pos * -COURT_W * 2) / 3;
        mc.stat = PS_WAIT;
        mc.gotoAndStop('wait');
        mc.wm = WM_WAIT;
      }
      if (t.server === 1) mc.vx *= -1;
      player_position(i);
      mc.net_flg = 0;
    }
    if (brain && t.server === 0) {
      players[1].vx += brain.lean(t.serve_pos);
      player_position(1);
    }
    init_ball();
  }

  const game_point = (pn) => t.point[pn] >= 3 && t.point[pn] > t.point[1 - pn];
  const break_point = () => game_point(t.receiver);

  // What a trait can depend on, for the player about to run or hit.
  function situation(pn) {
    const mc = players[pn];
    const serve = t.rally_cnt === 0;
    const volley = volleying();
    return {
      serve,
      first_serve: t.fault_cnt === 0,
      returning: t.rally_cnt === 1,
      shot: t.rally_cnt + 1,
      volley,
      smash: !serve && mc.stroke_type === ST_SMASH,
      fore: !serve && mc.stroke_type === ST_FORE,
      back: !serve && mc.stroke_type === ST_BACK,
      ground: !serve && !volley && mc.stroke_type !== ST_SMASH,
      as_forehand: mc.as_forehand,
      inside: Math.abs(mc.vy) < COURT_H,
      behind_baseline: Math.abs(mc.vy) > COURT_H,
      behind_in_games: t.gpoint[pn] < t.gpoint[1 - pn],
      break_point: break_point(),
      big_point: break_point() || game_point(t.server),
    };
  }

  const effect = (pn, kind) => (players[pn].trait[kind] ? players[pn].trait[kind](situation(pn)) : 1);

  function spread_of(pn) {
    const mc = players[pn];
    const nervous = t._parent.modern && pn === t.server && break_point() && !mc.trait.calm;
    return mc.spread * effect(pn, 'spread') * (nervous ? NERVES : 1);
  }

  // The share of its speed a player has left. It has no neutral stamina, so only modern matches have it.
  function freshness(pn) {
    if (!t._parent.modern) return 1;
    const tired = Math.max(0, t.rally_cnt - players[pn].stamina);
    return Math.max(TIRED_FLOOR, 1 - TIRED_PER_SHOT * tired);
  }
  const run_speed = (pn) => players[pn].footwork * effect(pn, 'run') * freshness(pn) * run;

  function user_action() {
    const mc = players[0];
    switch (mc.stat) {
      case PS_SERVE:
        check_pad();
        if (pad_trig) start_toss(0);
        break;
      case PS_TOSS:
        check_pad();
        mc.cnt++;
        if (mc.cnt > 8 && pad_trig) start_stroke_user();
        if (mc.cnt === 7) start_toss_ball(0);
        break;
      case PS_STROKE:
        mc.cnt++;
        if (mc.cnt === 3 && !check_hit(0) && mcBall.side === 1) missed = { shot: t.rally_cnt, text: miss_of(mc) };
        if (mc.cnt === 3 && check_hit(0)) {
          set_ball_dest_user();
          expected = !!brain && brain.watch(mc, mcBall.dx, t.rally_cnt === 1 ? t.serve_pos : 0);
          if (expected) saw = 18;
          leaving = false;
          const com = players[1];
          if (com.stat === PS_WAIT) {
            com.stat = PS_FREEZE;
            com.cnt = 0;
            com.gotoAndStop('wait');
          }
        }
        break;
      case PS_WAIT:
        check_pad();
        if (pad_vart === 0 && pad_hori === 0) mc.gotoAndStop('wait');
        else {
          mc.vx += pad_hori * run_speed(0);
          mc.vy += pad_vart * run_speed(0);
          if (mc.vy <= 20) mc.vy = 20;
          player_position(0);
          mc.gotoAndStop(pad_hori * mc.hand < 0 ? 'left' : 'right');
        }
        if (pad_trig) start_stroke_user();
    }
  }

  function check_pad() {
    pad_vart = 0;
    if (keydata[DOWN]) pad_vart = 1;
    if (keydata[UP]) pad_vart = -1;
    pad_hori = 0;
    if (keydata[LEFT]) pad_hori = -1;
    if (keydata[RIGHT]) pad_hori = 1;
    pad_trig = keydata[SPACE];
  }

  function start_serve(pn) {
    const mc = players[pn];
    mc.stat = PS_SERVE;
    mc.cnt = 0;
    mc.gotoAndStop('serve');
  }

  function start_toss(pn) {
    const mc = players[pn];
    mc.stat = PS_TOSS;
    mc.gotoAndStop('toss');
    mc.cnt = 0;
  }

  function start_stroke_user() {
    const mc = players[0];
    mc.stat = PS_STROKE;
    mc.cnt = 0;
    swing(mc, mc.hand);
    mc.hit_y1 = HIT_Y1;
    mc.hit_y2 = HIT_Y2;
  }

  // Picks the stroke. side is 1 when the racket arm is towards +x, and -1 mirrors the hit zones.
  function swing(mc, side) {
    const zone = (x1, x2) => (side > 0 ? [x1, x2] : [-x2, -x1]);
    const nx = mcBall.vx + mcBall.ax * 2;
    const [smash1, smash2] = zone(HIT_X1_SMASH, HIT_X2_SMASH);
    if (mcBall.vh > smash_height() && nx > mc.vx + smash1 && nx < mc.vx + smash2) {
      mc.stroke_type = ST_SMASH;
      [mc.hit_x1, mc.hit_x2] = [smash1, smash2];
      mc.gotoAndStop('smash');
    } else if (side * (mcBall.vx + mcBall.ax * 3 - mc.vx) < 0) {
      mc.stroke_type = ST_BACK;
      [mc.hit_x1, mc.hit_x2] = zone(HIT_X1_BACK, HIT_X2_BACK);
      mc.gotoAndStop('back');
    } else {
      mc.stroke_type = ST_FORE;
      [mc.hit_x1, mc.hit_x2] = zone(HIT_X1_FORE, HIT_X2_FORE);
      mc.gotoAndStop('fore');
    }
  }

  // A ball that bounces higher needs more height to be smashed. Height grows with the square of the bounce speed.
  const smash_height = () => (mcBall.bound > 0 ? SMASH_H * mcBall.lift ** 2 : SMASH_H);

  const volleying = () => t.rally_cnt > 0 && mcBall.bound === 0;

  const reach_of = (mc, volley) => (volley ? mc.reach : 0) + (mc.trait.reach ?? 0);

  // Whether a swing started now meets the ball before it bounces. The hit comes three steps on.
  const volley_ahead = () => volleying() && mcBall.vh + 3 * (mcBall.up - mcBall.down - GRAVITY) >= 0;

  // Why your swing met no ball.
  function miss_of(mc) {
    const ahead = mcBall.vy - mc.vy;
    if (ahead < mc.hit_y1) return 'TOO EARLY';
    if (ahead > mc.hit_y2) return 'TOO LATE';
    return mcBall.vh > HIT_Z ? 'TOO HIGH' : 'TOO FAR';
  }

  function check_hit(pn) {
    const mc = players[pn];
    const reach = reach_of(mc, volleying());
    return mcBall.vx >= mc.vx + mc.hit_x1 - reach && mcBall.vx <= mc.vx + mc.hit_x2 + reach
      && mcBall.vy >= mc.vy + mc.hit_y1 && mcBall.vy <= mc.vy + mc.hit_y2
      && mcBall.vh <= HIT_Z;
  }

  // The area a shot aims at, seen by a player shooting up the screen. It is split 3 x 3.
  function target_area() {
    if (t.rally_cnt > 0) return [-COURT_W, COURT_W, -COURT_H, -COURT_H / 3];
    return t.serve_pos > 0 ? [-COURT_W, 0, -SERVE_H, -SERVE_H / 2] : [0, COURT_W, -SERVE_H, -SERVE_H / 2];
  }

  function shot_speed(mc) {
    if (mc.stroke_type === ST_BACK) return mc.backhand;
    if (mc.stroke_type === ST_SMASH) return mc.serve;
    return mc.forehand;
  }

  // A random point in cell (cx, cy) of the target area. A spread above 1 can miss the cell, and the court.
  function land_in(cx, cy, spread) {
    const [x1, x2, y1, y2] = target_area();
    const w = (x2 - x1) / 3;
    const h = (y2 - y1) / 3;
    const rx = random();
    const ry = random();
    return [x1 + w * cx + rx * w + (rx - 0.5) * w * (spread - 1), y1 + h * cy + ry * h + (ry - 0.5) * h * (spread - 1)];
  }

  function set_ball_dest_user() {
    if (mcBall.side === 0) return;
    check_pad();
    const cx = Math.sign(pad_hori) + 1;
    const cy = Math.sign(pad_vart) + 1;
    const [x, y] = land_in(cx, cy, spread_of(0));
    start_move_ball(x, y, 0);
  }

  // Called when a stroke animation ends.
  function start_wait(pn) {
    if (tv?.on()) return;
    const mc = players[pn];
    if (mc.stat === PS_STROKE && mc.stroke_type === ST_SMASH) {
      mc.vy += pn === 1 ? 20 : -20;
      if (pn === 0 && mc.vy < 0) mc.vy = 0;
      if (pn === 1 && mc.vy > 0) mc.vy = 0;
      player_position(pn);
    }
    mc.stat = PS_WAIT;
    mc.gotoAndStop('wait');
    if (pn === 1 && mcBall.vy < mc.vy) {
      mc.stat = PS_AFTER;
      mc.gotoAndStop('win');
    }
    if (pn === 1 && brain) {
      mc.net_flg = brain.attack(mc.netplay + 1) || (mc.net_flg && mc.vy > -230) ? 1 : 0;
      const { x, y } = brain.stand({ you: players[0], foot: run_speed(1), speed: Math.hypot(mcBall.ax, mcBall.ay), at_net: mc.net_flg });
      Object.assign(mc, { wm: WM_MOVE, dest_x: x, dest_y: y });
      return;
    }
    if (mc.net_flg === 0 && mc.netplay > random() * 20) mc.net_flg = 1;
    mc.wm = WM_MOVE;
    mc.dest_x = 0;
    mc.dest_y = -COURT_H;
    if (mc.net_flg) {
      mc.dest_x = mcBall.dx / 3;
      mc.dest_y = -150;
    }
  }

  function move_enemy() {
    const mc = players[1];
    switch (mc.stat) {
      case PS_SERVE:
        mc.cnt++;
        if (mc.cnt > 10) start_toss(1);
        break;
      case PS_TOSS:
        mc.cnt++;
        if (mc.cnt === 7) start_toss_ball(1);
        if (mc.cnt > 22) start_stroke_com();
        break;
      case PS_WAIT:
        if (mc.wm === WM_MOVE) {
          const foot = run_speed(1);
          let arrived = 0;
          let lr = 0;
          if (mc.vy < mc.dest_y - 10) mc.vy += foot;
          else if (mc.vy > mc.dest_y + 10) mc.vy -= foot;
          else arrived++;
          if (arrived === 0) lr = mc.vx > 0 ? 1 : -1;
          if (mc.vx < mc.dest_x - 10) {
            mc.vx += foot;
            lr = -1;
          } else if (mc.vx > mc.dest_x + 10) {
            mc.vx -= foot;
            lr = 1;
          } else arrived++;
          if (arrived === 2) {
            mc.wm = WM_WAIT;
            mc.gotoAndStop('wait');
          } else if (lr) mc.gotoAndStop(lr * mc.hand < 0 ? 'left' : 'right');
          player_position(1);
        }
        if (leaving && mcBall.bound === 0) break;
        if (mcBall.vy + mcBall.ay * 4 < mc.vy && Math.abs(mcBall.vx + mcBall.ax * 4 - mc.vx) < 60 + reach_of(mc, volley_ahead())) start_stroke_com();
        break;
      case PS_STROKE:
        mc.cnt++;
        if (mc.cnt === 3 && check_hit(1)) set_ball_dest_com();
        break;
      case PS_FREEZE:
        mc.cnt++;
        if (brain) {
          if (mc.cnt > brain.react - (expected ? 4 : 0)) chase_ball();
        } else if (mc.cnt > 10) {
          if (mc.vy > mcBall.dy) {
            mc.dest_x = (mcBall.ax / mcBall.ay) * (mc.vy - mcBall.vy) + mcBall.vx;
            mc.dest_y = mc.vy;
          } else {
            mc.dest_x = mcBall.dx + mcBall.ax * 5;
            mc.dest_y = mcBall.dy + mcBall.ay * 5;
          }
          mc.stat = PS_WAIT;
          mc.wm = WM_MOVE;
        }
    }
  }

  function chase_ball() {
    const mc = players[1];
    const { x, y, landing } = brain.chase({
      ball: mcBall, me: mc, foot: run_speed(1), reach: 50 + reach_of(mc, volleying()), fore: mc.forehand > mc.backhand ? mc.hand : -mc.hand,
    });
    leaving = !!landing && lands_out(landing);
    Object.assign(mc, { stat: PS_WAIT, wm: WM_MOVE, dest_x: x, dest_y: y });
    if (leaving) Object.assign(mc, { dest_x: mc.vx, dest_y: mc.vy });
  }

  // Whether your shot will land clearly out. It gives a close one the benefit of the doubt.
  function lands_out({ vx, vy }) {
    const sure = 8;
    if (t.rally_cnt > 1) return Math.abs(vx) > COURT_W + sure || vy < -COURT_H - sure;
    const [x1, x2] = t.serve_pos > 0 ? [-COURT_W, 0] : [0, COURT_W];
    return vx < x1 - sure || vx > x2 + sure || vy < -SERVE_H - sure;
  }

  function start_stroke_com() {
    const mc = players[1];
    mc.stat = PS_STROKE;
    mc.cnt = 0;
    swing(mc, -mc.hand); // the computer faces the other way
    mc.hit_y1 = -HIT_Y2;
    mc.hit_y2 = -HIT_Y1;
  }

  // Its aim: straight from the brain, with the same spread around it as yours.
  function set_ball_dest_brain() {
    const mc = players[1];
    const you = players[0];
    const serve = t.rally_cnt === 0;
    const away = Math.abs(mcBall.vx - mc.vx);
    const strain = serve ? 1 : brain.strain({
      stretch: Math.max(0, away - 30) / 30, late: mc.wm === WM_MOVE ? 1 : 0, tired: 1 - freshness(1),
    });
    const { x, y, pace } = brain.aim({
      you: { vx: you.vx, vy: you.vy, moving: running, foot: run_speed(0), weak: you.forehand > you.backhand ? -you.hand : you.hand },
      spread: spread_of(1) * strain,
      serve_pos: serve ? t.serve_pos : 0,
      second_serve: t.fault_cnt > 0,
      volleying: volleying(),
      try_shot: (dx, dy, slower) => ({ vx: mcBall.vx, vy: mcBall.vy, vh: mcBall.vh, down: 0, spin: mc.spin, kick: effect(1, 'bounce'), ...launch(dx, dy, 1, slower) }),
    });
    start_move_ball(x, y, 1, pace);
  }

  function set_ball_dest_com() {
    if (brain) {
      set_ball_dest_brain();
      return;
    }
    const mc = players[1];
    let cx = Math.floor(random() * 3);
    let cy = Math.floor(random() * 3);
    if (t.rally_cnt > 0) {
      if (mc.tech > random() * 10) cx = players[0].vx < 0 ? 0 : 2;
      if (mc.net_flg) cy = Math.floor(random() * 2);
    }
    const [x, y] = land_in(cx, cy, spread_of(1));
    start_move_ball(-x, -y, 1);
  }

  function player_position(n) {
    const mc = players[n];
    const per = 1 + mc.vy / COURT_H / 10;
    mc._x = SCREEN_OX + mc.vx * per;
    mc._y = SCREEN_OY + mc.vy / 2;
    mc._yscale = 60 * per * mc.build[1];
    mc._xscale = 60 * per * mc.build[0] * mc.hand;
    shadows[n]._x = mc._x;
    shadows[n]._y = mc._y;
  }

  function init_ball() {
    const mc = players[t.server];
    mcBall.ax = 0;
    mcBall.ay = 0;
    mcBall.vx = mc.vx;
    mcBall.vy = mc.vy;
    mcBall.vh = 0;
    mcBall.up = 0;
    mcBall.down = 0;
    mcBall.side = t.server === 0 ? 1 : 0;
    mcBall.spin = NEUTRAL;
    mcBall.kick = 1;
    mcBall.moving = 0;
    mcBall._visible = false;
    mcBallShadow._visible = false;
  }

  function start_toss_ball(pn) {
    const mc = players[pn];
    mcBall.ax = 0;
    mcBall.ay = 0;
    mcBall.vx = mc.vx + (pn === 1 ? -10 : 10) * mc.hand;
    mcBall.vy = mc.vy;
    mcBall.vh = TOSS_H;
    mcBall.up = 10;
    mcBall.down = 0;
    mcBall.side = pn === 0 ? 1 : 0;
    mcBall.bound = 0;
    mcBall.moving = 1;
    mcBall._visible = true;
    mcBallShadow._visible = true;
  }

  // How the ball would leave for (dx, dy). pace below 1 is a softer shot.
  function launch(dx, dy, side, pace) {
    const mc = players[side];
    const factor = (volleying() ? mc.volley : 1) * effect(side, 'speed') * pace;
    const sx = dx - mcBall.vx;
    const sy = dy - mcBall.vy;
    const distance = Math.sqrt(sx * sx + sy * sy);
    const speed = clearing_speed(sx, sy, distance, shot_speed(mc), factor, side);
    const steps = distance / speed;
    const fall = (steps * (steps - 1) * GRAVITY) / 2;
    // Players allow for half of the wind.
    const { x, y } = court.wind ?? { x: 0, y: 0 };
    const allow = (steps + 1) / 4;
    return { ax: sx / steps - x * allow, ay: sy / steps - y * allow, up: (fall - mcBall.vh) / steps, speed };
  }

  function start_move_ball(dx, dy, side, pace = 1) {
    const mc = players[side];
    const { ax, ay, up, speed } = launch(dx, dy, side, pace);
    const bounce = effect(side, 'bounce');
    if (t.rally_cnt === 1 && mcBall.bound === 0) set_result(RESULT_VOLLEY);
    mcBall.side = side;
    mcBall.dx = dx;
    mcBall.dy = dy;
    mcBall.ax = ax;
    mcBall.ay = ay;
    mcBall.up = up;
    mcBall.down = 0;
    mcBall.bound = 0;
    mcBall.spin = mc.spin;
    mcBall.kick = bounce;
    t.rally_cnt++;
    // Shots played after the point is decided do not count.
    if (!t.play_result) {
      if (t.rally_cnt === 1) serve_stats(side, speed);
      t.rally_txt = t.rally_cnt;
      longest = Math.max(longest, t.rally_cnt);
    }
    if (modern) {
      // Harder shots sound deeper and louder.
      const power = Math.min(1, Math.max(0, (speed - 18) / 34));
      play(SND_HIT, 0.65 + 0.35 * power, { pan: pan_of(mcBall.vx), rate: 1.12 - 0.24 * power });
    } else play(SND_HIT);
    burst(t.mcSpark, mc.stroke_type === ST_SMASH ? 1.6 : 1);
    t.mcTrail.colour = mc.stroke_type === ST_SMASH ? HOT : mc.spin >= MUCH_SPIN ? SPINNING : null;
  }

  function serve_stats(side, speed) {
    const kmh = Math.min(KMH_CEILING, Math.max(KMH_FLOOR, Math.round(KMH_OFFSET + KMH_PER_SPEED * speed)));
    t.serve_txt = kmh;
    stats[side].fastest = Math.max(stats[side].fastest, kmh);
  }

  function show_stats() {
    stats.forEach(({ aces, faults, winners, fastest }, i) => {
      Object.assign(mcStats, {
        [`name${i}`]: t.pname[i], [`aces${i}`]: aces, [`faults${i}`]: faults, [`winners${i}`]: winners,
        [`fastest${i}`]: fastest || '-',
      });
    });
    mcStats.longest = longest;
    mcStats._visible = true;
  }

  // A boost never slows a shot, and a penalty never speeds one up.
  function clearing_speed(sx, sy, distance, max_speed, factor, side) {
    // Slow down until the shot clears the net. After 5 tries it goes anyway.
    const original = (max) => {
      let speed;
      for (let i = 0; i < 5; i++) {
        speed = Math.max(max - i * 4, 4);
        if (check_hit_net(sx, sy, speed, distance, side)) break;
      }
      return speed;
    };
    const plain = original(max_speed);
    if (factor === 1) return plain;
    if (factor < 1) return Math.min(plain, original(max_speed * factor));
    // A serve is nearly always too flat to clear the net at any speed, so the search below would drop its boost.
    if (t.rally_cnt === 0) return plain * factor;
    let speed = max_speed * factor;
    while (speed > plain && !check_hit_net(sx, sy, speed, distance, side)) speed--;
    return Math.max(speed, plain);
  }

  // Despite the name, true means the ball clears the net.
  function check_hit_net(sx, sy, speed, distance, side) {
    const steps = distance / speed;
    const fall = (steps * (steps - 1) * GRAVITY) / 2;
    const ay = sy / steps;
    const up = (fall - mcBall.vh) / steps;
    let down = 0;
    let vy = mcBall.vy;
    let vh = mcBall.vh;
    while (true) {
      vh += up - down;
      down += GRAVITY;
      vy += ay;
      if (vh < 0) return false;
      if ((side === 0 && vy < 0) || (side === 1 && vy > 0)) return vh > NET_H + 10;
    }
  }

  function move_ball() {
    if (mcBall.moving !== 1) return;
    mcBall.vh += mcBall.up - mcBall.down;
    if (mcBall.vh < 0) {
      // Surface and spin act at the first bounce. Later ones are as on a hard court.
      const first = mcBall.bound === 0;
      const { height: [hn, hd], speed: [sn, sd] } = first ? court : COURTS.hard;
      const spin = first ? mcBall.spin - NEUTRAL : 0;
      const kick = (1 + HEIGHT_PER_SPIN * spin) * (first ? mcBall.kick : 1);
      const jump = 1 + SPEED_PER_SPIN * spin;
      if (first) mcBall.lift = ((hn * 3) / (hd * 2)) * kick;
      mcBall.up = (((mcBall.down - mcBall.up) * hn) / hd) * kick;
      if (mcBall.up < 1.3) mcBall.moving = 0;
      mcBall.down = 0;
      mcBall.vh = 0;
      mcBall.ax = ((mcBall.ax * sn) / sd) * jump;
      mcBall.ay = ((mcBall.ay * sn) / sd) * jump;
      mcBall.bound++;
      mcBall.vx += mcBall.ax;
      mcBall.vy += mcBall.ay;
      draw_ball();
      mcBound._x = mcBall._x;
      mcBound._y = mcBall._y;
      mcBound.gotoAndStop(2);
      if (mcBall.bound === 1) {
        if (t.rally_cnt <= 1) {
          if (check_out_serve()) set_result(RESULT_FAULT);
        } else if (check_out()) set_result(RESULT_OUT);
      } else if (mcBall.bound === 2) set_result(RESULT_MISS);
      if (modern) {
        const { rate, volume } = court.bounce;
        play(SND_BOUNCE, volume * 0.6 ** (mcBall.bound - 1), { pan: pan_of(mcBall.vx), rate });
      } else play(SND_BOUNCE);
      if (mcBall.bound === 1 && !t.play_result) tv?.landed(mcBall.vx, mcBall.vy, mcBall.side);
      if (mcBall.bound === 1) marks.ball(mcBall._x, mcBall._y, mcBall.ax, mcBall.ay / 2);
      // A ball on a line kicks up chalk instead.
      const chalky = mcBall.bound === 1 && on_line();
      t.mcDust.colour = chalky ? chalk : dust;
      burst(t.mcDust, chalky ? 1.7 : 1);
    } else {
      mcBall.down += GRAVITY;
      if (court.wind && mcBall.bound < 2 && t.rally_cnt) {
        mcBall.ax += court.wind.x;
        mcBall.ay += court.wind.y;
      }
      mcBall.vx += mcBall.ax;
      mcBall.vy += mcBall.ay;
    }
    draw_ball();
  }

  function draw_ball() {
    const per = 1 + mcBall.vy / COURT_H / 10;
    const x = mcBall.vx * per;
    const y = mcBall.vy / 2;
    mcBall._x = SCREEN_OX + x;
    mcBall._y = SCREEN_OY + y - mcBall.vh * per;
    mcBall._xscale = mcBall._yscale = 100 * per;
    mcBallShadow._x = SCREEN_OX + x;
    mcBallShadow._y = SCREEN_OY + y;
  }

  // The effects are drawing only: nothing in the match reads them.
  function burst(clip, size = 1) {
    if (!movie.settings.effects) return;
    clip._xscale = clip._yscale = 100 * size;
    clip._x = mcBall._x;
    clip._y = mcBall._y;
    clip.gotoAndPlay(2);
  }

  function on_line() {
    const { vx, vy } = mcBall;
    const near = (a, b) => Math.abs(a - b) < 7;
    if (t.rally_cnt <= 1) return near(Math.abs(vy), SERVE_H) || near(vx, 0) || near(Math.abs(vx), COURT_W);
    return near(Math.abs(vy), COURT_H) || near(Math.abs(vx), COURT_W);
  }

  // Running on clay leaves small clouds at the feet, and stopping a slide. Running on grass wears it out.
  const feet = players.map((mc) => ({ x: mc.vx, y: mc.vy, ran: 0 }));
  function mark_court() {
    if (!effects || !court.surface) return;
    feet.forEach((foot, i) => {
      const { vx, vy, _x, _y } = players[i];
      const moved = Math.abs(vx - foot.x) + Math.abs(vy - foot.y);
      const [dx, dy] = [vx - foot.x, (vy - foot.y) / 2];
      if (!moved && foot.ran > 5) marks.slide(_x, _y, foot.dx * 2.2, foot.dy * 2.2);
      Object.assign(foot, { x: vx, y: vy, dx, dy, ran: moved && moved < 40 ? foot.ran + 1 : 0 });
      if (foot.ran % 3 === 1) marks.wear(_x, _y);
      if (court.surface !== 1) return;
      if (foot.ran % 10 !== 3) return;
      const cloud = t[`mcStep${i}`];
      Object.assign(cloud, { _x, _y, _xscale: 70, _yscale: 70 });
      cloud.gotoAndPlay(2);
    });
  }

  // A winner's own celebration, played over the original pose until the next point sets the player again.
  const joy = [0, 0], weary = [0, 0];
  function celebrate() {
    players.forEach((mc, i) => {
      const happy = (mc.stat === PS_AFTER || tv?.on()) && mc._currentframe === mc._sprite.labels.win;
      joy[i] = happy ? joy[i] + 1 : 0;
      // Between the points: glad or sorry about the last one, and out of breath after a long one.
      weary[i] = t.play_result ? Math.max(0, weary[i] - 0.006) : Math.max(weary[i] - 0.004, Math.min(1, (t.rally_cnt - 5) / 12));
      const mood = t.play_winner < 0 || tv?.on() ? undefined : t.play_winner === i ? 'fist' : 'lose';
      mc.act = movie.settings.effects ? { mood, weary: Math.max(0, weary[i]) } : null;
      const cheer = CHEERS[mc.look.cheer];
      if (!happy || !cheer || !movie.settings.effects) return;
      const { up = 0, tall = 1, side = 0, ...act } = cheer(joy[i]);
      mc.act = act;
      player_position(i);
      mc._x += side;
      mc._y -= up;
      mc._xscale = 60 * mc.build[0] * mc.hand;
      mc._yscale = 60 * mc.build[1] * tall;
    });
  }

  // The server bounces the ball until the toss.
  let waiting = 0;
  function bounce_ball(ctx, world) {
    const mc = players[t.server];
    if (mc.stat !== PS_SERVE || tv?.on()) return;
    const x = mc._x + (t.server ? -15 : 15) * mc.hand, y = mc._y + 9 * mc._m[3], up = 19 * Math.abs(Math.sin(waiting * 0.2));
    const at = (dy) => multiply(world, [1, 0, 0, 1, x, y - dy]);
    ctx.globalAlpha = 1;
    paint_ball_shadow(ctx, at(0), up);
    ctx.save(); // paint_ball clips
    paint_ball(ctx, at(3 + up), waiting / 9);
    ctx.restore();
  }

  // A ball that brushes the net makes it shake. Only the picture moves.
  let shaking = 0, was_vy = 0;
  function shake_net() {
    const crossed = mcBall.moving === 1 && was_vy * mcBall.vy < 0 && Math.abs(mcBall.vh - NET_H) < BRUSH;
    was_vy = mcBall.vy;
    if (crossed) shaking = SHAKE;
    if (!shaking) return;
    shaking--;
    mcNet._y = SCREEN_OY + 2.6 * (shaking / SHAKE) * Math.sin(shaking * 1.4);
  }

  const path = []; // where the ball was drawn in the last steps, newest first
  function draw_trail() {
    const flying = tv?.replaying() || (mcBall.moving === 1 && t.rally_cnt);
    if (!movie.settings.effects || !mcBall._visible || !flying) path.length = 0;
    else path.unshift([mcBall._x, mcBall._y - 3]);
    path.length = Math.min(path.length, 4);
    for (let i = 0; i < 9; i++) {
      const dot = t.mcTrail[`mcDot${i}`];
      const back = (i + 1) / 3; // three dots to a step, so that they join up
      const [from, to] = [path[Math.floor(back)], path[Math.ceil(back)]];
      dot._visible = !!to;
      if (!to) continue;
      const part = back % 1;
      dot._x = from[0] + (to[0] - from[0]) * part;
      dot._y = from[1] + (to[1] - from[1]) * part;
      dot._xscale = dot._yscale = 90 - 7 * i;
    }
  }

  const ball_outside = (x1, x2, y1, y2) => mcBall.vx < x1 || mcBall.vx > x2 || mcBall.vy < y1 || mcBall.vy > y2;

  function check_out_serve() {
    const left = t.server === 0 ? t.serve_pos > 0 : t.serve_pos <= 0;
    const [x1, x2] = left ? [-COURT_W, 0] : [0, COURT_W];
    return t.server === 0 ? ball_outside(x1, x2, -SERVE_H, 0) : ball_outside(x1, x2, 0, SERVE_H);
  }

  function check_out() {
    return mcBall.side === 0 ? ball_outside(-COURT_W, COURT_W, -COURT_H, 0) : ball_outside(-COURT_W, COURT_W, 0, COURT_H);
  }

  // Where a ball went out and by how much, as on a real court of 8.23 by 23.77 metres.
  function out_by() {
    const serve = t.rally_cnt <= 1, forward = mcBall.side === 0 ? -mcBall.vy : mcBall.vy;
    if (forward < 0) return 'NET';
    const long = (forward - (serve ? SERVE_H : COURT_H)) * 3.3;
    const right = (mcBall.side === 0) === (t.serve_pos <= 0); // the half a serve must land in
    const wide = (serve ? Math.max(Math.abs(mcBall.vx) - COURT_W, right ? -mcBall.vx : mcBall.vx) : Math.abs(mcBall.vx) - COURT_W) * 2.3;
    const by = Math.max(long, wide);
    return `${long > wide ? 'LONG' : 'WIDE'} ${by < 100 ? `${Math.ceil(by)} CM` : `${(by / 100).toFixed(1)} M`}`;
  }

  // Says at the spot why the point ended, until the next one.
  function explain(res) {
    const at = (text, x, y) => { why = { text, x: Math.min(545, Math.max(55, x)), y: Math.min(570, Math.max(75, y)) }; };
    if (res === RESULT_OUT || res === RESULT_FAULT) at(out_by(), mcBallShadow._x, mcBallShadow._y + 20);
    else if (res === RESULT_MISS && mcBall.side === 1 && missed?.shot === t.rally_cnt) at(missed.text, players[0]._x, players[0]._y + 24);
  }

  const say = (text) => { if (modern) movie.onSay(text); };
  function set_result(res) {
    if (t.play_result > 0) return;
    t.play_result = res;
    if (modern) {
      crowd_reacts(res);
      explain(res);
    }
    switch (res) {
      case RESULT_FAULT:
        t.fault_cnt++;
        if (t.fault_cnt === 1) mcMes.mes_txt = 'FAULT';
        else {
          mcMes.mes_txt = 'DOUBLE FAULT';
          t.play_winner = t.receiver;
          stats[t.server].faults++;
        }
        say(t.fault_cnt === 1 ? 'Fault' : 'Double fault');
        mcMes.gotoAndStop('mes');
        break;
      case RESULT_OUT:
        say('Out');
        mcMes.mes_txt = 'OUT';
        t.play_winner = mcBall.side === 0 ? 1 : 0;
        mcMes.gotoAndStop('mes');
        break;
      case RESULT_MISS:
        if (t._parent.match_mode === 1) play(SND_APPLAUSE_POINT, Math.min(1, APPLAUSE_QUIET + APPLAUSE_PER_SHOT * t.rally_cnt));
        t.play_winner = mcBall.side;
        // A second bounce right after the serve: it was never touched.
        stats[mcBall.side][t.rally_cnt === 1 ? 'aces' : 'winners']++;
        start_score();
        break;
      case RESULT_VOLLEY:
        t.play_winner = t.server;
        start_score();
    }
  }

  // Gasps for a near miss, and a roar for a long rally or a game.
  function crowd_reacts(res) {
    if (res === RESULT_OUT) {
      const over = Math.max(Math.abs(mcBall.vx) - COURT_W, Math.abs(mcBall.vy) - COURT_H);
      if (over < NEAR_MISS) movie.onCrowd('gasp');
    } else if (res === RESULT_FAULT && t.fault_cnt === 1) movie.onCrowd('gasp');
    else if (res === RESULT_MISS && t.rally_cnt >= ROAR_AFTER) movie.onCrowd('roar');
  }
  // They hush for a serve, tense up in a rally, and chat between the points.
  let murmur = 0;
  function crowd_murmurs() {
    const { stat } = players[t.server];
    // The closer to the end, the louder.
    const tense = stadium.match_point() ? 0.2 : game_point(0) || game_point(1) ? 0.08 : 0;
    const level = tense + (t.play_result ? 0.34 : stat === PS_SERVE || stat === PS_TOSS ? 0.08 : Math.min(0.4, 0.14 + 0.02 * t.rally_cnt));
    if (level === murmur) return;
    murmur = level;
    movie.onCrowd('level', level);
  }

  // A heartbeat at match point.
  let beating = false;
  function heartbeat() {
    if (stadium.match_point() === beating) return;
    beating = !beating;
    movie.onMood(beating ? 'heart' : '');
  }

  function start_score() {
    const { play_winner, point, pname, server, receiver } = t;
    if (play_winner < 0) {
      init_play();
      return;
    }
    brain?.learn(play_winner === 1);
    point[play_winner]++;
    points++;
    tv?.point(play_winner);
    if (point[play_winner] > 3) {
      if (point[0] === point[1]) t.score_txt = 'DEUCE';
      else if (Math.abs(point[0] - point[1]) > 1) {
        t.game_winner = play_winner;
        t.gpoint[play_winner]++;
        say(call_game(pname[play_winner], t.gpoint[play_winner] >= 3 && Math.abs(t.gpoint[0] - t.gpoint[1]) > 1));
        mcMes.mes_txt = `Game won by ${pname[play_winner]}`;
        mcMes.gotoAndStop('game');
        if (modern) movie.onCrowd('roar');
        was_behind ||= t.gpoint[0] < t.gpoint[1];
        tv?.game_over();
        show_stats();
        players[0].stat = PS_AFTER;
        players[0].gotoAndStop('win');
        return;
      } else t.score_txt = `Advantage ${pname[play_winner]}`;
      mcMes.mes_txt = t.score_txt;
    } else {
      const names = [0, 15, 30, 40];
      const score = `${names[point[server]]} - ${names[point[receiver]]}`;
      t.score_txt = `${pname[server]} ${score} ${pname[receiver]}`;
      mcMes.mes_txt = score;
    }
    say(call_score([point[server], point[receiver]], pname[server], pname[receiver]));
    mcMes.gotoAndStop('score');
    players[1].gotoAndStop(play_winner === 1 ? 'win' : 'lose');
    players[1].stat = PS_AFTER;
  }

  function after_score() {
    t.fault_cnt = 0;
    t.play_winner = -1;
    t.serve_pos = t.serve_pos === 1 ? -1 : 1;
    init_play();
  }

  function after_game_winner() {
    const { gpoint } = t;
    if (gpoint[t.game_winner] >= 3 && Math.abs(gpoint[0] - gpoint[1]) > 1) {
      if (t._parent.match_mode === 1) play(SND_APPLAUSE_MATCH);
      t.score_txt = '';
      if (gpoint[0] > gpoint[1]) {
        t.match_winner = 0;
        if (modern) movie.onMood('fanfare');
        mcMes.gotoAndStop('win');
      } else {
        t.match_winner = 1;
        mcMes.gotoAndPlay('lose');
      }
    } else {
      mcMes.gotoAndStop('inplay');
      [t.server, t.receiver] = [t.receiver, t.server];
      init_game();
    }
  }

  function after_match() {
    const { _parent, pname, gpoint } = t;
    if (!_parent.show_news) go_on();
    else _parent.show_news({
      names: pname, won: t.match_winner === 0, score: gpoint, you: stats[0], them: stats[1],
      longest, points, was_behind, surface: court.surface, night: !!court.night,
    }, go_on);
  }

  function go_on() {
    const { _parent, pname, gpoint } = t;
    if (_parent.match_mode === 1 && t.match_winner === 0) {
      _parent.result_txt[_parent.kaisen] = `${pname[0]} ${gpoint[0]} - ${gpoint[1]} ${pname[1]}`;
      _parent.after_match();
    } else if (_parent.season) _parent.next_event();
    else _parent.gotoAndStop('title');
  }

  Object.assign(t, { start_wait, start_score, after_score, after_game_winner, after_match });
  t.end_match_quit = () => t._parent.gotoAndStop('title');

  t.stop();
  mcNet._y = SCREEN_OY;
  t.pname = [...t._parent.pname];
  const { ground } = court;
  // The score flips over when it changes.
  const score = { old: '', now: '', since: FLIP };
  function flip_score() {
    score.since++;
    if (t.score_txt === score.now) return;
    Object.assign(score, { old: score.now, now: t.score_txt, since: score.now && effects ? 0 : FLIP });
  }
  t.mcScore.paint = (ctx, world, part) => {
    const turn = (score.since + part - 1) / FLIP;
    if (!tv?.on()) sky?.badge(ctx, world);
    if (movie.settings.serve_board) serve_strip(ctx, world, t.serve_txt, t.rally_txt);
    score_strip(ctx, world, turn < 0.5 ? score.old : t.score_txt, turn);
  };
  const dust = recolour(() => court.dust);
  const chalk = recolour(() => '#ffffff');
  t.mcStep0.colour = t.mcStep1.colour = dust;
  const stadium = createStadium({
    t, court, effects, sun, city: event?.city, signs: signs_of(event ?? EVENTS.find((it) => COURTS[it.court] === t._parent.court)),
    kits: [HOME, VISITOR].map((kit, i) => t._parent.players[i].outfit ?? kit.outfit),
  });
  t.mcStadium.paint = (ctx, world) => {
    if (effects) paint_surface(ctx, world, court, lines, weather && WEATHER[weather.kind].tint);
    marks.paint(ctx, world);
    stadium.paint(ctx, world);
  };
  if (effects) {
    for (const round of mcBallShadow._children.values()) round._visible = false;
    mcBallShadow.paint = (ctx, world) => paint_ball_shadow(ctx, world, mcBall.vh);
    mcBall.paint = (ctx, world) => {
      ctx.save();
      paint_ball(ctx, world, (mcBall._x + mcBall._y) / 9);
      ctx.restore();
    };
  }
  const noise = weather && WEATHER[weather.kind].sound;
  if (noise) movie.onSound(noise, { loops: Infinity, stop: false });
  t.onUnload = () => {
    if (modern) movie.onCrowd('level', 0);
    if (noise) movie.onSound(noise, { loops: 0, stop: true });
  };
  t.mcOver.paint = (ctx, world) => {
    if (modern && effects) {
      bounce_ball(ctx, world);
      if (saw) {
        ctx.setTransform(...world);
        ctx.globalAlpha = Math.min(1, saw / 5);
        lettering(ctx, [{ c: '!', x: players[1]._x, y: players[1]._y - 48 - Math.min(6, 18 - saw) }], 26);
        ctx.globalAlpha = 1;
      }
    }
    if (why && t.play_result && !tv?.on()) {
      ctx.setTransform(...world);
      ctx.globalAlpha = 1;
      lettering(ctx, [{ c: why.text, x: why.x, y: why.y }], 19);
    }
    sky?.falling(ctx, world);
    stadium.paint_over(ctx, world);
  };
  if (tv) t.mcTv.paint = tv.paint;
  t.serve_txt = '';
  if (ground) t.mcGround.colour = mcNet.colour = recolour((color) => (color in ground ? ground[color] : color));
  players.forEach((mc, i) => {
    const { skills, trait = {}, left, look = {} } = t._parent.players[i];
    mc.trait = trait;
    mc.hand = left ? -1 : 1;
    mc.look = look;
    mc.build = look.build ?? [1, 1];
    const [forehand, backhand, serve, speed, net, control, spin, stamina] = skills;
    // The original's skills ran from 0 to 9.
    mc.forehand = 20 + (forehand - 1);
    mc.backhand = 20 + 0.5 * (backhand - 1);
    mc.as_forehand = (20 + (backhand - 1)) / mc.backhand; // what counting it like a forehand would add
    mc.serve = 30 + 3 * (serve - 1);
    mc.footwork = 6 + 0.3 * (speed - 1);
    mc.netplay = net - 1;
    mc.tech = control - 1;
    mc.reach = REACH_PER_NET * (net - NEUTRAL);
    mc.volley = 1 + POWER_PER_NET * (net - NEUTRAL);
    mc.spread = 1 + SPREAD_PER_CONTROL * (NEUTRAL - control);
    mc.spin = spin;
    mc.stamina = stamina + strength;
  });
  const level = level_of(movie.settings);
  if (t._parent.modern && level) {
    brain = createBrain({ level, style: t._parent.players[1].style, court, random });
  }
  t.server = 0;
  t.receiver = 1;
  t.gpoint = [0, 0];
  init_game();

  t.onEnterFrame = () => {
    tv?.step();
    if (tv?.on()) {
      if (!tv.replaying()) celebrate();
      else players.forEach((mc) => { mc.act = null; });
      draw_trail();
      stadium.step();
      return;
    }
    user_action();
    running = Math.sign(players[0].vx - last_x);
    last_x = players[0].vx;
    move_enemy();
    move_ball();
    for (const motion of motions) motion.step();
    celebrate();
    draw_trail();
    if (modern && effects) shake_net();
    flip_score();
    mark_court();
    sky?.step();
    saw = Math.max(0, saw - 1);
    waiting = players[t.server].stat === PS_SERVE ? waiting + 1 : 0;
    if (modern) {
      crowd_murmurs();
      heartbeat();
    }
    stadium.step();
  };
  t.onKeyDown = (code) => { keydata[code] = true; };
  t.onKeyUp = (code) => { keydata[code] = false; };
}

export const stop = (t) => t.stop();
const stroke_end = (pn) => (t) => t._parent._parent.start_wait(pn);

// Runs `then` after more than `count` steps.
export function after(t, count, then) {
  let cnt = 0;
  t.stop();
  t.onEnterFrame = () => {
    if (++cnt <= count) return;
    t.onEnterFrame = null;
    then();
  };
}

export const matchScripts = {
  282: { 1: match },
  // The players' animations. 153 is the computer, 253 is you.
  153: { 1: stop },
  253: { 1: stop },
  150: { 8: stop },
  250: { 8: stop },
  574: { 1: stop }, // the dust of a bounce
  575: { 1: stop }, // the spark of a hit
  104: { 21: stroke_end(1) },
  122: { 21: stroke_end(1) },
  139: { 17: stroke_end(1) },
  204: { 21: stroke_end(0) },
  222: { 21: stroke_end(0) },
  239: { 17: stroke_end(0) },
  // The mark where the ball bounced.
  155: {
    1: stop,
    2: (t) => {
      t.stop();
      t._alpha = 100;
      t.onEnterFrame = () => {
        t._alpha -= 10;
        if (t._alpha > 0) return;
        t.onEnterFrame = null;
        t.gotoAndStop(1);
      };
    },
  },
  // The message box.
  275: {
    2: stop,
    8: (t) => after(t, 29, () => t._parent.start_score()),
    13: (t) => after(t, 29, () => {
      t.gotoAndStop('inplay');
      t._parent.after_score();
    }),
    19: (t) => {
      t.after_space = () => t._parent.after_game_winner();
      t.stop();
    },
    25: (t) => {
      t.after_space = () => t._parent.after_match();
      t.stop();
      t.mcSpace.gotoAndStop(1);
    },
    30: (t) => { t.after_space = () => t._parent.after_match(); },
    60: stop,
  },
  265: {
    1: (t) => {
      const { pname, gpoint } = t._parent._parent;
      [t.pname0, t.pname1] = pname;
      [t.gpoint0, t.gpoint1] = gpoint;
    },
  },
};
