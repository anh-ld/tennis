import { COURTS } from '../courts.js';
import { bot_match } from '../match/bot.js';
import { ROSTER } from '../players.js';
import { pick } from '../util.js';

const FIRST_BOARD = 62; // from this depth up there are only boards, messages and buttons
// By daylight, like most matches.
const DAY = Object.values(COURTS).filter(({ night }) => !night);

// The match behind the title: two of the players, played by the computer, and then the next two.
export function create_demo(game, settings) {
  let movie, step, vietnam = false;
  const end = () => movie?.root._remove(); // gives its pictures back
  function begin() {
    end();
    const court = pick(DAY, Math.random);
    const near = pick(ROSTER, Math.random);
    const far = pick(ROSTER.filter((player) => player !== near), Math.random);
    const players = [near, far].map((player) => ({ ...player, skills: player.sets[court.surface] }));
    ({ movie, step } = bot_match(game, { players, court }, { random: Math.random, slowness: 12, app: { settings: { ...settings, serve_board: false, tips: false } } }));
    if (vietnam) movie.root.all_for_vietnam();
  }
  return {
    end,
    all_for_vietnam() {
      vietnam = true;
      movie.root.all_for_vietnam();
    },
    step() {
      if (!movie || movie.root.match_winner !== undefined) begin();
      step();
      for (const [depth, clip] of movie.root._children) if (depth >= FIRST_BOARD) clip._visible = false;
    },
    paint(ctx, world, part) { movie.draw(ctx, world[0], world[4], world[5], part); },
  };
}
