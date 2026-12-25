// The whole game on its clips. The page (src/main.js) draws it, steps it and hands it keys and clicks.
import { create_app } from './app.js';
import { start } from './ink.js';
import { Movie } from './movie.js';
import { buttons, pictures, ROOT, scripts } from './screens/screens.js';

const JOLT = 4; // how far a smash shakes the picture

// file is assets/game.json, and services are what create_app takes.
export function create_game(file, services) {
  const movie = new Movie(file, ROOT, { scripts, buttons, pictures, app: create_app(services) });
  const { root } = movie, { labels } = file.sprites[ROOT];
  const draw = movie.draw.bind(movie);
  // The finished picture is moved a little, so that nothing in it is painted again.
  function shake(ctx, scale, part) {
    const left = [...root._children.values()].find((screen) => screen.jolt)?.jolt() ?? 0;
    if (!left) return;
    const size = JOLT * scale * Math.max(0, left - part);
    start(ctx, [1, 0, 0, 1, 0, 0]);
    ctx.drawImage(ctx.canvas, size * Math.sin(left * 2.6), size * Math.cos(left * 3.1));
  }
  return Object.assign(movie, {
    in_match: () => root._currentframe === labels.play,
    draw(ctx, scale, x = 0, y = 0, part = 1) {
      draw(ctx, scale, x, y, part);
      shake(ctx, scale, part);
    },
    // The tips of the match (src/match/tips.js) while they teach, or undefined.
    tips: () => [...root._children.values()].find((screen) => screen.tips?.running())?.tips,
    leave: () => movie.act(() => root.gotoAndStop('title')),
    // After the secret word: the fans of the match behind the title.
    secret: () => movie.act(() => { for (const screen of root._children.values()) screen.secret?.(); }),
  });
}
