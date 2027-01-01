import { event_of, events_of, is_season, opponent_of, ROUNDS } from "../cup.js";
import { choice, line, start, write } from "../ink.js";
import { winner_games } from "../score.js";
import { next_match } from "./flow.js";
import { lit_up, ticks } from "./pieces.js";
import { AMBER, GOLD, ORANGE, YELLOW } from "../palette.js";

const DOWN = () => ORANGE; // the color of a skill that the form of the day lowers

// The line that a place follows through the bracket after `won` wins.
export function path_of(place, won) {
  const side = place >= 8 ? -1 : 1;
  let x = place >= 8 ? 440 : 160;
  let y = 150 + (place % 8) * 40;
  const points = [
    [x, y],
    [(x += 40 * side), y],
  ];

  for (let round = 1; round <= won; round++) {
    const upper = Math.floor(place / 2 ** (round - 1)) % 2 === 0;

    y += (upper ? 20 : -20) * 2 ** (round - 1);
    points.push([x, y], [(x += (round === 3 ? 10 : 40) * side), y]);
  }

  return points;
}

// The names of the bracket, you in yellow and your opponent in orange. Winners go on along the lines, and losers grow dim.
function bracket_page(ctx, world, { draw, rounds }, opponent, age) {
  start(ctx, world);
  const lost = new Set(rounds.flat().map(({ lose }) => lose));

  rounds.forEach((results, round) =>
    results.forEach(({ win, low }) => {
      if (!lit_up(age, 8 + 4 * round)) return;
      const points = path_of(win, round + 1);

      Object.assign(ctx, {
        strokeStyle: GOLD,
        lineWidth: 3,
        lineJoin: "round",
      });
      ctx.beginPath();
      points
        .slice(2 * round + (round ? 1 : 0))
        .forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x, y));
      ctx.stroke();
      const [[x1, y], [x2]] = points.slice(-2);

      if (round < 2)
        write(ctx, `${winner_games(low)}-${low}`, (x1 + x2) / 2, y - 5, {
          size: 11,
          align: "center",
        });
    }),
  );
  draw.forEach((name, i) => {
    ctx.globalAlpha = lost.has(i) ? 0.4 : 1;
    choice(
      ctx,
      lit_up(age, (i % 8) * 1.5) ? name : "",
      i < 8 ? 40 : 446,
      137 + 40 * (i % 8),
      114,
      26,
      i === 0 ? YELLOW : i === opponent && AMBER,
      18,
    );
  });
  ctx.globalAlpha = 1;
}

export const bracket = {
  id: 337,
  script: {
    1: (t, { app }) => {
      const main = t._parent,
        { cup } = main,
        { name: place, court } = event_of(cup),
        round = cup.rounds.length,
        opponent = opponent_of(cup);
      const count = events_of(cup).length;

      t.stop();
      app.on_mood("groove");
      const players = next_match(main, app);

      t.match_txt = ROUNDS[round];
      t.event_txt = is_season(cup)
        ? `${place} - ${court.name.toUpperCase()}  ${cup.event + 1}/${count}     TITLES ${cup.titles.length}`
        : place;
      t.vs_txt = players.map(({ name }) => name).join(" vs ");

      t.mcLine.paint = (ctx, world) => {
        start(ctx, world);
        for (const place of [0, opponent])
          line(ctx, AMBER, 6, ...path_of(place, round));
      };

      const time = ticks(t.mcPage);

      t.mcPage.paint = (ctx, world) =>
        bracket_page(
          ctx,
          world,
          cup,
          opponent,
          app.settings.effects ? time() : Infinity,
        );
      // The board shows what the form of the day did to each skill.
      const { mcBoard } = t;

      players.forEach(({ name, form, skills, sets }, i) => {
        const changes = skills.map(
          (value, j) => value - sets[court.surface][j],
        );

        mcBoard[`name${i}`] = name;
        mcBoard[`mcForm${i}`].txt = form.toUpperCase();
        if (changes.some((change) => change < 0))
          mcBoard[`mcForm${i}`].tint = DOWN;
        changes.forEach((change, j) => {
          const cell = mcBoard[`mcCell${i}${j}`];

          cell.txt = change > 0 ? `+${change}` : change || "";
          if (change < 0) cell.tint = DOWN;
        });
      });
      t.after_space = () => main.gotoAndStop("versus");
    },
  },
};
