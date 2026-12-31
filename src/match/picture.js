// Everything that is seen of a match, from the stands to the replay. The parts of it listen to the match, as src/match/rules.js tells it.
import { ground_tint, signs_of, turf_of } from '../courts.js';
import { create_camera } from './camera.js';
import { create_celebrations } from './celebrate.js';
import { paint_surface } from './court.js';
import { create_effects } from './effects.js';
import { create_cast, create_figure } from './figures.js';
import { create_marks } from './marks.js';
import { paint_shape } from '../movie.js';
import { create_reasons } from './reasons.js';
import { create_kept } from './kept.js';
import { create_scoreboard } from './scoreboard.js';
import { create_spectacle } from './spectacle.js';
import { create_stadium } from './stadium.js';
import { create_tips } from './tips.js';
import { create_tv } from './tv.js';
import { create_sky, WEATHER } from './weather.js';

const NET = [-215, -60, 225, 30]; // all of the net with its posts, in its own units
const NO_TV = { on: () => false, replaying: () => false, takes_space: () => false };
const norm = (x, y, z) => { const d = Math.hypot(x, y, z); return [x / d, y / d, z / d]; };
const NIGHT_LIGHT = { sun: [1.32, 1.32, 1.38], sky: [0.34, 0.40, 0.64], dir: norm(-0.36, 0.85, 0.38), fill: [0.30, 0.36, 0.58] };
const SUN_DIR = norm(-0.52, 0.70, 0.49);
const HIGH_DIR = norm(-0.22, 0.92, 0.32);
const DULL_FILL = [0.16, 0.18, 0.22], NO_FILL = [0, 0, 0];
const SUNSET = Array.from({ length: 6 }, (_, s) => ({
  sun: [1.42 + s * 0.04, 1.3 - s * 0.05, 1.1 - s * 0.08],
  sky: [0.52 + s * 0.015, 0.58 - s * 0.01, 0.74 - s * 0.02],
  dir: norm(-0.52 - s * 0.06, 0.70 - s * 0.07, 0.49 - s * 0.02),
  fill: [0.05 * (s / 5), 0.03 * (s / 5), 0.04 * (s / 5)],
}));
function scene_light({ night, climate, sun }) {
  if (night) return () => NIGHT_LIGHT;
  if (climate.light) {
    const fixed = { ...climate.light, dir: climate.high ? HIGH_DIR : SUN_DIR, fill: climate.dull ? DULL_FILL : NO_FILL };
    return () => fixed;
  }
  return () => SUNSET[sun()];
}

// played is the court as it plays in this weather. Returns the parts, holds(), which says that a replay needs the match to stand still,
// takes_space(), which offers a press of Space to the replay, and reviews, what a closer look at a ball adds to the match's clip.
export function create_picture(t, app, { players: who, court, weather, city }, played) {
  const { settings } = app, { effects } = settings;
  const { mcBall, mcGround } = t;
  // How the weather looks. At night the lamps shine in every weather.
  const { ground: cover, ...look } = weather && effects ? WEATHER[weather.kind] : {}, night = !!court.night;
  const climate = night ? { cover } : { cover, dull: look.dull, high: look.high, grade: look.grade, light: look.light, sky: look.sky };
  // The sun sinks with every game, unless clouds or the night hide it.
  const sun = () => (effects && !night && !climate.dull ? Math.min(5, t.gpoint[0] + t.gpoint[1]) : 0);
  const light = scene_light({ night, climate, sun });
  const players = [t.mcPlayer0, t.mcPlayer1];
  const figures = players.map((mc, i) => create_figure(mc, who[i], { back: i === 0, ground: turf_of(court)[0], light, ball: effects ? mcBall : null }));
  const cast = create_cast(players, figures);

  const signs = signs_of(court);
  const stadium = create_stadium({ t, court, effects, sun, day: app.date(), city, signs, climate, kits: who.map(({ outfit }) => outfit) });
  const board = create_scoreboard(t, settings);
  const reasons = create_reasons(t);
  const sky = weather && create_sky(weather, effects);
  const tv = effects ? create_tv(t, who, figures, () => create_camera({ court, signs, climate, light, fans: stadium.fans, fan_sheet: stadium.fan_sheet })) : NO_TV;
  const extras = effects ? create_effects(t, court, played, cast, { night, dull: climate.dull, high: climate.high, mirror: cover === 'wet' && court.surface === 'hard', sun }) : null;
  const spectacle = create_spectacle(t, app);
  const marks = effects ? create_marks(t, court) : null;
  const feelings = effects ? create_celebrations(t, who, tv) : null;

  const tips = settings.tips ? create_tips(t, app, played) : null;
  t.tips = tips;

  const ground = t.mcNet.tint = ground_tint(court);
  t.mcNet.keep = NET;
  mcGround._visible = false; // it is part of the stadium's picture
  t.mcStep0.tint = t.mcStep1.tint = () => court.dust;
  const { game } = t._movie, lines = game.shapes[mcGround._id].paths.filter(({ stroke }) => stroke);
  t.mcStadium.paint = (ctx, world, part) => {
    if (tv.replaying()) return; // the TV camera covers it
    stadium.paint(ctx, world, (own) => {
      paint_shape(game, mcGround._id, own, world, ground);
      if (effects) paint_surface(own, world, court, lines, climate);
    });
    sky?.splashes(ctx, world);
    marks?.paint(ctx, world);
    if (!tv.on()) {
      tips?.paint_spot(ctx, world);
      spectacle.paint_words(ctx, world, part);
    }
    cast.draw(world, part);
  };
  const keep_top = create_kept(600, 44);
  t.mcScore.paint = (ctx, world, part) => {
    keep_top(ctx, world, `${sky && !tv.on()} ${board.seen(part)}`, (own, world) => {
      if (!tv.on()) sky?.badge(own, world);
      board.paint(own, world, part);
    });
  };
  t.mcOver.paint = (ctx, world, part) => {
    if (tv.replaying()) return;
    if (!tv.on()) {
      extras?.paint(ctx, world);
      reasons.paint(ctx, world);
    }
    sky?.falling(ctx, world);
    stadium.paint_over(ctx, world);
    if (!tv.on()) {
      spectacle.paint(ctx, world, part);
      tips?.paint(ctx, world, part);
    }
  };
  if (effects) t.mcTv.paint = (ctx, world, part) => {
    tv.paint(ctx, world, part);
    if (tv.replaying()) sky?.falling(ctx, world);
  };
  t.mcTrail._visible = effects;
  t.all_for_vietnam = stadium.all_for_vietnam;

  return { holds: tv.on, takes_space: tv.takes_space, reviews: effects ? { review: tv.review, reviewing: tv.reviewing, review_takes_space: tv.review_takes_space } : {}, parts: [tv, stadium, board, reasons, sky, extras, spectacle, marks, feelings, tips].filter(Boolean) };
}
