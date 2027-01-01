import { bot_match } from "../match/bot.js";
import { next_scene, this_scene } from "./backdrop.js";

const FIRST_BOARD = 62; // from this depth up there are only boards, messages and buttons

// The match behind the title: two of the players, played by the computer, and then the next two.
export function create_demo(game, settings) {
  let movie,
    step,
    end = () => {},
    vietnam = false;

  function begin() {
    end();
    const scene = movie ? next_scene() : this_scene(); // back from another screen, the court stays the same

    ({ movie, step, end } = bot_match(game, scene, {
      random: Math.random,
      slowness: 12,
      app: {
        settings: { ...settings, serve_board: false, tips: false },
        demo: true,
      },
    }));
    if (vietnam) movie.root.all_for_vietnam();
  }

  return {
    end: () => end(),
    all_for_vietnam() {
      vietnam = true;
      movie.root.all_for_vietnam();
    },
    step() {
      if (!movie || movie.root.match_winner !== undefined) begin();
      step();
      for (const [depth, clip] of movie.root._children)
        if (depth >= FIRST_BOARD) clip._visible = false;
    },
    paint(ctx, world, part) {
      movie.draw(ctx, world[0], world[4], world[5], part);
    },
  };
}
