// The match: rules, ball physics and computer player.
// Ported function by function from the original (reference/scripts/282-frame_1.as), quirks included.
// State lives on the clip `t`, as it did in Flash.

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
const SND_APPLAUSE_MATCH = 1, SND_APPLAUSE_POINT = 2, SND_HIT = 3, SND_BOUNCE = 4;
const LEFT = 37, UP = 38, RIGHT = 39, DOWN = 40, SPACE = 32;

function match(t, movie) {
  const { mcBall, mcBallShadow, mcBound, mcMes, mcNet } = t;
  const players = [t.mcPlayer0, t.mcPlayer1];
  const shadows = [t.mcShadow0, t.mcShadow1];
  const { random } = movie;
  const play = (id) => movie.onSound(id, { loops: 1, stop: false });
  const keydata = {};
  let pad_vart, pad_hori, pad_trig;

  function init_game() {
    t.serve_pos = 1;
    t.play_winner = -1;
    t.fault_cnt = 0;
    t.point = [0, 0];
    t.score_txt = `${t.pname[t.server]} 0 - 0 ${t.pname[t.receiver]}`;
    init_play();
  }

  function init_play() {
    t.rally_cnt = 0;
    t.play_result = 0;
    mcMes.gotoAndStop('inplay');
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
    init_ball();
  }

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
        if (mc.cnt === 3 && check_hit(0)) {
          set_ball_dest_user();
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
          mc.vx += pad_hori * mc.footwork;
          mc.vy += pad_vart * mc.footwork;
          if (mc.vy <= 20) mc.vy = 20;
          player_position(0);
          mc.gotoAndStop(pad_hori < 0 ? 'left' : 'right');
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
    const nx = mcBall.vx + mcBall.ax * 2;
    if (mcBall.vh > 70 && nx > mc.vx + HIT_X1_SMASH && nx < mc.vx + HIT_X2_SMASH) {
      mc.stroke_type = ST_SMASH;
      mc.hit_x1 = HIT_X1_SMASH;
      mc.hit_x2 = HIT_X2_SMASH;
      mc.gotoAndStop('smash');
    } else if (mcBall.vx + mcBall.ax * 3 < mc.vx) {
      mc.stroke_type = ST_BACK;
      mc.hit_x1 = HIT_X1_BACK;
      mc.hit_x2 = HIT_X2_BACK;
      mc.gotoAndStop('back');
    } else {
      mc.stroke_type = ST_FORE;
      mc.hit_x1 = HIT_X1_FORE;
      mc.hit_x2 = HIT_X2_FORE;
      mc.gotoAndStop('fore');
    }
    mc.hit_y1 = HIT_Y1;
    mc.hit_y2 = HIT_Y2;
  }

  function check_hit(pn) {
    const mc = players[pn];
    return mcBall.vx >= mc.vx + mc.hit_x1 && mcBall.vx <= mc.vx + mc.hit_x2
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

  function set_ball_dest_user() {
    if (mcBall.side === 0) return;
    check_pad();
    const cx = Math.sign(pad_hori) + 1;
    const cy = Math.sign(pad_vart) + 1;
    const [x1, x2, y1, y2] = target_area();
    const w = (x2 - x1) / 3;
    const h = (y2 - y1) / 3;
    const x = x1 + w * cx + random() * w;
    const y = y1 + h * cy + random() * h;
    start_move_ball(x, y, 0, shot_speed(players[0]));
  }

  // Called when a stroke animation ends.
  function start_wait(pn) {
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
          const foot = mc.footwork;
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
          } else if (lr) mc.gotoAndStop(lr < 0 ? 'left' : 'right');
          player_position(1);
        }
        if (mcBall.vy + mcBall.ay * 4 < mc.vy && Math.abs(mcBall.vx + mcBall.ax * 4 - mc.vx) < 60) start_stroke_com();
        break;
      case PS_STROKE:
        mc.cnt++;
        if (mc.cnt === 3 && check_hit(1)) set_ball_dest_com();
        break;
      case PS_FREEZE:
        mc.cnt++;
        if (mc.cnt > 10) {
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

  function start_stroke_com() {
    const mc = players[1];
    mc.stat = PS_STROKE;
    mc.cnt = 0;
    const nx = mcBall.vx + mcBall.ax * 2;
    if (mcBall.vh > 70 && nx > mc.vx - HIT_X2_SMASH && nx < mc.vx - HIT_X1_SMASH) {
      mc.stroke_type = ST_SMASH;
      mc.hit_x1 = -HIT_X2_SMASH;
      mc.hit_x2 = -HIT_X1_SMASH;
      mc.gotoAndStop('smash');
    } else if (mcBall.vx + mcBall.ax * 3 > mc.vx) {
      mc.stroke_type = ST_BACK;
      mc.hit_x1 = -HIT_X2_BACK;
      mc.hit_x2 = -HIT_X1_BACK;
      mc.gotoAndStop('back');
    } else {
      mc.stroke_type = ST_FORE;
      mc.hit_x1 = -HIT_X2_FORE;
      mc.hit_x2 = -HIT_X1_FORE;
      mc.gotoAndStop('fore');
    }
    mc.hit_y1 = -HIT_Y2;
    mc.hit_y2 = -HIT_Y1;
  }

  function set_ball_dest_com() {
    const mc = players[1];
    let cx = Math.floor(random() * 3);
    let cy = Math.floor(random() * 3);
    if (t.rally_cnt > 0) {
      if (mc.tech > random() * 10) cx = players[0].vx < 0 ? 0 : 2;
      if (mc.net_flg) cy = Math.floor(random() * 2);
    }
    const [x1, x2, y1, y2] = target_area();
    const w = (x2 - x1) / 3;
    const h = (y2 - y1) / 3;
    const x = x1 + w * cx + random() * w;
    const y = y1 + h * cy + random() * h;
    start_move_ball(-x, -y, 1, shot_speed(mc));
  }

  function player_position(n) {
    const mc = players[n];
    const per = 1 + mc.vy / COURT_H / 10;
    mc._x = SCREEN_OX + mc.vx * per;
    mc._y = SCREEN_OY + mc.vy / 2;
    mc._xscale = mc._yscale = 60 * per;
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
    mcBall.moving = 0;
    mcBall._visible = false;
    mcBallShadow._visible = false;
  }

  function start_toss_ball(pn) {
    const mc = players[pn];
    mcBall.ax = 0;
    mcBall.ay = 0;
    mcBall.vx = mc.vx + (pn === 1 ? -10 : 10);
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

  function start_move_ball(dx, dy, side, max_speed) {
    if (t.rally_cnt === 1 && mcBall.bound === 0) set_result(RESULT_VOLLEY);
    mcBall.side = side;
    mcBall.dx = dx;
    mcBall.dy = dy;
    const sx = dx - mcBall.vx;
    const sy = dy - mcBall.vy;
    const distance = Math.sqrt(sx * sx + sy * sy);
    // Slow down until the shot clears the net. After 5 tries it goes anyway.
    let speed;
    for (let i = 0; i < 5; i++) {
      speed = max_speed - i * 4;
      if (check_hit_net(sx, sy, speed, distance)) break;
    }
    const steps = distance / speed;
    const fall = (steps * (steps - 1) * GRAVITY) / 2;
    mcBall.ax = sx / steps;
    mcBall.ay = sy / steps;
    mcBall.up = (fall - mcBall.vh) / steps;
    mcBall.down = 0;
    mcBall.bound = 0;
    t.rally_cnt++;
    play(SND_HIT);
  }

  // Despite the name, true means the ball clears the net.
  function check_hit_net(sx, sy, speed, distance) {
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
      if ((mcBall.side === 0 && vy < 0) || (mcBall.side === 1 && vy > 0)) return vh > NET_H + 10;
    }
  }

  function move_ball() {
    if (mcBall.moving !== 1) return;
    mcBall.vh += mcBall.up - mcBall.down;
    if (mcBall.vh < 0) {
      mcBall.up = ((mcBall.down - mcBall.up) * 2) / 3;
      if (mcBall.up < 1.3) mcBall.moving = 0;
      mcBall.down = 0;
      mcBall.vh = 0;
      mcBall.ax = (mcBall.ax * 3) / 5;
      mcBall.ay = (mcBall.ay * 3) / 5;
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
      play(SND_BOUNCE);
    } else {
      mcBall.down += GRAVITY;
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

  const ball_outside = (x1, x2, y1, y2) => mcBall.vx < x1 || mcBall.vx > x2 || mcBall.vy < y1 || mcBall.vy > y2;

  function check_out_serve() {
    const left = t.server === 0 ? t.serve_pos > 0 : t.serve_pos <= 0;
    const [x1, x2] = left ? [-COURT_W, 0] : [0, COURT_W];
    return t.server === 0 ? ball_outside(x1, x2, -SERVE_H, 0) : ball_outside(x1, x2, 0, SERVE_H);
  }

  function check_out() {
    return mcBall.side === 0 ? ball_outside(-COURT_W, COURT_W, -COURT_H, 0) : ball_outside(-COURT_W, COURT_W, 0, COURT_H);
  }

  function set_result(res) {
    if (t.play_result > 0) return;
    t.play_result = res;
    switch (res) {
      case RESULT_FAULT:
        t.fault_cnt++;
        if (t.fault_cnt === 1) mcMes.mes_txt = 'FAULT';
        else {
          mcMes.mes_txt = 'DOUBLE FAULT';
          t.play_winner = t.receiver;
        }
        mcMes.gotoAndStop('mes');
        break;
      case RESULT_OUT:
        mcMes.mes_txt = 'OUT';
        t.play_winner = mcBall.side === 0 ? 1 : 0;
        mcMes.gotoAndStop('mes');
        break;
      case RESULT_MISS:
        if (t._parent.match_mode === 1) play(SND_APPLAUSE_POINT);
        t.play_winner = mcBall.side;
        start_score();
        break;
      case RESULT_VOLLEY:
        t.play_winner = t.server;
        start_score();
    }
  }

  function start_score() {
    const { play_winner, point, pname, server, receiver } = t;
    if (play_winner < 0) {
      init_play();
      return;
    }
    point[play_winner]++;
    if (point[play_winner] > 3) {
      if (point[0] === point[1]) t.score_txt = 'DEUCE';
      else if (Math.abs(point[0] - point[1]) > 1) {
        t.game_winner = play_winner;
        t.gpoint[play_winner]++;
        mcMes.mes_txt = `Game won by ${pname[play_winner]}`;
        mcMes.gotoAndStop('game');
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
    if (_parent.match_mode === 1 && t.match_winner === 0) {
      _parent.result_txt[_parent.kaisen] = `${pname[0]} ${gpoint[0]} - ${gpoint[1]} ${pname[1]}`;
      _parent.after_match();
    } else _parent.gotoAndStop('title');
  }

  Object.assign(t, { start_wait, start_score, after_score, after_game_winner, after_match });
  t.end_match_quit = () => t._parent.gotoAndStop('title');

  t.stop();
  mcNet._y = SCREEN_OY;
  t.pname = [...t._parent.pname];
  players.forEach((mc, i) => {
    const [forehand, backhand, serve, footwork, netplay, tech] = t._parent.player_data[i];
    mc.forehand = 20 + forehand;
    mc.backhand = 20 + 0.5 * backhand;
    mc.serve = 30 + 3 * serve;
    mc.footwork = 6 + 0.3 * footwork;
    mc.netplay = netplay;
    mc.tech = tech;
  });
  t.server = 0;
  t.receiver = 1;
  t.gpoint = [0, 0];
  init_game();

  t.onEnterFrame = () => {
    user_action();
    move_enemy();
    move_ball();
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
