import { COURTS, ground_tint } from '../courts.js';
import { board, cell, dots, NIGHT, start, write, YELLOW } from '../ink.js';
import { icon, WEATHER } from '../match/weather.js';
import { BOUNCE } from '../sound/ids.js';
import { clamp } from '../util.js';
import { choose_court } from './flow.js';
import { music, SETTLE, strength_picker, ticks } from './pieces.js';

const PICKABLE = [COURTS.hard, COURTS.clay, COURTS.grass];
const SKIES = [null, ...Object.keys(WEATHER)];

// The kinds of weather to choose from for a quick match, and the name of the choice below the courts. null is any weather.
const SKY_STEP = 75;
function skies_page(ctx, world, chosen, over) {
  start(ctx, world);
  board(ctx, 34, 90, 532, 60);
  SKIES.forEach((kind, i) => {
    const x = 39 + i * SKY_STEP, lit = kind === chosen;
    cell(ctx, x, 95, 72, 50, lit ? YELLOW : kind === over ? '#33330a' : undefined);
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
    } else dots(ctx, '?', x + 36, 122, { size: 26, align: 'center', color: lit ? '#000000' : YELLOW });
    dots(ctx, kind ? WEATHER[kind].name : 'Any', x + 36, 141, { size: 14, align: 'center', color: lit ? '#000000' : YELLOW });
  });
  write(ctx, 'OPPONENT', 198, 534, { size: 18, align: 'right' });
}

export const court_select = {
  id: 420,
  script: {
    1: (t, movie) => {
      const { app } = movie, main = t._parent, { quick } = main;
      t.stop();
      t.mcSky._visible = t.mcOpponent._visible = !!quick;
      if (quick) {
        strength_picker(t.mcOpponent, app);
        music(main, 'start');
        t.heading = 'COURT AND WEATHER';
        const under = () => SKIES[clamp(Math.floor(t.mcSky._xmouse / SKY_STEP), 0, SKIES.length - 1)];
        t.mcPage.paint = (ctx, world) => skies_page(ctx, world, quick.sky, movie.hovered === t.mcSky ? under() : undefined);
        t.mcSky.cells = SKIES.map((_, i) => [i * SKY_STEP, 1, 72, 50]);
        t.mcSky.at = () => SKIES.indexOf(quick.sky);
        t.mcSky.onPress = () => {
          quick.sky = under();
          app.on_sound(BOUNCE, {});
        };
        t.back = () => {
          music(main, 'start_end');
          quick.picks.pop();
          main.gotoAndStop('tournament_init');
        };
      }
      PICKABLE.forEach((court, i) => {
        t[`court${i}`] = court.name;
        t[`note${i}`] = court.note;
        const { mcGround, mcNet } = t[`mcPic${i}`];
        mcGround.tint = mcNet.tint = ground_tint(court);
        // The bars exaggerate the small differences between the courts, so that they can be seen, and end on a whole light.
        const [speed, height] = [court.speed, court.height].map(([n, d]) => n / d);
        t[`mcSpeed${i}`].mcBar._xscale = Math.round((speed - 0.3) * 20) * 10;
        t[`mcBounce${i}`].mcBar._xscale = Math.round((height - 0.42) * 25) * 10;
      });
      const last = Math.max(0, PICKABLE.findIndex(({ surface }) => surface === app.picks.court));
      t.focus = () => [...t._children.values()].find(({ _id }) => _id === 425 + last);
      const age = ticks(t);
      t.on_court = (court) => { if (age() >= SETTLE) choose_court(main, app, court); };
    },
  },
  buttons: Object.fromEntries(PICKABLE.map((court, i) => [425 + i, { release: (t) => t.on_court(court) }])),
};
