// The television: it looks closely at a ball that decided a point near a line, and has a screen of its own to watch the last point again. After a game it shows the last point again, the winner from near by, and then the charts of the match.
import { STEP } from "../clock.js";
import {
  board,
  cell,
  disc,
  dots,
  lettering,
  line,
  start,
  write,
} from "../ink.js";
import { match_over } from "../score.js";
import { clamp, mix } from "../util.js";
import { BALL_UP } from "./ball.js";
import { LINE, MARK } from "./camera.js";
import { cheer_of } from "./celebrate.js";
import { COURT_H, COURT_W, SERVE_H } from "./physics.js";
import { line_call, out_by } from "./reasons.js";
import { TALL } from "./stage.js";
import { PS_STROKE, PS_TOSS, RESULT_VOLLEY } from "./states.js";
import { ORANGE, YELLOW } from "../palette.js";

const CHEER = 45; // steps the fans cheer in a replay
const KEPT = 3000; // steps of the last point, more than any rally takes
const WAIT = 10; // steps before the replay starts
const GUARD = 20; // steps of a replay in which Space does nothing, as it was meant for what was there before
const SLOW = 0.5,
  SLOWEST = 0.16; // steps of the point shown in one step of the replay, and around the last hit
const CLOSE = 3; // how many steps before and after the last hit are the slowest
const LEAD = 24; // steps before a place in the film from which the figures move up to it, more than any of their moves takes
const TRAIL = 7;
const CLOSE_CALL = 11; // how near a line a ball must come down for a closer look, in the court's units
const REVIEW = 45,
  FLY = 20,
  BEFORE = 6; // steps that the look takes and that the ball flies in it, and steps of the point before the bounce
const REVIEW_GUARD = 8; // steps of it in which Space does nothing
const WINNER = 66; // steps that the winner is shown, long enough for every celebration of src/figure/cheers.js

const SPEEDS = [0.5, 1, 0.25],
  LEAD_IN = 25; // of the replay screen, and the steps it shows before the serve

export const ANGLES = {
  broadcast: "BROADCAST",
  baseline: "BASELINE",
  courtside: "COURTSIDE",
}; // its cameras

// Which part of a film to show, from which place. A match point is seen again from two more.
// Each cut is { angle, start, end, slow }, with the winner's last hit at the step `last` of the film.
export function direct(film, big, winner) {
  const hits = film.flatMap(({ count }, i) =>
    i && count > film[i - 1].count ? [i] : [],
  );

  if (!hits.length) return null;
  const last = hits.findLast((i) => film[i].side === winner) ?? hits.at(-1),
    over = film.findIndex(({ result }, i) => i >= last && result);
  const end = Math.min(
    film.length - 1,
    last + 42,
    Math.max(over < 0 ? film.length - 1 : over, last + 14) + 4,
  );
  const start = Math.max(0, (hits[hits.indexOf(last) - 1] ?? last) - 6),
    turn = Math.max(start, last - 9);
  const cuts = [
    { angle: "net", start, end: turn, slow: SLOW },
    { angle: "behind", start: turn, end, slow: SLOW },
  ].filter((cut) => cut.end > cut.start);

  if (big)
    cuts.push(
      {
        angle: "facing",
        start: last - 7,
        end: Math.min(end, last + 13),
        slow: 0.45,
      },
      {
        angle: "close",
        start: last - 5,
        end: Math.min(end, last + 12),
        slow: 0.4,
      },
    );
  for (const it of cuts) it.start = Math.max(0, it.start);

  return { cuts, last };
}

// Where the camera stands for an angle, and what it looks at. back is how far behind the net the hitter is by now. hitter and ball are places at that moment, and way is 1 if the hitter is at the bottom.
export function place(angle, { hitter, ball, way, back = 0 }) {
  const side = hitter.x > 0 ? -1 : 1;

  if (angle === "behind")
    return {
      from: [
        hitter.x + side * 62,
        58,
        way * Math.min(590, Math.max(Math.abs(hitter.y), back) + 165),
      ],
      to: [mix(hitter.x, ball.x, 0.6), 30, way * 60],
      zoom: 0.95,
    };
  if (angle === "facing")
    return {
      from: [hitter.x * 0.5 - 50 * side, 58, -way * 45],
      to: [
        hitter.x + clamp((ball.x - hitter.x) * 0.5, -45, 45),
        28 + Math.min(30, ball.h * 0.3),
        hitter.y,
      ],
      zoom: 1.7,
    };
  if (angle === "close")
    return {
      from: [hitter.x + side * 95, 20, way * (Math.abs(hitter.y) - 120)],
      to: [hitter.x - side * 8, 34, hitter.y],
      zoom: 1.05,
    };
  if (angle === "winner")
    return {
      from: [hitter.x - side * 45, 50, hitter.y - way * 150],
      to: [hitter.x, 40, hitter.y],
      zoom: 1.15,
    };

  return {
    from: [290, 62, way * -30],
    to: [ball.x * 0.7, 20 + ball.h * 0.5, ball.y * 0.85],
    zoom: 1.05,
  };
}

// How the fans take it at a place in the film: they jump when the point is won, and soon sit down again. They go by the film, so they stand still with it.
export function cheer_at(film, position) {
  const { won } = film[clamp(Math.floor(position), 0, film.length - 1)],
    since = position - film.findLastIndex(({ won }) => !(won >= 0)) - 1;

  return won >= 0
    ? {
        whom: won,
        much: clamp(since / 4, 0, 1) * clamp((CHEER - since) / 20, 0, 1),
        time: position,
      }
    : { much: 0 };
}

// The cameras of the replay screen, as at a real match: each keeps its place, and only turns and zooms. star is where the player who won the point is,
// way is 1 if that one is at the bottom, near is the player at the bottom, and wide is the picture's width over its height.
// The aim is below what matters, as the controls cover the bottom.
export function aim(camera, { star, way, near, ball, wide }) {
  // Turns to x at the depth y, but never so far that the player is cut off.
  const turn = (from, side, [x, y], player, zoom) => {
    const to = (px, py) =>
        Math.atan2(px - from[0], Math.max(60, (from[2] - py) * side)),
      at = to(player.x, player.y),
      edge = Math.atan(wide / 2 / zoom) * 0.75;

    return [
      from[0] +
        Math.tan(clamp(to(x, y), at - edge, at + edge)) * (from[2] - y) * side,
      0,
      y,
    ];
  };

  if (camera === "broadcast") {
    const from = [0, 350, 1010],
      zoom = Math.min(2.15, wide * 1.5);

    return {
      from,
      to: turn(from, 1, [ball.x * 0.1, wide < 1 ? -260 : 95], near, zoom),
      zoom,
    }; // on a tall screen the stand below it would show
  }

  if (camera === "baseline") {
    const from = [way * 70, 105, way * 608],
      zoom = Math.min(1.3, wide * 1.1); // high enough to see the other player over the net

    return {
      from,
      to: turn(from, way, [ball.x * 0.35, way * 128], star, zoom),
      zoom,
    };
  }

  const from = [285, 44, way * 40],
    far = Math.hypot(star.x - from[0], star.y - from[2]);

  return {
    from,
    to: [star.x, 22, star.y],
    zoom: Math.min(0.52, wide * 0.6) * (far / TALL),
  };
}

// The place for a look at the mark at (x, y), along the line, from far to near as `near` goes from 0 to 1.
export function place_review({ x, y }, [across], near) {
  const far = mix(230, 58, near),
    aside = across
      ? [-across * far * 0.2, -Math.sign(y) * far]
      : [-(Math.sign(x) || 1) * far, -Math.sign(y) * far * 0.2];

  return {
    from: [x + aside[0], mix(150, 50, near), y + aside[1]],
    to: [x, 0, y],
    zoom: 1.1,
  };
}

// make_figures gives another pair of figures, and make_camera the painter of src/match/camera.js, called once it is needed.
export function create_tv(t, who, figures, make_figures, make_camera) {
  const { mcBall, mcBallShadow } = t;
  const players = [t.mcPlayer0, t.mcPlayer1];
  const shots = []; // where each shot of the match came down: { x, y, side }
  const momentum = [0]; // points won minus points lost, after each point
  let film = [],
    plan = null,
    cut = 0,
    camera = null;
  let at = 0,
    before = 0,
    waited = 0,
    shown = 0,
    clock = 0,
    state = "live"; // live, review, wait, replay, winner, charts, view
  let landed = null; // where the last shot came down
  let call; // that shot, if it decided the point near a line, or null. Undefined until the point is over
  let after_review = null;
  let decided = null; // who won the point that is over
  let last_point = null; // { film, plan, star } of the last point that was won, by star
  let asked = false; // whether you want to see it again
  // The replay screen while it is open: { start, end, playing, star, back }, where back is what to go back to. The camera and the speed stay as you left them.
  let view = null,
    angle = 0,
    speed = 0;
  let actors = null,
    acted = null; // the figures of a replay, and the { film, position } that they are at

  // Taken at the end of a step: in the middle of one the players' clips have moved on, and the ball has not.
  let taken = null;
  const shoot = () => ({
    ball: {
      x: mcBall.vx,
      y: mcBall.vy,
      h: Math.max(0, mcBall.vh),
      seen: mcBall._visible,
    },
    count: t.rally_cnt,
    side: mcBall.side,
    result: t.play_result,
    won: t.play_winner,
    players: players.map((mc, i) => ({
      x: mc.vx,
      y: mc.vy,
      ...figures[i].moment(),
    })),
  });
  const between = (a, b, part) =>
    a &&
    Object.fromEntries(
      Object.keys(a).map((key) => [
        key,
        typeof a[key] === "number" ? mix(a[key], b[key], part) : a[key],
      ]),
    );

  const moment = (position) => {
    const i = Math.min(film.length - 1, Math.max(0, Math.floor(position))),
      next = Math.min(film.length - 1, i + 1),
      part = clamp(position - i, 0, 1);

    return { now: film[i], next: film[next], part };
  };

  const ball_at = (position) => {
    const { now, next, part } = moment(position);

    return between(now.ball, next.ball, part);
  };

  const trail_to = (position, place_of = (ball) => ball) =>
    Array.from({ length: TRAIL * 2 }, (_, i) =>
      place_of(ball_at(position - (i + 1) / 2)),
    ).map(({ x, h, y }) => [x, h + BALL_UP, y]);

  const player_at = (i) => (position) => {
    const { now, next, part } = moment(position);

    return {
      x: mix(now.players[i].x, next.players[i].x, part),
      y: mix(now.players[i].y, next.players[i].y, part),
      h: 0,
    };
  };

  // The camera follows the ball softly, or a player.
  const followed = (position, place_at = ball_at, soft = 8) => {
    const sum = { x: 0, y: 0, h: 0 };

    for (let i = -soft; i <= soft; i++) {
      const it = place_at(position + i);

      for (const key in sum) sum[key] += it[key] / (2 * soft + 1);
    }

    return sum;
  };

  function act(position) {
    const { now, next, part: k } = moment(position),
      ball = ball_at(position);

    return players.map((mc, i) => {
      const [a, b] = [now.players[i], next.players[i]];
      const run = a.plain === "left" || a.plain === "right";
      const frame =
        a.frame +
        (b.plain === a.plain && b.frame >= a.frame
          ? b.frame - a.frame
          : run
            ? 1
            : 0) *
          k; // the legs run on up to the stroke
      const [x, y] = [mix(a.x, b.x, k), mix(a.y, b.y, k)],
        near = i === 0;
      const away = Math.atan2(ball.x - x, ball.y - y) - (near ? Math.PI : 0);

      return {
        x,
        y,
        near,
        hand: mc.hand,
        time: position,
        ...actors[i].filmed(
          {
            plain: a.plain,
            frame,
            motion: a.motion && between(a.motion, b.motion, k),
          },
          position * STEP,
          away,
        ),
      };
    });
  }

  // The players at a place in the film. How a figure moves depends on what it did before, so after a jump new ones play what leads up to it, in quarter steps as in the slowest film.
  function cast_at(position) {
    if (
      acted?.film !== film ||
      position < acted.position ||
      position > acted.position + 2
    ) {
      actors = make_figures();
      for (
        let i = Math.max(0, Math.ceil(position) - LEAD);
        i < position;
        i += 0.25
      )
        act(i);
    }

    acted = { film, position };

    return act(position);
  }

  function draw_replay(ctx, part) {
    const position = mix(before, at, part),
      { now } = moment(position),
      cast = cast_at(position);
    const { side } = film[plan.last],
      hitter = film[plan.last].players[side],
      { width, height } = ctx.canvas;
    const shot = view
      ? aim(Object.keys(ANGLES)[angle], {
          star: followed(position, player_at(view.star), 10),
          way: view.star ? -1 : 1,
          near: followed(position, player_at(0), 10),
          ball: followed(position, ball_at, 14),
          wide: width / height,
        })
      : place(plan.cuts[cut].angle, {
          hitter,
          ball: followed(position),
          way: side === 0 ? 1 : -1,
          back: Math.abs(cast[side].y),
        });
    const ball = ball_at(position);
    const trail = now.count ? trail_to(position) : [];

    camera(ctx, shot, {
      ball: { ...ball, trail },
      players: cast,
      cheer: cheer_at(film, position),
      sharp: !!view,
    });
  }

  // The celebration goes by its own time, which starts with its first picture. By the net there is no room for the camera.
  function draw_winner(ctx, part) {
    const way = (i) => (i ? -1 : 1),
      { game_winner } = t,
      time = clock + part;

    if (acted || !actors) actors = make_figures(); // those of the replay live by the film's time
    acted = null;
    const cast = players.map((mc, i) => {
      const { pose, kit } = actors[i].filmed(
        {
          plain: i === game_winner ? cheer_of(who[i]) : "lose",
          frame: 1,
        },
        time * STEP,
      );

      return {
        x: mc.vx,
        y: way(i) * Math.max(200, Math.abs(mc.vy)),
        near: i === 0,
        hand: mc.hand,
        time,
        kit,
        swoosh: null,
        pose: { ...pose, gaze: 0 },
      };
    });

    camera(
      ctx,
      place("winner", { hitter: cast[game_winner], way: way(game_winner) }),
      {
        ball: { seen: false },
        players: cast,
        cheer: { whom: game_winner, much: 1, time },
      },
    );
  }

  const on_court = [...players, t.mcShadow0, t.mcShadow1, mcBall, mcBallShadow],
    behind_view = [...on_court, t.mcMes, t.mcScore];
  const hide = (hidden) =>
    on_court.forEach((clip) => {
      clip._visible = !hidden;
    });

  function show_charts() {
    state = "charts";
    hide(false);
    players.forEach((mc, i) =>
      mc.gotoAndStop(i === t.game_winner ? "win" : "lose"),
    );
    mcBall._visible = mcBallShadow._visible = false;
  }

  function start_replay() {
    plan = direct(film, match_over(t.gpoint), t.game_winner);
    state = plan ? "replay" : "charts";
    if (!plan) return;
    cut = shown = 0;
    before = at = plan.cuts[0].start;
    hide(true);
  }

  // Between two points, before anyone tosses the ball.
  const between_points = () =>
    state === "live" &&
    !t.play_result &&
    !t.rally_cnt &&
    players.every(({ stat }) => stat !== PS_TOSS && stat !== PS_STROKE);

  function open_view(star) {
    asked = false;
    const back = {
      film,
      plan,
      state,
      seen: behind_view.map((clip) => clip._visible),
    };

    if (state === "live") ({ film, plan } = last_point);
    const serve = film.findIndex(({ count }) => count);

    view = {
      back,
      star,
      playing: true,
      start: Math.max(0, serve - LEAD_IN),
      end: film.length - 1,
    }; // all of it, and not only what the replay after a game shows
    before = at = view.start;
    state = "view";
    for (const clip of behind_view) clip._visible = false;
  }

  // The controls of the replay screen. Times are steps of the film.
  const viewer = {
    now: () =>
      view && {
        at,
        start: view.start,
        end: view.end,
        playing: view.playing,
        speed: SPEEDS[speed],
        angle: Object.values(ANGLES)[angle],
      },
    toggle() {
      if (!view.playing && at >= view.end) before = at = view.start;
      view.playing = !view.playing;
    },
    seek(to) {
      view.playing = false;
      before = at = clamp(to, view.start, view.end);
    },
    nudge: (steps) => viewer.seek(Math.round(at) + steps),
    turn(way = 1) {
      angle =
        (angle + way + Object.keys(ANGLES).length) % Object.keys(ANGLES).length;
    },
    change_speed() {
      speed = (speed + 1) % SPEEDS.length;
    },
    close() {
      const { seen, ...back } = view.back;

      ({ film, plan, state } = back);
      behind_view.forEach((clip, i) => {
        clip._visible = seen[i];
      });
      view = null;
    },
  };

  function judge() {
    call = null;
    const line =
      landed &&
      t.play_result !== RESULT_VOLLEY &&
      line_call(landed.ball, landed.serve, t.serve_pos);

    if (!line || Math.abs(line.by) > CLOSE_CALL) return;
    // The rules go by the middle of the ball, so a ball that is out is drawn clear of the line.
    const out = line.by < 0,
      clear = out ? LINE / 2 + MARK : 0,
      [dx, dy] = line.away.map((way) => way * clear);

    call = {
      from: landed.from,
      away: line.away,
      out,
      why: out ? out_by(t) : "",
      dx,
      dy,
      x: landed.ball.vx + dx,
      y: landed.ball.vy + dy,
    };
  }

  function end_review() {
    state = "live";
    hide(false);
    after_review();
  }

  const say_skip = (ctx) =>
    write(ctx, "Space: skip", 524, 84, { size: 11, align: "center" });

  function draw_review(ctx, world, part) {
    const time = Math.max(0, shown - 1 + part),
      near = 1 - (1 - Math.min(1, time / (FLY + 6))) ** 2;
    const nudge = ({ x, y, ...ball }) => ({
      ...ball,
      x: x + call.dx,
      y: y + call.dy,
    });
    const position = mix(before, at, part),
      down = position >= film.indexOf(call.from) + 1;

    camera(ctx, place_review(call, call.away, near), {
      ball: { ...nudge(ball_at(position)), trail: trail_to(position, nudge) },
      players: [],
      mark: down && call,
    });
    start(ctx, world);
    cell(ctx, 474, 46, 100, 24);
    dots(ctx, "HAWK-EYE", 524, 64, { size: 17, align: "center" });

    if (shown >= REVIEW_GUARD) {
      cell(ctx, 484, 71, 80, 19);
      say_skip(ctx);
    }

    if (!down) return;
    const pop = 1 + 0.7 * (1 - Math.min(1, (time - FLY) / 5)) ** 2;

    lettering(
      ctx,
      [{ c: call.out ? "OUT" : "IN!", x: 300, y: 505 }],
      64 * pop,
      { kind: call.out ? true : "flash" },
    );
    if (call.why) lettering(ctx, [{ c: call.why, x: 300, y: 542 }], 22);
  }

  const replaying = () =>
    ["view", "review", "replay", "winner"].includes(state);
  const can_replay = () =>
    state === "charts"
      ? !!plan && t.match_winner === undefined
      : between_points()
        ? !!last_point
        : state === "live" && t.play_winner >= 0 && !asked;
  const won_by = (side) =>
    momentum.push(momentum.at(-1) + (side === 0 ? 1 : -1));

  return {
    viewer,
    left() {
      camera?.left();
    },
    on: () => replaying() || state === "charts",
    replaying,
    bounced() {
      if (mcBall.bound === 1 && !t.play_result)
        shots.push({ x: mcBall.vx, y: mcBall.vy, side: mcBall.side });
      if (call !== undefined) return;
      if (mcBall.bound === 1 && t.rally_cnt)
        landed = {
          from: film.at(-1),
          ball: { vx: mcBall.vx, vy: mcBall.vy, side: mcBall.side },
          serve: t.rally_cnt === 1,
        };
      if (t.play_result) judge();
    },
    // Takes a closer look, if the last ball needs one, and then goes on.
    review(then) {
      const from = call ? film.indexOf(call.from) : -1;

      if (from < 0) return then();
      state = "review";
      after_review = then;
      shown = 0;
      before = at = from + 1 - BEFORE;
      hide(true);
    },
    reviewing: () => state === "review",
    // A press of Space skips it, and must not serve or swing.
    review_takes_space() {
      if (view) return true;
      if (state !== "review") return false;
      if (shown >= REVIEW_GUARD) shown = REVIEW;

      return true;
    },
    // Whether the last point can be shown again: between points, while the score is called (it then comes after that), and from the charts.
    can_replay,
    replay_last() {
      if (!can_replay()) return;
      if (state === "charts") open_view(t.game_winner);
      else asked = true;
    },
    point() {
      decided = t.play_winner;
      won_by(decided);
    },
    new_point() {
      if (decided !== null) {
        const whole = { cuts: [{ start: 0, end: film.length - 1 }], last: 0 }; // two serves that never met the ball

        last_point = {
          film,
          plan: direct(film, false, decided) ?? whole,
          star: decided,
        };
      }

      decided = null;
      film = [];
      landed = null;
      call = undefined;
      state = "live";
    },
    // Space starts a replay that waits, and skips one that plays. Only from the charts does it go on to the next game.
    takes_space() {
      if (view) return true;

      if (state === "winner" || (state === "replay" && shown >= GUARD)) {
        show_charts();

        return true;
      }

      if (state === "wait") start_replay();

      return state === "replay";
    },
    game() {
      decided = t.game_winner;
      won_by(decided);
      asked = false;
      state = "wait";
      waited = 0;
    },
    step() {
      taken = shoot();
    },
    before_step() {
      clock++;

      if (asked && between_points()) {
        if (last_point) open_view(last_point.star);
        asked = false;
      }

      if (view) {
        before = at;
        if (view.playing) at = Math.min(view.end, at + SPEEDS[speed]);
        if (at >= view.end) view.playing = false;

        return;
      }

      if (state === "review") {
        before = at;
        at += shown < FLY ? BEFORE / FLY : 0.3;
        if (++shown > REVIEW) end_review();
      }

      if (state === "live" || state === "wait") {
        film.push(taken ?? shoot());
        if (film.length > KEPT) film.shift();
      }

      if (state === "wait" && ++waited > WAIT) start_replay();
      else if (state === "replay") {
        shown++;
        const { end, slow } = plan.cuts[cut];

        before = at;
        at += Math.abs(at - plan.last) < CLOSE ? SLOWEST : slow;
        if (at < end) return;

        if (++cut < plan.cuts.length) {
          before = at = plan.cuts[cut].start;

          return;
        }

        state = "winner";
        shown = 0;
      } else if (state === "winner" && ++shown > WINNER) show_charts();
    },
    paint(ctx, world, part) {
      if (state !== "live" || call) camera ??= make_camera(); // while waiting, as a replay must not start with a pause
      if (state === "live" || state === "wait") return;
      if (state === "review") return draw_review(ctx, world, part);

      if (state === "winner") {
        draw_winner(ctx, part);
        start(ctx, world);
        lettering(ctx, [{ c: t.pname[t.game_winner], x: 300, y: 540 }], 52);
        cell(ctx, 484, 71, 80, 19);
        say_skip(ctx);

        return;
      }

      if (state === "replay" || view) {
        draw_replay(ctx, part);
        ctx.setTransform(...world);
        ctx.globalAlpha = 1;
        cell(ctx, 474, 46, 100, 24);
        if (view ? view.playing : clock % 20 < 12)
          disc(ctx, "#ff3b30", 488, 58, 5);
        dots(ctx, "REPLAY", 500, 64, { size: 17 });
        if (!view && shown >= GUARD) say_skip(ctx);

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
    const [x, y, w, h] = chart(ctx, left, "SHOT MAP");

    write(ctx, "YOU", x, y + h + 15, { size: 10.5, color: YELLOW });
    write(ctx, "THEM", x + w, y + h + 15, {
      size: 10.5,
      color: ORANGE,
      align: "right",
    });
    const place = (vx, vy) => [
      x + w / 2 + (vx / COURT_W) * 28,
      y + h / 2 + (vy / COURT_H) * 48,
    ];

    Object.assign(ctx, { strokeStyle: "#ffffff88", lineWidth: 1 });
    ctx.beginPath();

    for (const [a, b] of [
      ...[-COURT_H, COURT_H, 0, -SERVE_H, SERVE_H].map((y) => [
        [-COURT_W, y],
        [COURT_W, y],
      ]),
      ...[-COURT_W, COURT_W].map((x) => [
        [x, -COURT_H],
        [x, COURT_H],
      ]),
      [
        [0, -SERVE_H],
        [0, SERVE_H],
      ],
    ]) {
      ctx.moveTo(...place(...a));
      ctx.lineTo(...place(...b));
    }

    ctx.stroke();

    for (const shot of shots) {
      disc(
        ctx,
        shot.side === 0 ? YELLOW : ORANGE,
        ...place(clamp(shot.x, -215, 215), clamp(shot.y, -400, 400)),
        1.7,
      );
    }
  }

  function draw_momentum(ctx, left) {
    const [x, y, w, h] = chart(ctx, left, "MOMENTUM");

    dots(ctx, t.pname[0], x + 6, y + 13, { size: 12 });
    dots(ctx, t.pname[1], x + 6, y + h - 5, { size: 12, color: ORANGE });
    const most = Math.max(4, ...momentum.map(Math.abs));
    const place = (value, i) => [
      x + 4 + ((w - 8) * i) / Math.max(1, momentum.length - 1),
      y + h / 2 - (value / most) * (h / 2 - 5),
    ];

    line(ctx, "#ffffff55", 1, [x, y + h / 2], [x + w, y + h / 2]);
    line(ctx, YELLOW, 2, ...momentum.map(place));
  }
}
