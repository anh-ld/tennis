import { available_outfits, challenge_of } from "../career.js";
import { EVENTS } from "../courts.js";
import { board, cell, dots, heading, start, write } from "../ink.js";
import { BOUNCE } from "../sound/ids.js";
import { clamp } from "../util.js";
import { ticks, trophy } from "./pieces.js";
import { AMBER, ORANGE, YELLOW } from "../palette.js";

const OUTFIT_X = 45,
  OUTFIT_STEP = 73; // the row of outfits
const outfit_step = (count) =>
  count <= 7 ? OUTFIT_STEP : Math.floor(510 / count);

function shirt(ctx, x, y, color, lit) {
  ctx.globalAlpha = lit ? 1 : 0.35;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [i, [dx, dy]] of [
    [-8, -14],
    [-4, -11],
    [4, -11],
    [8, -14],
    [19, -6],
    [14, 3],
    [10, 0],
    [10, 16],
    [-10, 16],
    [-10, 0],
    [-14, 3],
    [-19, -6],
  ].entries())
    ctx[i ? "lineTo" : "moveTo"](x + dx, y + dy);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
}

// over is the number of the outfit under the mouse, or -1.
function trophies_page(
  ctx,
  world,
  { career, challenge, done, over, time, outfits },
) {
  start(ctx, world);
  heading(ctx, "TROPHIES", 300, 68, 40);
  EVENTS.forEach(({ name }, i) => {
    const x = 105 + i * 130;

    trophy(
      ctx,
      x,
      90,
      career.titles[i] > 0,
      time === undefined ? time : time + 150 - i * 14,
    );
    write(ctx, name, x, 164, { size: 13, align: "center" });
    write(ctx, career.titles[i] ? `x ${career.titles[i]}` : "-", x, 181, {
      size: 12,
      align: "center",
      color: AMBER,
    });
  });
  board(ctx, 45, 194, 270, 158);
  const rows = [
    ["Matches won", `${career.won} / ${career.played}`],
    ["Best winning run", career.best_streak],
    ["Longest rally", career.longest || "-"],
    ["Fastest serve", career.fastest ? `${career.fastest} KM/H` : "-"],
    ["Most aces", career.aces],
    ["Tournaments", career.cups],
    ["Grand Slams", career.slams],
  ];

  rows.forEach(([text, value], i) => {
    write(ctx, text, 57, 215 + i * 20, { size: 12 });
    cell(ctx, 200, 202 + i * 20, 104, 18);
    dots(ctx, value, 299, 216 + i * 20, {
      size: 15,
      align: "right",
      width: 94,
    });
  });
  board(ctx, 325, 194, 230, 158);
  write(ctx, "RIVALS", 337, 211, { size: 11 });
  write(ctx, "WON", 484, 211, { size: 11, align: "center" });
  write(ctx, "LOST", 527, 211, { size: 11, align: "center" });
  const rivals = Object.entries(career.rivals)
    .sort(([, a], [, b]) => b.won + b.lost - a.won - a.lost)
    .slice(0, 6);

  for (let i = 0; i < 6; i++) {
    const y = 217 + i * 21;
    const [name = "", { won = "", lost = "" } = {}] = rivals[i] ?? [];

    for (const [x, w] of [
      [335, 124],
      [463, 41],
      [508, 39],
    ])
      cell(ctx, x, y, w, 19);
    dots(ctx, name, 341, y + 14, { size: 15, width: 114 });
    dots(ctx, won, 484, y + 14, { size: 15, align: "center" });
    dots(ctx, lost, 527, y + 14, { size: 15, align: "center", color: ORANGE });
  }

  board(ctx, 45, 362, 510, 34);
  write(ctx, "TODAY", 57, 383, { size: 12 });
  cell(ctx, 105, 368, 440, 22);
  dots(ctx, done ? "DONE! COME BACK TOMORROW" : challenge, 325, 384, {
    size: 15,
    align: "center",
    width: 428,
  });
  const step = outfit_step(outfits.length),
    cardW = step - 7,
    centerX = Math.floor(cardW / 2);

  outfits.forEach(({ id, name, outfit = "#ffffff", open }, i) => {
    const x = OUTFIT_X + i * step;
    const ready = open(career),
      worn = career.outfit === id;

    ctx.fillStyle = "#000000";
    ctx.beginPath();
    ctx.roundRect(x, 406, cardW, 58, 6);
    ctx.fill();

    if (worn || over === i) {
      Object.assign(ctx, {
        strokeStyle: worn ? YELLOW : "#ffffff",
        lineWidth: 2,
      });
      ctx.stroke();
    }

    shirt(ctx, x + centerX, 428, outfit, ready);
    write(ctx, name, x + centerX, 458, {
      size: outfits.length > 7 ? 9.5 : 11,
      align: "center",
      color: ready ? "#ffffff" : "#8a8a8a",
      width: cardW - 4,
    });
  });
  const one = outfits[over];
  const text = !one
    ? "Click an outfit to play in it"
    : one.open(career)
      ? one.id === "own"
        ? one.need
        : `${one.name}: yours`
      : `${one.name}: ${one.need}`;

  write(ctx, text, 300, 484, { size: 13.5, align: "center", color: AMBER });
}

export const trophies = {
  id: 603,
  script: {
    1: (t, movie) => {
      const { app } = movie,
        { career } = app,
        day = app.date();
      const outfits = available_outfits(),
        step = outfit_step(outfits.length);

      t.stop();
      const time = ticks(t.mcPage);
      const under = () =>
        movie.hovered === t.mcOutfits
          ? clamp(Math.floor(t.mcOutfits._xmouse / step), 0, outfits.length - 1)
          : -1;

      t.mcPage.paint = (ctx, world) =>
        trophies_page(ctx, world, {
          career,
          challenge: challenge_of(day).text,
          done: career.last_challenge === day,
          over: under(),
          time: app.settings.effects ? time() : undefined,
          outfits,
        });
      t.mcOutfits.cells = outfits.map((_, i) => [i * step, 0, step - 7, 58]);
      t.mcOutfits.at = () =>
        outfits.findIndex(({ id }) => id === career.outfit);

      t.mcOutfits.onPress = () => {
        const { id, open } = outfits[under()];

        if (!open(career)) return;
        career.outfit = id;
        app.on_career();
        app.on_sound(BOUNCE, {});
      };

      t.after_space = () => t._parent.gotoAndStop("title");
    },
  },
};
