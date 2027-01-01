import { challenge_of, rivalry } from "../career.js";
import { ROUNDS } from "../cup.js";
import { paint_hero } from "../figure/hero.js";
import { board, cell, dots, heading, lettering, start, write } from "../ink.js";
import { habit_text } from "../match/brain.js";
import { weather_text } from "../match/weather.js";
import { FORMS } from "../form.js";
import { play } from "./flow.js";
import { podium, ticks } from "./pieces.js";
import { ORANGE, YELLOW } from "../palette.js";

const OFTEN = 55; // percent of first serves to one place: enough to wait for it

// What to try against a player, for the VS card. It is worked out from the numbers the computer plays them with.
function tip_against({
  style,
  skills: [forehand, backhand, , , , , , stamina],
}) {
  if (style.drop >= 2.5) return "Loves drop shots: be ready to run in";

  for (const [i, side] of ["right", "left"].entries()) {
    const [wide, body, middle] = style.first[i];

    if (body >= 35) return "Often serves at your body: step aside early";
    const goes =
      wide >= OFTEN ? "wide" : middle >= OFTEN ? "down the middle" : null;

    if (goes) return `When you return on the ${side}, expect the serve ${goes}`;
  }

  if (`${style.plans[0]}` === "slice,line")
    return "Slices slowly, then hits hard down the line: be ready";
  if (style.net >= 15) return "Comes to the net: pass them down the sides";
  if (style.deep >= 0.6)
    return "Waits far back: hit short, with the down arrow";
  if (forehand - backhand >= 2) return "The backhand is weaker: hit to it";
  if (stamina <= 6) return "Tires early: keep the rally going";
  if (style.risk >= 0.8)
    return "Goes for the lines: keep the ball in and wait for a miss";

  return "Learns where you like to hit: mix your shots";
}

const SLAM = 17; // the step at which VS lands

const versus_page =
  ({
    round,
    place,
    court,
    players,
    past,
    challenge,
    done,
    tip,
    habit,
    level,
    time,
    effects,
  }) =>
  (ctx, world, part) => {
    start(ctx, world);
    const now = effects ? time() + part : Infinity;
    const hit = now - SLAM;

    if (hit >= 0 && hit < 9)
      ctx.translate(
        Math.sin(hit * 2.6) * (9 - hit) * 0.7,
        Math.cos(hit * 3.1) * (9 - hit) * 0.7,
      );
    heading(ctx, round, 300, 76, 40);
    write(ctx, place, 300, 104, { size: 14.5, align: "center" });

    for (const [i, x] of [
      [0, 160],
      [1, 440],
    ]) {
      podium(ctx, x, 303, 84, 9, court);
      const away = Math.max(0, 1 - Math.max(0, now - 4) / 8) ** 2 * 330;

      paint_hero(ctx, x + (i ? away : -away), 308, 160, players[i], {
        time: time() + part + i * 40,
        yaw: i ? -0.3 : 0.3,
      });
      heading(ctx, players[i].name, x, 360, 29);
      write(ctx, players[i].trait.text, x, 382, {
        size: 12,
        align: "center",
        width: 250,
      });
    }

    if (now > SLAM - 5) {
      ctx.save();
      const near = 1 + 4 * Math.max(0, (SLAM - now) / 5) ** 2;

      ctx.globalAlpha = Math.min(1, 1.6 / near);
      ctx.translate(300, 215);
      ctx.scale(near, near);
      lettering(ctx, [{ c: "VS", x: 0, y: 25 }], 72);
      dots(ctx, level, 0, 58, { size: 20, align: "center" });
      ctx.restore();
    }

    board(ctx, 45, 398, 510, 66);

    for (const [text, x, w, value, hot] of [
      ["FORM", 57, 150, players[0].form, players[0].form === FORMS.off.name],
      ["WON", 221, 72, past.won],
      ["LOST", 307, 72, past.lost],
      ["FORM", 393, 150, players[1].form, players[1].form === FORMS.off.name],
    ]) {
      write(ctx, text, x + w / 2, 413, { size: 10.5, align: "center" });
      cell(ctx, x, 419, w, 34);
      dots(ctx, value, x + w / 2, 443, {
        size: 21,
        align: "center",
        color: hot ? ORANGE : YELLOW,
        width: w - 8,
      });
    }

    if (tip)
      write(ctx, tip, 300, 484, {
        size: 13.5,
        align: "center",
        color: YELLOW,
        width: 510,
      });
    if (habit)
      write(ctx, `${players[1].name} remembers: ${habit}`, 300, 504, {
        size: 13,
        align: "center",
        width: 510,
      });
    if (challenge)
      write(
        ctx,
        `Challenge of the day: ${challenge}${done ? " (done)" : ""}`,
        300,
        568,
        { size: 11.5, align: "center", width: 520 },
      );
  };

export const versus = {
  id: 601,
  script: {
    1: (t, { app }) => {
      const main = t._parent,
        {
          cup,
          fixture: { players, court, weather, place, opponent, memory },
        } = main,
        { career, settings } = app;
      const them = players[1],
        day = app.date();

      t.stop();
      t.mcPage.paint = versus_page({
        round: cup ? ROUNDS[cup.rounds.length] : "QUICK MATCH",
        place: `${place}${cup?.rival === them.name ? " - REMATCH" : ""} - ${weather_text(weather)}`,
        court,
        players,
        past: rivalry(career, them.name),
        challenge: cup && challenge_of(day).text,
        done: career.last_challenge === day,
        level: opponent,
        tip: tip_against(them),
        habit: habit_text(memory),
        time: ticks(t.mcPage),
        effects: settings.effects,
      });
      if (!cup) t.back = () => main.gotoAndStop("court");
      t.after_space = () => play(main, app);
    },
  },
};
