import { BY_DAY, ground_tint } from "../courts.js";
import { board, cell, dots, start, write } from "../ink.js";
import { icon } from "../match/sky.js";
import { WEATHER } from "../match/weather.js";
import { BOUNCE } from "../sound/ids.js";
import { clamp } from "../util.js";
import { back_to_opponent, choose_court } from "./flow.js";
import { music, part_of, SETTLE, strength_picker, ticks } from "./pieces.js";
import { NIGHT, YELLOW } from "../palette.js";

const FIRST_BUTTON = 425; // the first court's; the others follow
const SKIES = [null, ...Object.keys(WEATHER)];

// The kinds of weather to choose from for a quick match, and the name of the choice below the courts. null is any weather.
const SKY_STEP = 75;

function skies_page(ctx, world, chosen, over) {
  start(ctx, world);
  board(ctx, 34, 90, 532, 60);
  SKIES.forEach((kind, i) => {
    const x = 39 + i * SKY_STEP,
      lit = kind === chosen;

    cell(
      ctx,
      x,
      95,
      72,
      50,
      lit ? YELLOW : kind === over ? "#33330a" : undefined,
    );
    if (kind) {
      ctx.save();
      ctx.translate(x + 36, 113);

      if (lit) {
        ctx.fillStyle = NIGHT; // white clouds and snow need a dark ground
        ctx.beginPath();
        ctx.roundRect(-20, -15, 40, 29, 5);
        ctx.fill();
      }

      ctx.scale(0.9, 0.9);
      icon(ctx, kind);
      ctx.restore();
    } else
      dots(ctx, "?", x + 36, 122, {
        size: 26,
        align: "center",
        color: lit ? "#000000" : YELLOW,
      });
    dots(ctx, kind ? WEATHER[kind].name : "Any", x + 36, 141, {
      size: 14,
      align: "center",
      color: lit ? "#000000" : YELLOW,
    });
  });
  write(ctx, "OPPONENT", 198, 486, { size: 18, align: "right" });
}

function chosen_card(ctx, world, i) {
  start(ctx, world);
  Object.assign(ctx, { strokeStyle: YELLOW, lineWidth: 5 });
  ctx.beginPath();
  ctx.roundRect(34 + 190.3 * i, 160, 151.4, 286.9, 7);
  ctx.stroke();
}

export const court_select = {
  id: 420,
  script: {
    1: (t, movie) => {
      const { app } = movie,
        main = t._parent,
        { quick } = main;

      t.stop();
      let chosen = Math.max(
        0,
        BY_DAY.findIndex(({ surface }) => surface === app.picks.court),
      );
      const button = () => part_of(t, FIRST_BUTTON + chosen);

      t.mcChosen.paint = (ctx, world) => chosen_card(ctx, world, chosen);
      t.mcSky._visible = t.mcOpponent._visible = !!quick;

      if (quick) {
        strength_picker(t.mcOpponent, app);
        music(main, "start");
        t.heading = "COURT AND WEATHER";
        const under = () =>
          SKIES[
            clamp(Math.floor(t.mcSky._xmouse / SKY_STEP), 0, SKIES.length - 1)
          ];

        t.mcPage.paint = (ctx, world) =>
          skies_page(
            ctx,
            world,
            quick.sky,
            movie.hovered === t.mcSky ? under() : undefined,
          );
        t.mcSky.slides = true;
        t.mcSky.cells = SKIES.map((_, i) => [i * SKY_STEP, 1, 72, 50]);
        t.mcSky.at = () => SKIES.indexOf(quick.sky);

        t.mcSky.onPress = () => {
          quick.sky = under();
          app.on_sound(BOUNCE, {});
        };

        t.back = () => back_to_opponent(main);
      }

      BY_DAY.forEach((court, i) => {
        t[`court${i}`] = court.name;
        t[`note${i}`] = court.note;
        const { mcGround, mcNet } = t[`mcPic${i}`];

        mcGround.tint = mcNet.tint = ground_tint(court);
        // The bars exaggerate the small differences between the courts, so that they can be seen, and end on a whole light.
        const [speed, height] = [court.speed, court.height].map(
          ([n, d]) => n / d,
        );

        t[`mcSpeed${i}`].mcBar._xscale = Math.round((speed - 0.3) * 20) * 10;
        t[`mcBounce${i}`].mcBar._xscale = Math.round((height - 0.42) * 25) * 10;
      });
      const age = ticks(t),
        is_court = ({ _id }) => _id - FIRST_BUTTON in BY_DAY;

      t.focus = button;
      t.row = (clip) => (is_court(clip) ? button() : clip);

      t.chooses = (clip) => {
        if (is_court(clip)) chosen = clip._id - FIRST_BUTTON;

        return is_court(clip) || clip === t.mcSky || clip === t.mcOpponent;
      };

      t.on_court = (i) => {
        if (age() >= SETTLE) chosen = i;
      };

      t.takes_space = () => age() < SETTLE;

      t.mcSpace.onPress = () => {
        if (!t.takes_space()) t.mcSpace.gotoAndPlay(2);
      };

      t.after_space = () => choose_court(main, app, BY_DAY[chosen]);
    },
  },
  buttons: Object.fromEntries(
    BY_DAY.map((_, i) => [FIRST_BUTTON + i, { release: (t) => t.on_court(i) }]),
  ),
};
