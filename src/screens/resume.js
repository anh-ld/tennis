import { dressed } from "../career.js";
import { event_of, events_of, ROUNDS } from "../cup.js";
import { paint_hero } from "../figure/hero.js";
import { choice, heading, start, write } from "../ink.js";
import { player_named } from "../players.js";
import { begin_season, continue_season } from "./flow.js";
import { podium, ticks, trophy } from "./pieces.js";
import { YELLOW } from "../palette.js";

// The season that waits: who, where, and the cups so far. over() is 0 on Continue and 1 on New season.
const resume_page =
  ({ season, player, time, over }) =>
  (ctx, world, part) => {
    const { name: place, court } = event_of(season);

    start(ctx, world);
    heading(ctx, "YOUR SEASON", 300, 78, 40);
    podium(ctx, 165, 290, 78, 12, court);
    paint_hero(ctx, 165, 295, 158, player, { time: time() + part, yaw: 0.25 });
    heading(ctx, player.name, 405, 142, 32);
    write(ctx, `${place} - ${ROUNDS[season.rounds.length]}`, 405, 170, {
      size: 16,
      align: "center",
    });
    events_of(season).forEach(({ name }, i) => {
      const x = 306 + i * 66;

      trophy(
        ctx,
        x,
        200,
        season.titles.includes(i),
        time() + part + 150 - i * 14,
      );
      write(ctx, name, x, 274, {
        size: 10.5,
        align: "center",
        color: i === season.event ? YELLOW : "#ffffff",
      });
    });
    ["CONTINUE", "NEW SEASON"].forEach((text, i) =>
      choice(ctx, text, 110, 340 + i * 70, 380, 46, over() === i && YELLOW, 32),
    );
  };

export const resume = {
  id: 627,
  script: {
    1: (t, movie) => {
      const { app } = movie,
        { season } = app.career;

      t.stop();
      const player = dressed(player_named(season.draw[0]), app.career);

      t.mcPage.paint = resume_page({
        season,
        player,
        time: ticks(t.mcPage),
        over: () => [t.mcGo, t.mcNew].indexOf(movie.hovered),
      });
      t.focus = () => t.mcGo;
      t.after_space = () => continue_season(t._parent, app);
      t.mcGo.onPress = t.after_space;
      t.mcNew.onPress = () => begin_season(t._parent);
    },
  },
};
