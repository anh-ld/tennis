import { bot_match } from './bot.js';
import { COURTS, ROSTER } from './players.js';
import { pick } from './util.js';

const FIRST_BOARD = 60; // from this depth up there are only boards, messages and buttons
// By daylight, like most matches.
const DAY = Object.values(COURTS).filter(({ night }) => !night);

export function createDemo({ game, settings }, scripts) {
  let movie, step;
  function begin() {
    const court = pick(DAY, Math.random);
    const near = pick(ROSTER, Math.random);
    const far = pick(ROSTER.filter((player) => player !== near), Math.random);
    const players = [near, far].map((player) => ({ ...player, skills: player.sets[court.surface] }));
    ({ movie, step } = bot_match(game, scripts, { players, court, random: Math.random, slowness: 12, options: { settings: { ...settings, opponent: 'easy', serve_board: false } } }));
  }
  return {
    step() {
      if (!movie || movie.root.match_winner !== undefined) begin();
      step();
      for (const [depth, clip] of movie.root._children) if (depth > FIRST_BOARD + 1) clip._visible = false;
    },
    paint(ctx, world, part) {
      movie?.draw(ctx, world[0], world[4], world[5], part);
    },
  };
}
