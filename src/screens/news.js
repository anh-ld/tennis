import { paint_hero } from "../figure/hero.js";
import { pose_at } from "../figure/poses.js";
import { board, cell, dots, heading, LABEL, start, write } from "../ink.js";
import { winner_games } from "../score.js";
import { after_report } from "./flow.js";
import { podium, ticks } from "./pieces.js";
import { ORANGE, YELLOW } from "../palette.js";

function wrap(ctx, text, width, size) {
  ctx.font = `${size}px ${LABEL}`;
  const lines = [""];

  for (const word of text.split(" ")) {
    const longer = `${lines.at(-1)} ${word}`.trim();

    if (lines.at(-1) && ctx.measureText(longer).width > width) lines.push(word);
    else lines[lines.length - 1] = longer;
  }

  return lines;
}

// The report after a match. news are the titles, challenge, outfits and records just earned, and others the round's other matches.
const report_page =
  ({
    headline,
    quip,
    names,
    score,
    won,
    you,
    them,
    longest,
    news,
    others,
    place,
    court,
    winner,
    again,
    time,
  }) =>
  (ctx, world, part) => {
    start(ctx, world);
    const size = 30,
      titles = wrap(ctx, headline.toUpperCase(), 360, size); // clear of the back button

    titles.forEach((text, i) =>
      heading(ctx, text, 300, (titles.length > 1 ? 62 : 77) + i * 32, size),
    );
    write(ctx, place, 300, 116, { size: 14.5, align: "center" });
    const below = news.length || others.length;
    const y = below ? 0 : 40;

    podium(ctx, 150, 322 + y, 84, 9, court);
    paint_hero(ctx, 150, 327 + y, 140, winner, {
      time: time() + part,
      pose: pose_at("win", 1, time() + part),
    });

    board(ctx, 268, 134 + y, 287, 218);
    names.forEach((name, i) =>
      write(ctx, name, 422 + i * 83, 151 + y, {
        size: 12.5,
        align: "center",
        width: 78,
      }),
    );
    [
      ["Games", ...score],
      ["Winners", you.winners, them.winners],
      ["Aces", you.aces, them.aces],
      ["Double faults", you.faults, them.faults],
      ["Fastest km/h", you.fastest || "-", them.fastest || "-"],
      ["Longest rally", longest],
    ].forEach(([text, ...values], row) => {
      const top = 159 + y + row * 31;

      write(ctx, text, 279, top + 18, { size: 12.5, width: 98 });
      values.forEach((value, i) => {
        const w = values.length > 1 ? 80 : 163,
          x = 382 + i * 83;

        cell(ctx, x, top, w, 27);
        dots(ctx, value, x + w / 2, top + 20, {
          size: 22,
          align: "center",
          color: !row && won === !!i ? ORANGE : YELLOW,
        });
      });
    });

    if (below) board(ctx, 45, 364, 510, 112);

    if (news.length) {
      cell(ctx, 55, 374, 490, 92);
      const shown = news.slice(0, 3);

      shown.forEach((text, i) =>
        dots(ctx, text, 300, 426 - (shown.length - 1) * 13 + i * 26, {
          size: 19,
          align: "center",
          width: 474,
        }),
      );
    } else {
      if (below)
        write(ctx, "Other matches", 300, 381, { size: 12.5, align: "center" });
      others.slice(0, 3).forEach(([first, low, second], i) => {
        const top = 388 + i * 28;

        for (const [text, x, w, color] of [
          [first, 55, 198, YELLOW],
          [`${winner_games(low)} - ${low}`, 257, 86, YELLOW],
          [second, 347, 198, ORANGE],
        ]) {
          cell(ctx, x, top, w, 24);
          dots(ctx, text, x + w / 2, top + 18, {
            size: 19,
            align: "center",
            color,
            width: w - 8,
          });
        }
      });
    }

    write(ctx, quip, 300, 499, {
      size: 13.5,
      align: "center",
      color: YELLOW,
      width: 510,
    });
    if (again) write(ctx, "Play again", 372, 537, { size: 15 });
    write(ctx, "Report by anh-ld", 552, 568, {
      size: 9,
      align: "right",
      color: "#8fb0f0",
    });
  };

export const news = {
  id: 602,
  script: {
    1: (t, { app }) => {
      const main = t._parent;

      t.stop();
      app.on_mood("groove");
      t.mcPage.paint = report_page({ ...main.report, time: ticks(t.mcPage) });
      t.after_space = () => after_report(main, app);
    },
  },
};
