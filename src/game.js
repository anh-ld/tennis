// The whole game on its clips. The page (src/main.js) draws it, steps it and hands it keys and clicks.
import { create_app } from "./app.js";
import { start } from "./ink.js";
import { MATCH } from "./match/match.js";
import { Movie } from "./movie.js";
import { create_menu_keys } from "./screens/menu_keys.js";
import {
  buttons,
  pictures,
  ROOT,
  scripts,
  TAP_GOES_ON,
} from "./screens/screens.js";

const JOLT = 4; // how far a smash shakes the picture

// file is assets/game.json, and services are what create_app takes.
export function create_game(file, services) {
  const movie = new Movie(file, ROOT, {
    scripts,
    buttons,
    pictures,
    app: create_app(services),
  });
  const { root } = movie,
    { labels } = file.sprites[ROOT];
  const labelNames = Object.fromEntries(
    Object.entries(labels).map(([name, frame]) => [frame, name]),
  );
  const [step, draw, key_down, mouse_move] = [
    "step",
    "draw",
    "key_down",
    "mouse_move",
  ].map((name) => movie[name].bind(movie));
  const in_match = () => root._currentframe === labels.play;
  const screen_name = () => labelNames[root._currentframe] ?? "unknown";
  const screens = () => [...root._children.values()];
  const match_clip = () => screens().find(({ _id }) => _id === MATCH);
  const menu = create_menu_keys(movie, {
    pass: key_down,
    press() {
      movie.mouse_down();
      movie.mouse_up();
    },
    point: (place, quiet) => movie.point(place, quiet),
  });

  // The finished picture is moved a little, so that nothing in it is painted again.
  function shake(ctx, scale, part) {
    const left = match_clip()?.jolt?.() ?? 0;

    if (!left) return;
    const size = JOLT * scale * Math.max(0, left - part);

    start(ctx, [1, 0, 0, 1, 0, 0]);
    ctx.drawImage(
      ctx.canvas,
      size * Math.sin(left * 2.6),
      size * Math.cos(left * 3.1),
    );
  }

  const can_replay = () =>
    in_match() && !movie.tips() && !!match_clip()?.can_replay?.();

  return Object.assign(movie, {
    in_match,
    screen_name,
    step() {
      step();
      menu.update();
    },
    key_down(code) {
      (movie.in_match() ? key_down : menu.key)(code);
    },
    mouse_move(x, y) {
      menu.mouse();
      mouse_move(x, y);
    },
    draw(ctx, scale, x = 0, y = 0, part = 1) {
      if (movie.app.settings.smooth && match_clip()?.hit_stop?.()) part = 0;
      draw(ctx, scale, x, y, part);
      menu.paint(ctx, [scale, 0, 0, scale, x, y]);
      shake(ctx, scale, part);
    },
    // The tips of the match (src/match/tips.js) while they teach, or undefined.
    tips: () => {
      const tips = match_clip()?.tips;

      return tips?.running() ? tips : undefined;
    },
    snapshot: () => match_clip()?.snapshot() ?? null,
    tap_goes_on: () => screens().some(({ _id }) => TAP_GOES_ON.includes(_id)),
    can_replay,
    replay_last: () => {
      if (can_replay()) movie.act(() => match_clip().replay_last());
    },
    // The controls of the replay screen (src/match/tv.js) while it is open, or undefined.
    viewer: () => {
      const it = match_clip()?.viewer;

      return it?.now() ? it : undefined;
    },
    leave: () => movie.act(() => root.gotoAndStop("title")),
    // After the secret word: the fans of the match behind the title.
    secret: () =>
      movie.act(() => {
        for (const screen of screens()) screen.secret?.();
      }),
  });
}
