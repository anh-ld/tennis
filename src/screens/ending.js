import { after } from "../clips.js";
import { events_of, is_season, ROUNDS } from "../cup.js";
import { paint_hero } from "../figure/hero.js";
import { pose_at } from "../figure/poses.js";
import { board, cell, dots, heading, lettering, start } from "../ink.js";
import { winner_games } from "../score.js";
import { ENDING_MUSIC } from "../sound/ids.js";
import { hide_net, podium, ticks, trophy } from "./pieces.js";
import { CYAN, EMBER, ORANGE, PINK, YELLOW } from "../palette.js";

// Paper falling over a champion, `time` steps after it began.
const PAPER_COLORS = ["#ffe000", EMBER, PINK, CYAN, "#9be03c", "#ffffff"];

function confetti(ctx, world, time) {
  start(ctx, world);

  for (let i = 0; i < 210; i++) {
    const chance = (n) => Math.abs(Math.sin(i * n) * 9999) % 1; // the same for a piece all the way down
    const speed = 1.4 + chance(3.7) * 2;
    const y = ((time * speed + chance(7.3) * 700) % 700) - 50;

    if (y > time * speed) continue;
    ctx.setTransform(...world);
    ctx.translate(chance(5.1) * 1400 - 400 + 14 * Math.sin(time / 14 + i), y);
    ctx.rotate(time / 11 + i);
    ctx.fillStyle = PAPER_COLORS[i % PAPER_COLORS.length];
    ctx.fillRect(
      -5,
      -3 * Math.cos(time / 6 + i),
      10,
      6 * Math.cos(time / 6 + i),
    );
  }
}

// The champion's podium. The figure stands on it, and rows are the results shown so far.
function ending_page(
  ctx,
  world,
  part,
  { champion, court, title, rows, time, effects },
) {
  if (effects) confetti(ctx, world, time);
  start(ctx, world);
  lettering(ctx, [{ c: "Congratulations!", x: 300, y: 82 }], 56);
  podium(ctx, 184, 312, 104, 26, court);
  paint_hero(ctx, 180, 320, 148, champion, {
    time: time + part,
    pose: pose_at("win", 1, time + part),
  });
  ctx.save();
  ctx.translate(400, 128);
  ctx.scale(3.9, 3.9);
  trophy(ctx, 0, 0, true, effects ? time + part : undefined);
  ctx.restore();
  board(ctx, 45, 345, 510, 196);

  if (!rows.length) {
    heading(ctx, title, 300, 394, 35);
    cell(ctx, 65, 414, 470, 104);
    dots(ctx, champion.name, 300, 490, {
      size: 72,
      align: "center",
      width: 440,
    });
  }

  rows.forEach(([what, result], i) => {
    const y = 354 + i * 36;

    cell(ctx, 55, y, result ? 170 : 490, 33);
    dots(ctx, what, result ? 65 : 300, y + 24, {
      size: 22,
      align: result ? "left" : "center",
      color: result ? ORANGE : YELLOW,
      width: result ? 150 : 470,
    });
    if (!result) return;
    cell(ctx, 229, y, 316, 33);
    dots(ctx, result, 387, y + 24, { size: 22, align: "center", width: 300 });
  });
}

const next_after = (count) => (t) => after(t, count, () => t.nextFrame());

const ROW_TIME = 242,
  LAST_ROW_TIME = 122; // steps

// What the champion did, as [what, result].
function results_of(cup) {
  const { titles, rounds, draw } = cup;

  if (is_season(cup))
    return events_of(cup).map(({ name }, i) => [
      name,
      titles.includes(i) ? "WON" : "LOST",
    ]);

  return rounds.map(([{ win, lose, low }], i) => [
    ROUNDS[i],
    `${draw[win]} ${winner_games(low)} - ${low} ${draw[lose]}`,
  ]);
}

function title_of(cup) {
  const won = cup.titles.length,
    all = events_of(cup).length;

  if (!is_season(cup)) return "You win the championship";

  return won === all
    ? "GRAND SLAM! All four titles"
    : `You won ${won} of ${all} titles`;
}

export const ending = {
  id: 351,
  script: {
    1: (t, { app }) => {
      hide_net(t);
      app.on_mood(""); // the ending has its own music
      next_after(30)(t);
    },
    2: (t, { app: { settings } }) => {
      const {
        cup,
        fixture: {
          players: [champion],
          court,
        },
      } = t._parent;

      t.stop();
      t.mcCongra._alpha = 100;
      t.rows = [];
      t.mcMes._visible = false; // the original wrote the rows there, one at a time
      const time = ticks(t.mcPage);

      t.mcPage.paint = (ctx, world, part) =>
        ending_page(ctx, world, part, {
          champion,
          court,
          title: title_of(cup),
          rows: t.rows,
          time: time(),
          effects: settings.effects,
        });

      t.onEnterFrame = () => {
        t.mcCongra._alpha -= 1;
        if (t.mcCongra._alpha > 0) return;
        t.onEnterFrame = null;
        t.nextFrame();
      };
    },
    3: next_after(200),
    4: (t) => {
      t.stop();
      t.mcCongra._alpha = 0;

      t.onEnterFrame = () => {
        t.mcCongra._alpha += 2;
        if (t.mcCongra._alpha < 100) return;
        t.onEnterFrame = null;
        t.gotoAndPlay(5);
      };
    },
    6: next_after(30),
    7: next_after(30),
    8: (t) => {
      const rows = [...results_of(t._parent.cup), ["Thank you for playing!"]],
        end = (rows.length - 1) * ROW_TIME + LAST_ROW_TIME;
      let time = 0;

      t.stop();

      t.onEnterFrame = () => {
        t.rows = rows.slice(0, Math.floor(time / ROW_TIME) + 1);
        if (++time < end) return;
        t.onEnterFrame = null;
        t.nextFrame();
      };
    },
    9: (t, { app }) => {
      t.after_space = () => {
        app.on_sound(ENDING_MUSIC, { stop: true });
        t._parent.gotoAndStop("title");
      };

      t.stop();
    },
  },
};
