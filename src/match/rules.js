// The rules of a match, the computer player and what the keys do. It only tells what happens: how that looks and sounds
// is for the others in this folder.
// Ported function by function from the original Flash game, quirks included.
// State lives on the clip `t`, as it did in Flash.
import { how_far } from "../figure/reach.js";
import { DOWN, LEFT, RIGHT, SPACE, UP } from "../keys.js";
import { game_point, match_over, points_text } from "../score.js";
import { create_brain } from "./brain.js";
import {
  airborne_at_hit,
  BACK,
  COURT_H,
  COURT_W,
  flight,
  FORE,
  HIT_Y1,
  HIT_Y2,
  is_out,
  landing_box,
  launch,
  meets,
  move,
  NEAREST,
  NEUTRAL,
  SERVE_FROM,
  SMASH,
  stroke_at,
  SWING,
  target_area,
  TOSS_AT,
  WIDEST,
} from "./physics.js";
import { LIFT, NET_Y, place_ball, place_player, TALL } from "./stage.js";
import {
  PS_AFTER,
  PS_FREEZE,
  PS_SERVE,
  PS_STROKE,
  PS_TOSS,
  PS_WAIT,
  RESULT_FAULT,
  RESULT_MISS,
  RESULT_OUT,
  RESULT_VOLLEY,
} from "./states.js";

// A neutral skill changes nothing, so a neutral match repeats the original's arithmetic.
const SPREAD_PER_CONTROL = 0.12;
const REACH_PER_NET = 3,
  POWER_PER_NET = 0.03;
const TIRED_PER_SHOT = 0.02,
  TIRED_FLOOR = 0.7; // running lost per shot once a rally is longer than the stamina
const LOB = 0.55; // how fast your lob is, next to a normal shot
const LOB_OVER = 250; // how near the net the computer must be for it
const TURN = 14; // steps the computer needs to turn round and run back after a lob
const DIVE = 60; // how much further to the side a dive gets the computer
const GET_UP = 4,
  SLOW = 48; // after the stroke it needs these steps to stand up, and then these to run at full speed again
const BARELY = 18; // it also dives for a ball that is this near the end of its reach
const SAVED = 0.45; // the speed a shot loses in a save at full stretch
const NERVES = 1.25; // the server's spread on a break point

const TOSS_H = 50;
const TOP_H = 114; // a serve hit this high is at the top of the toss, which goes up to 118: 7 of the 21 steps in which Space serves
// What that gives: more speed on a first serve, and on a second one a safe place and a high bounce for a little speed.
const FIRST_PACE = 1.08,
  SECOND_PACE = 0.94,
  SECOND_KICK = 1.2,
  SECOND_SPREAD = 0.4;
const WM_WAIT = 1,
  WM_MOVE = 2; // the computer standing or running

// skills are eight numbers, from 1 to 10. The original's ran from 0 to 9.
function prepare_player(mc, { skills, trait = {}, left, look }, more_stamina) {
  const [forehand, backhand, serve, speed, net, control, spin, stamina] =
    skills;

  Object.assign(mc, {
    trait,
    hand: left ? -1 : 1,
    build: look?.build ?? [1, 1],
    forehand: 20 + (forehand - 1),
    backhand: 20 + 0.5 * (backhand - 1),
    serve: 30 + 3 * (serve - 1),
    footwork: 6 + 0.3 * (speed - 1),
    netplay: net - 1,
    tech: control - 1,
    reach: REACH_PER_NET * (net - NEUTRAL),
    volley: 1 + POWER_PER_NET * (net - NEUTRAL),
    spread: 1 + SPREAD_PER_CONTROL * (NEUTRAL - control),
    spin,
    stamina: stamina + more_stamina,
  });
  mc.as_forehand = (20 + (backhand - 1)) / mc.backhand; // what counting it like a forehand would add
}

// players, opponent and memory are the fixture's (src/match/match.js). court is the court as it plays in the weather,
// from in_weather() in src/match/weather.js. held() says whether a replay or a closer look holds the match still.
// tell(event, ...) is called with
//   new_point; struck, { side, speed, perfect, aimed }, where perfect is a serve at the top of the toss, and aimed yours with an arrow held; whiffed: you swung and hit nothing; expected: the computer saw your shot coming; dived: it throws itself at a ball that passes it; bounced;
//   result, res: a ball decided it, before anyone gets the point; point, or game in its place: the winner has got it; match_over;
//   before_step; moved: the match has gone on by a step; step: a step is over, also one that was held.
// src/match/match.js adds left: the match is taken off the stage.
export function create_rules(
  t,
  { players: who, court, opponent, memory },
  { random, tell, held, on_end },
) {
  const { mcBall, mcBallShadow, mcBound, mcMes } = t;
  const players = [t.mcPlayer0, t.mcPlayer1];
  const shadows = [t.mcShadow0, t.mcShadow1];
  const { run = 1, stamina = 0 } = court;
  const calm = { ...court, wind: null };
  const keydata = {};
  let pad_vart, pad_hori, pad_trig;
  let expected = false; // the computer saw your last shot coming
  let leaving = false; // your ball is going out, so it lets it go
  let lobbed = false; // your last shot was a lob
  let dives; // whether it dives for your last shot: undefined until that is needed
  let running = 0,
    last_x = 0; // which way you run

  players.forEach((mc, i) => prepare_player(mc, who[i], stamina));
  const brain =
    opponent &&
    create_brain({
      opponent,
      style: who[1].style,
      court,
      random,
      memory,
    });

  t.pname = who.map(({ name }) => name);
  t.server = 0;
  t.receiver = 1;
  t.gpoint = [0, 0];

  function init_game() {
    t.between_games = false;
    t.serve_pos = 1;
    t.play_winner = -1;
    t.fault_cnt = 0;
    t.point = [0, 0];
    init_play();
  }

  function init_play() {
    tell("new_point");
    t.rally_cnt = 0;
    t.play_result = 0;
    mcMes.gotoAndStop("inplay");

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
        mc.gotoAndStop("wait");
        mc.wm = WM_WAIT;
      }

      if (t.server === 1) mc.vx *= -1;
      player_position(i);
      mc.net_flg = 0;
    }

    if (brain && t.server === 0) {
      players[1].vx += brain.lean(t.serve_pos);
      players[1].vy = -COURT_H - brain.return_depth(t.fault_cnt > 0);
      player_position(1);
    }

    players[1].dive = players[1].down = 0;
    init_ball();
  }

  const break_point = () => game_point(t.point, t.receiver);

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
      smash: !serve && mc.stroke_type === SMASH,
      fore: !serve && mc.stroke_type === FORE,
      back: !serve && mc.stroke_type === BACK,
      ground: !serve && !volley && mc.stroke_type !== SMASH,
      as_forehand: mc.as_forehand,
      inside: Math.abs(mc.vy) < COURT_H,
      behind_baseline: Math.abs(mc.vy) > COURT_H,
      behind_in_games: t.gpoint[pn] < t.gpoint[1 - pn],
      break_point: break_point(),
      big_point: break_point() || game_point(t.point, t.server),
    };
  }

  const effect = (pn, kind) =>
    players[pn].trait[kind] ? players[pn].trait[kind](situation(pn)) : 1;

  function spread_of(pn) {
    const mc = players[pn];
    const nervous = pn === t.server && break_point() && !mc.trait.calm;

    return mc.spread * effect(pn, "spread") * (nervous ? NERVES : 1);
  }

  // The share of its speed a player has left.
  function freshness(pn) {
    const tired = Math.max(0, t.rally_cnt - players[pn].stamina);

    return Math.max(TIRED_FLOOR, 1 - TIRED_PER_SHOT * tired);
  }

  const run_speed = (pn) =>
    players[pn].footwork * effect(pn, "run") * freshness(pn) * run;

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
        if (mc.cnt > SERVE_FROM && pad_trig) start_stroke_user();
        if (mc.cnt === TOSS_AT) start_toss_ball(0);
        break;
      case PS_STROKE:
        mc.cnt++;
        if (mc.cnt < SWING) plan_user();
        if (mc.cnt !== SWING) break;

        if (!check_hit(0)) {
          if (mcBall.side === 1) tell("whiffed");
          break;
        }

        set_ball_dest_user();
        expected =
          !!brain &&
          brain.watch(mc, mcBall.dx, t.rally_cnt === 1 ? t.serve_pos : 0);
        if (expected) tell("expected");
        dives = undefined;
        leaving = false;

        if (players[1].stat === PS_WAIT) {
          players[1].stat = PS_FREEZE;
          players[1].cnt = 0;
          players[1].gotoAndStop("wait");
        }

        break;
      case PS_WAIT:
        check_pad();

        if (pad_vart === 0 && pad_hori === 0) mc.gotoAndStop("wait");
        else {
          mc.vx += pad_hori * run_speed(0);
          mc.vy += pad_vart * run_speed(0);
          if (mc.vy <= NEAREST) mc.vy = NEAREST;
          player_position(0);
          mc.gotoAndStop(pad_hori * mc.hand < 0 ? "left" : "right");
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
    mc.gotoAndStop("serve");
  }

  function start_toss(pn) {
    const mc = players[pn];

    if (pn === 1) mc.on_top = !!brain && random() < brain.top_serves; // the computer always hits at the same moment, so this stands for it
    mc.stat = PS_TOSS;
    mc.gotoAndStop("toss");
    mc.cnt = 0;
  }

  // side is 1 when the racket arm is towards +x.
  function start_stroke(mc, side) {
    mc.stat = PS_STROKE;
    mc.cnt = 0;
    Object.assign(mc, stroke_at(mcBall, mc.vx, side));
    mc.gotoAndStop(
      { [FORE]: "fore", [BACK]: "back", [SMASH]: "smash" }[mc.stroke_type],
    );
  }

  function start_stroke_user() {
    const mc = players[0];

    start_stroke(mc, mc.hand);
    mc.hit_y1 = HIT_Y1;
    mc.hit_y2 = HIT_Y2;
    plan_user();
  }

  // A plan is where a shot is meant to go, and the ball that would leave for there. Only the figures read it (src/match/motion.js).
  // Yours is where the arrows point now, and soft with Down.
  function plan_shot(side, { x, y, pace, kick, soft = false }) {
    const mc = players[side],
      met = flight(mcBall, court, SWING - mc.cnt + 1).at(-1);

    mc.plan = {
      x,
      y,
      soft,
      shot:
        t.rally_cnt > 0
          ? { ...met, ...shot_to(x, y, side, pace, kick, met), bound: 0 }
          : null,
    };
  }

  function plan_user() {
    const [x1, x2, near, far] = target_area(t.rally_cnt === 0, t.serve_pos, 0);

    check_pad();
    plan_shot(0, {
      x: (x1 + x2) / 2 + (pad_hori * (x2 - x1)) / 3,
      y: -(near + far) / 2 + (pad_vart * (far - near)) / 3,
      soft: pad_vart > 0,
    });
  }

  const volleying = (ball = mcBall) => t.rally_cnt > 0 && ball.bound === 0;

  const top_serve = (side, ball) =>
    t.rally_cnt === 0 && (side === 1 ? players[1].on_top : ball.vh >= TOP_H);
  const serve_spread = (side, ball) =>
    top_serve(side, ball) && t.fault_cnt ? SECOND_SPREAD : 1;

  const reach_of = (mc, volley) =>
    (volley ? mc.reach : 0) + (mc.trait.reach ?? 0);

  const check_hit = (pn) =>
    meets(mcBall, players[pn], reach_of(players[pn], volleying()));

  // A random point in cell (cx, cy) of the target area, split 3 x 3, for a player shooting up the screen.
  // A spread above 1 can miss the cell, and the court.
  function land_in(cx, cy, spread) {
    const [x1, x2, near, far] = target_area(t.rally_cnt === 0, t.serve_pos, 0);
    const w = (x2 - x1) / 3;
    const h = (far - near) / 3;
    const rx = random();
    const ry = random();

    return [
      x1 + w * cx + rx * w + (rx - 0.5) * w * (spread - 1),
      -far + h * cy + ry * h + (ry - 0.5) * h * (spread - 1),
    ];
  }

  function set_ball_dest_user() {
    if (mcBall.side === 0) return;
    check_pad();
    const cx = Math.sign(pad_hori) + 1;
    const cy = Math.sign(pad_vart) + 1;
    const [x, y] = land_in(cx, cy, spread_of(0) * serve_spread(0, mcBall));

    // A deep shot goes high over a computer that has come to the net.
    lobbed =
      !!brain &&
      t.rally_cnt > 0 &&
      players[0].stroke_type !== SMASH &&
      pad_vart < 0 &&
      players[1].vy > -LOB_OVER;
    start_move_ball(x, y, 0, lobbed ? LOB : 1);
  }

  function start_wait(pn) {
    if (t.between_games) return;
    const mc = players[pn];

    if (mc.stat === PS_STROKE && mc.stroke_type === SMASH) {
      mc.vy += pn === 1 ? 20 : -20;
      if (pn === 0 && mc.vy < 0) mc.vy = 0;
      if (pn === 1 && mc.vy > 0) mc.vy = 0;
      player_position(pn);
    }

    mc.stat = PS_WAIT;
    mc.gotoAndStop("wait");
    if (pn === 1 && mcBall.vy < mc.vy) mc.stat = PS_AFTER; // the ball is past it, and whose point that is comes later

    if (pn === 1 && brain) {
      mc.net_flg =
        brain.attack(mc.netplay + 1) || (mc.net_flg && mc.vy > -230) ? 1 : 0;
      const { x, y } = brain.stand({
        you: players[0],
        foot: run_speed(1),
        speed: Math.hypot(mcBall.ax, mcBall.ay),
        at_net: mc.net_flg,
      });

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
        if (mc.cnt === TOSS_AT) start_toss_ball(1);
        if (mc.cnt > 22) start_stroke_com();
        break;

      case PS_WAIT: {
        if (mc.down > 0 && --mc.down >= SLOW) break;
        if (mc.wm === WM_MOVE) run_to_dest(mc);
        if (leaving && mcBall.bound === 0) break;
        const volley = volleying() && airborne_at_hit(mcBall);

        if (mcBall.vy + mcBall.ay * (SWING + 1) >= mc.vy) break;
        const off = mcBall.vx + mcBall.ax * (SWING + 1) - mc.vx,
          short = Math.abs(off) - WIDEST - reach_of(mc, volley);

        if (
          short > -BARELY &&
          short < DIVE &&
          mcBall.vy > mc.vy &&
          may_dive(mc, volley)
        ) {
          start_stroke_com();
          mc.dive = (Math.sign(off) * Math.max(4, short + 8)) / SWING;
          mc.down = GET_UP + SLOW;
          tell("dived");
        } else if (short < 0) start_stroke_com();
        break;
      }

      case PS_STROKE:
        mc.cnt++;

        if (mc.dive && mc.cnt <= SWING) {
          mc.vx += mc.dive;
          player_position(1);
        }

        if (mc.cnt === SWING && check_hit(1)) set_ball_dest_com();
        break;

      case PS_FREEZE:
        mc.cnt++;

        if (brain) {
          if (
            mc.cnt >
            brain.react -
              (expected ? 4 : 0) +
              (lobbed ? TURN : 0) +
              Math.max(0, mc.down - SLOW)
          ) {
            mc.down = Math.min(mc.down, SLOW);
            chase_ball();
          }
        } else if (mc.cnt > 10) {
          if (mc.vy > mcBall.dy) {
            mc.dest_x =
              (mcBall.ax / mcBall.ay) * (mc.vy - mcBall.vy) + mcBall.vx;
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

  // Not for a serve, so that an ace stays an ace, nor for a ball above its head or one that bounces twice before the racket is there.
  function may_dive(mc, volley) {
    const chance = brain?.dives[mc.net_flg ? 0 : 1];

    if (
      !chance ||
      mc.down ||
      t.rally_cnt < 2 ||
      t.play_result ||
      mcBall.vh > 100 ||
      (!volley && mcBall.bound !== 1)
    )
      return false;
    if (
      flight(mcBall, court, SWING + 2).at(-1).bound > 1 ||
      stroke_at(mcBall, mc.vx, -mc.hand).stroke_type === SMASH
    )
      return false;

    return (dives ??= random() < chance);
  }

  function run_to_dest(mc) {
    const foot = run_speed(1) * (1 - (0.9 * mc.down) / SLOW);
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
      mc.gotoAndStop("wait");
    } else if (lr) mc.gotoAndStop(lr * mc.hand < 0 ? "left" : "right");
    player_position(1);
  }

  function chase_ball() {
    const mc = players[1];
    const { x, y, landing } = brain.chase({
      ball: mcBall,
      me: mc,
      foot: run_speed(1),
      more_reach: reach_of(mc, volleying()),
      fore: mc.forehand > mc.backhand ? mc.hand : -mc.hand,
    });

    leaving = !!landing && lands_out(landing);
    Object.assign(mc, { stat: PS_WAIT, wm: WM_MOVE, dest_x: x, dest_y: y });
    if (leaving) Object.assign(mc, { dest_x: mc.vx, dest_y: mc.vy });
  }

  // Whether your shot will land clearly out. A close one counts as in.
  function lands_out({ vx, vy }) {
    const sure = 8,
      [x1, x2, far] = landing_box(t.rally_cnt <= 1, t.serve_pos, 0);

    return vx < x1 - sure || vx > x2 + sure || vy < -far - sure;
  }

  function start_stroke_com() {
    const mc = players[1];

    start_stroke(mc, -mc.hand); // the computer faces the other way
    mc.dive = 0;
    mc.hit_y1 = -HIT_Y2;
    mc.hit_y2 = -HIT_Y1;
    if (!brain) return;
    plan_shot(
      1,
      brain.intend(
        choice(flight(mcBall, t.rally_cnt ? court : calm, SWING + 1).at(-1)),
      ),
    );
  }

  // Its aim: straight from the brain, with a spread around it as yours, wider under strain.
  function set_ball_dest_brain() {
    const { x, y, pace, kick } = brain.aim(choice(mcBall));

    start_move_ball(x, y, 1, pace, kick);
  }

  // Safe when it is behind, most of all when you need one point for the game, and brave when it has points to spare for its own.
  function boldness() {
    const ahead = t.point[1] - t.point[0];

    if (game_point(t.point, 0)) return -1;

    return game_point(t.point, 1) && ahead > 1 ? 1 : Math.min(0, ahead / 3);
  }

  // What it picks a shot by, with the ball where it hits it.
  function choice(ball) {
    const mc = players[1];
    const you = players[0];
    const serve = t.rally_cnt === 0;
    const away = Math.abs(ball.vx - mc.vx);
    const strain = serve
      ? 1
      : brain.strain({
          stretch: Math.max(0, away - 30) / 30,
          late: mc.wm === WM_MOVE ? 1 : 0,
          tired: 1 - freshness(1),
        });

    return {
      you: {
        vx: you.vx,
        vy: you.vy,
        moving: running,
        foot: run_speed(0),
        weak: you.forehand > you.backhand ? -you.hand : you.hand,
      },
      me: { vx: mc.vx, vy: mc.vy, foot: run_speed(1) },
      bold: boldness(),
      spread:
        spread_of(1) *
        serve_spread(1, ball) *
        strain *
        (break_point() ? brain.nerve(t.server === 1) : 1),
      serve_pos: serve ? t.serve_pos : 0,
      second_serve: t.fault_cnt > 0,
      volleying: volleying(ball),
      stretched: strain > 1.4,
      from: ball.vx,
      stroke: mc.stroke_type === BACK ? "back" : "fore",
      try_shot: (dx, dy, slower, kick) => ({
        vx: ball.vx,
        vy: ball.vy,
        vh: ball.vh,
        ...shot_to(dx, dy, 1, slower, kick, ball),
      }),
    };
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
    place_player(players[n]);
    shadows[n]._x = players[n]._x;
    shadows[n]._y = players[n]._y;
  }

  function init_ball() {
    const mc = players[t.server];

    Object.assign(mcBall, {
      ax: 0,
      ay: 0,
      vx: mc.vx,
      vy: mc.vy,
      vh: 0,
      up: 0,
      down: 0,
      side: t.server === 0 ? 1 : 0,
      spin: NEUTRAL,
      kick: 1,
      moving: 0,
      _visible: false,
    });
    mcBallShadow._visible = false;
  }

  function start_toss_ball(pn) {
    const mc = players[pn];

    Object.assign(mcBall, {
      ax: 0,
      ay: 0,
      vx: mc.vx + (pn === 1 ? -10 : 10) * mc.hand,
      vy: mc.vy,
      vh: TOSS_H,
      up: 10,
      down: 0,
      side: pn === 0 ? 1 : 0,
      bound: 0,
      moving: 1,
      _visible: true,
    });
    mcBallShadow._visible = true;
  }

  // A ball at the end of the reach is only blocked back. It goes by the same measure as the dives and slides that are drawn.
  function save_pace(mc, ball) {
    if (!brain || t.rally_cnt === 0 || mc.stroke_type === SMASH) return 1;

    return (
      1 -
      SAVED *
        how_far({
          x: ((ball.vx - mc.vx) * 100) / TALL,
          h: (ball.vh * 100) / TALL + LIFT,
          dive: mc.dive,
        })
    );
  }

  // How the ball would leave for (dx, dy). pace below 1 is a softer shot, and kick changes how high it bounces.
  function shot_to(dx, dy, side, pace = 1, kick = 1, from = mcBall) {
    const mc = players[side];
    const max_speed = {
      [FORE]: mc.forehand,
      [BACK]: mc.backhand,
      [SMASH]: mc.serve,
    }[mc.stroke_type];
    const top = top_serve(side, from),
      second = t.fault_cnt > 0;

    if (top && second) kick *= SECOND_KICK;
    const factor =
      (volleying(from) ? mc.volley : 1) *
      effect(side, "speed") *
      (top ? (second ? SECOND_PACE : FIRST_PACE) : 1) *
      Math.min(pace, save_pace(mc, from));
    const ball = launch(from, dx, dy, {
      side,
      max_speed,
      factor,
      serve: t.rally_cnt === 0,
      wind: court.wind,
    });

    return {
      ...ball,
      down: 0,
      spin: mc.spin,
      kick: effect(side, "bounce") * kick,
    };
  }

  function start_move_ball(dx, dy, side, pace, kick) {
    const perfect = top_serve(side, mcBall);
    const { speed, ...ball } = shot_to(dx, dy, side, pace, kick);
    const touched = t.rally_cnt === 1 && mcBall.bound === 0; // a serve must bounce first

    Object.assign(mcBall, { side, dx, dy, bound: 0, ...ball });
    t.rally_cnt++;
    if (touched) set_result(RESULT_VOLLEY);
    tell("struck", {
      side,
      speed,
      perfect,
      aimed: side === 0 && pad_hori !== 0,
    });
  }

  function move_ball() {
    if (mcBall.moving !== 1) return;
    // On a plain copy: once move() has seen a clip, browsers run it at half the speed, also for the thousands of steps the computer thinks ahead.
    const { vx, vy, vh, ax, ay, up, down, bound, moving, spin, kick, lift } =
        mcBall,
      ball = { vx, vy, vh, ax, ay, up, down, bound, moving, spin, kick, lift };
    const bounced = move(ball, t.rally_cnt ? court : calm); // the wind leaves a toss alone

    Object.assign(mcBall, ball);
    place_ball(mcBall, mcBallShadow);
    if (!bounced) return;
    mcBound._x = mcBall._x;
    mcBound._y = mcBall._y;
    mcBound.gotoAndStop(2);
    if (mcBall.bound === 1) {
      const serve = t.rally_cnt <= 1,
        side = serve ? t.server : mcBall.side; // a toss that nobody hit still counts as the other side's ball

      if (is_out(mcBall, side, serve, t.serve_pos))
        set_result(serve ? RESULT_FAULT : RESULT_OUT);
    } else if (mcBall.bound === 2) set_result(RESULT_MISS);
    tell("bounced");
  }

  function set_result(res) {
    if (t.play_result > 0) return;
    t.play_result = res;

    switch (res) {
      case RESULT_FAULT:
        t.fault_cnt++;

        if (t.fault_cnt === 1) mcMes.mes_txt = "FAULT";
        else {
          mcMes.mes_txt = "DOUBLE FAULT";
          t.play_winner = t.receiver;
        }

        break;
      case RESULT_OUT:
        mcMes.mes_txt = "OUT";
        t.play_winner = mcBall.side === 0 ? 1 : 0;
        break;
      case RESULT_MISS:
        t.play_winner = mcBall.side;
        break;
      case RESULT_VOLLEY:
        t.play_winner = t.server;
    }

    tell("result", res);
    if (res === RESULT_FAULT || res === RESULT_OUT)
      mcMes.gotoAndStop("mes"); // it calls start_score after a while
    else start_score();
  }

  function start_score() {
    const { play_winner, point, pname, server, receiver } = t;

    if (play_winner < 0) {
      init_play();

      return;
    }

    brain?.learn(play_winner === 1);
    point[play_winner]++;
    if (point[play_winner] > 3) {
      if (point[0] === point[1]) mcMes.mes_txt = "DEUCE";
      else if (Math.abs(point[0] - point[1]) > 1) {
        t.game_winner = play_winner;
        t.gpoint[play_winner]++;
        t.between_games = true;
        mcMes.mes_txt = `Game won by ${pname[play_winner]}`;
        mcMes.gotoAndStop("game");
        tell("game");
        players.forEach(show_feeling);

        return;
      } else mcMes.mes_txt = `Advantage ${pname[play_winner]}`;
    } else mcMes.mes_txt = points_text(point[server], point[receiver]);
    tell("point");
    mcMes.gotoAndStop("score");
    show_feeling(players[1], 1);
  }

  function show_feeling(mc, pn) {
    mc.stat = PS_AFTER;
    mc.gotoAndStop(pn === t.play_winner ? "win" : "lose");
  }

  function after_score() {
    t.fault_cnt = 0;
    t.play_winner = -1;
    t.serve_pos = t.serve_pos === 1 ? -1 : 1;
    init_play();
  }

  function after_game_winner() {
    const { gpoint } = t;

    if (match_over(gpoint)) {
      t.match_winner = gpoint[0] > gpoint[1] ? 0 : 1;
      tell("match_over");
      if (t.match_winner === 0) mcMes.gotoAndStop("win");
      else mcMes.gotoAndPlay("lose");
    } else {
      mcMes.gotoAndStop("inplay");
      [t.server, t.receiver] = [t.receiver, t.server];
      init_game();
    }
  }

  const after_match = () =>
    on_end({ won: t.match_winner === 0, memory: brain?.memory() });

  Object.assign(t, {
    start_wait,
    start_score,
    after_score,
    after_game_winner,
    after_match,
  });
  t.mcNet._y = NET_Y;

  t.onEnterFrame = () => {
    tell("before_step");

    if (!held()) {
      user_action();
      running = Math.sign(players[0].vx - last_x);
      last_x = players[0].vx;
      move_enemy();
      move_ball();
      tell("moved");
    }

    tell("step");
  };

  t.onKeyDown = (code) => {
    keydata[code] = !(code === SPACE && t.review_takes_space?.());
  };

  t.onKeyUp = (code) => {
    keydata[code] = false;
  };

  return { start: init_game };
}
