import { SURFACES } from "../courts.js";
import { is_season } from "../cup.js";
import { paint_hero } from "../figure/hero.js";
import { choice, start } from "../ink.js";
import { ROSTER } from "../players.js";
import { choose_player, court_of, leave_players } from "./flow.js";
import { lit_up, music, part_of, podium, SETTLE, UNLIT } from "./pieces.js";
import { AMBER, YELLOW } from "../palette.js";

const FIRST_BUTTON = 283; // the first player's; the others follow
const TAB_STEP = 74; // from one court on the ratings board to the next, as placed in game.json
const MARK_X = 17; // the ball that marks the chosen court
const REST = 4; // steps the mouse rests on a player before their skills show

// The names to pick from. lit is the number of the one under the mouse or shown, and taken of the one you picked while you
// pick an opponent. figure is the player on the podium and since when, in steps. The names light up in turn as the page ages.
function names_page(
  ctx,
  world,
  part,
  { court, lit, figure: { player, time }, age, taken },
) {
  start(ctx, world);
  podium(ctx, 478, 300, 62, 12, court);
  if (player)
    paint_hero(
      ctx,
      482,
      304 -
        26 * Math.max(0, Math.sin(Math.min(1, (time + part) / 9) * Math.PI)),
      165,
      player,
      { time: time + part },
    );
  ROSTER.forEach(({ name }, i) =>
    choice(
      ctx,
      lit_up(age, (i % 8) + 4 * (i >> 3)) ? name : "",
      40 + 170 * (i >> 3),
      98 + 30 * (i % 8),
      166,
      27,
      taken === i ? AMBER : lit === i && YELLOW,
    ),
  );
}

export const player_select = {
  id: 316,
  script: {
    1: (t, movie) => {
      const { app } = movie,
        main = t._parent,
        { quick } = main,
        picks = quick?.picks ?? [],
        court = court_of(main);
      const bars = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => t[`mcBar${i}`]); // the last is stability
      const { mcBoard, mcTabs } = t;
      let surface = court.surface; // the tabs switch it, which changes nothing but what is shown
      let shown = null,
        age = 0;
      let over = null,
        rested = 0; // the player last under the mouse, and for how long

      t.figure = { player: null, time: 0 };

      const show = () => {
        mcBoard.mcMark._x = MARK_X + SURFACES.indexOf(surface) * TAB_STEP;
        SURFACES.forEach((name, i) => {
          mcBoard[`mcRating${i}`].tint = name === surface ? null : UNLIT;
        });
        if (shown === null) return;
        const { sets, stability, ratings, trait } = ROSTER[shown];

        [...sets[surface], stability].forEach((value, i) => {
          bars[i].num_txt = value;
          bars[i].mcBar._xscale = value * 10;
          bars[i]._visible = true;
        });
        SURFACES.forEach((name, i) => {
          mcBoard[`mcRating${i}`].txt = ratings[name];
        });
        t.trait_txt = trait.text;
      };

      // Whom you picked the last time for what is asked now, or -1.
      const last = () =>
        ROSTER.findIndex(
          (player) =>
            player.name === app.picks[picks.length ? "them" : "you"] &&
            !picks.includes(player),
        );

      t.turn = () => picks.length;

      t.focus = () => {
        const pn =
          last() < 0
            ? ROSTER.findIndex((player) => !picks.includes(player))
            : last();

        return part_of(t, FIRST_BUTTON + pn);
      };

      const begin = () => {
        t.logo608 = picks.length ? "SELECT OPPONENT" : "SELECT YOUR PLAYER";
        age = 0;
        if (last() < 0 || picks.length === 2) return;
        shown = last();
        t.figure = { player: ROSTER[shown], time: 0 };
      };

      t.on_over = (pn) => {
        over = pn;
        rested = 0;
      };

      // Only a player the mouse rests on shows, so that those crossed on the way to the tabs do not.
      t.onEnterFrame = () => {
        if (++age === 1 && shown !== null) show(); // by now the bars have their parts
        t.figure.time++;
        if (++rested !== REST || movie.hovered?._id !== FIRST_BUTTON + over)
          return;
        shown = over;
        show();
        t.figure = { player: ROSTER[shown], time: 0 };
      };

      t.on_tab = (tab) => {
        surface = SURFACES[tab];
        show();
      };

      t.on_click = (pn) => {
        const player = ROSTER[pn];

        if (age < SETTLE || picks.includes(player)) return;
        if (!quick) return choose_player(main, app, player);
        picks.push(player);
        begin();
        if (picks.length === 2) main.gotoAndStop("court");
      };

      t.back = () => {
        if (picks.pop()) begin();
        else leave_players(main);
      };

      t.stop();
      for (const bar of bars) bar._visible = false;

      t.mcPage.paint = (ctx, world, part) => {
        const under = movie.hovered?._id - FIRST_BUTTON;

        names_page(ctx, world, part, {
          court,
          figure: t.figure,
          age: app.settings.effects ? age : Infinity,
          taken: ROSTER.indexOf(picks[0]),
          lit: under >= 0 && under < ROSTER.length ? under : shown,
        });
      };

      mcTabs._visible = !!quick || is_season(main.cup);
      begin();
      if (shown === null) show();
      music(main, "select");
    },
  },
  buttons: {
    ...Object.fromEntries(
      ROSTER.map((_, pn) => [
        FIRST_BUTTON + pn,
        { rollOver: (t) => t.on_over(pn), release: (t) => t.on_click(pn) },
      ]),
    ),
    ...Object.fromEntries(
      SURFACES.map((_, i) => [
        433 + i,
        { release: (t) => t._parent.on_tab(i) },
      ]),
    ),
  },
};
