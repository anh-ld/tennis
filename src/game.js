// The whole game on its clips. The page (src/main.js) draws it, steps it and hands it keys and clicks.
import { create_app } from './app.js';
import { Movie } from './movie.js';
import { buttons, pictures, ROOT, scripts } from './screens/screens.js';

// file is assets/game.json, and services are what create_app takes.
export function create_game(file, services) {
  const movie = new Movie(file, ROOT, { scripts, buttons, pictures, app: create_app(services) });
  const { root } = movie, { labels } = file.sprites[ROOT];
  return Object.assign(movie, {
    in_match: () => root._currentframe === labels.play,
    // The tips of the match (src/match/tips.js) while they teach, or undefined.
    tips: () => [...root._children.values()].find((screen) => screen.tips?.running())?.tips,
    leave: () => movie.act(() => root.gotoAndStop('title')),
    // After the secret word: the fans of the match behind the title.
    secret: () => movie.act(() => { for (const screen of root._children.values()) screen.secret?.(); }),
  });
}
