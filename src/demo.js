// The match that plays behind the title: two players of the roster, both played by the computer.
import { createBot } from './bot.js';
import { Movie } from './player.js';
import { COURTS, ROSTER } from './players.js';

const MATCH = 282;
const FIRST_BOARD = 60; // from this depth up there are only boards, messages and buttons
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function createDemo({ game, settings }, scripts) {
  let movie, act;
  function begin() {
    const court = pick(Object.values(COURTS));
    const near = pick(ROSTER);
    const far = pick(ROSTER.filter((player) => player !== near));
    const players = [near, far].map((player) => ({ ...player, skills: player.sets[court.surface] }));
    const parent = {
      pname: players.map(({ name }) => name), players, court, modern: true, match_mode: 0,
      _world: () => [1, 0, 0, 1, 0, 0], gotoAndStop() {},
    };
    const own = { ...scripts, [MATCH]: { 1: (clip, it) => { clip._parent = parent; scripts[MATCH][1](clip, it); } } };
    movie = new Movie(game, MATCH, { scripts: own, settings: { ...settings, opponent: 'classic', serve_board: false } });
    movie._hover = () => {}; // the mouse belongs to the menu
    act = createBot(movie.root, court, Math.random, (code, down) => (down ? movie.keyDown(code) : movie.keyUp(code)), 12);
  }
  return {
    step() {
      if (!movie || movie.root.match_winner !== undefined) begin();
      act();
      movie.step();
      for (const [depth, clip] of movie.root._children) if (depth > FIRST_BOARD + 1) clip._visible = false;
    },
    paint(ctx, world, part) {
      movie?.draw(ctx, world[0], world[4], world[5], part);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#04102a8c'; // so that the title reads well over it
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    },
  };
}
