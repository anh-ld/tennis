// Everything that is seen of a match, from the stands to the replay. The parts of it listen to the match, as src/match/rules.js tells it.
import { ground_tint, signs_of, turf_of } from "../courts.js";
import { create_camera } from "./camera.js";
import { create_celebrations } from "./celebrate.js";
import { paint_surface } from "./court.js";
import { create_effects } from "./effects.js";
import { create_cast, create_figure } from "./figures.js";
import { create_marks } from "./marks.js";
import { create_motions } from "./motion.js";
import { paint_shape } from "../movie.js";
import { create_reasons } from "./reasons.js";
import { create_kept } from "./kept.js";
import { create_scoreboard } from "./scoreboard.js";
import { create_spectacle } from "./spectacle.js";
import { create_stadium } from "./stadium.js";
import { create_tips } from "./tips.js";
import { create_tv } from "./tv.js";
import { create_sky } from "./sky.js";
import { WEATHER } from "./weather.js";

const NET = [-215, -60, 225, 30]; // all of the net with its posts, in its own units
const NO_TV = {
  on: () => false,
  replaying: () => false,
  takes_space: () => false,
};

// played is the court as it plays in this weather. Returns the parts, holds(), which says that a replay needs the match to stand still,
// takes_space(), which offers a press of Space to the replay, and reviews, what a closer look at a ball and a second look at a point add to the match's clip.
export function create_picture(
  t,
  app,
  { players: who, court, weather, city },
  played,
) {
  const { settings } = app,
    { effects } = settings;
  const { mcBall, mcGround } = t;
  const { look = {} } = weather && effects ? WEATHER[weather.kind] : {},
    night = !!court.night;
  const climate = night ? { cover: look.cover } : look; // at night the lamps shine in every weather
  // The sun sinks with every game, unless clouds or the night hide it.
  const sun = () =>
    effects && !night && !climate.dull
      ? Math.min(5, t.gpoint[0] + t.gpoint[1])
      : 0;
  const players = [t.mcPlayer0, t.mcPlayer1];
  const make_figures = () =>
    players.map((mc, i) =>
      create_figure(mc, who[i], {
        back: i === 0,
        ground: turf_of(court)[0],
        light: climate.light,
        ball: effects ? mcBall : null,
      }),
    );
  const figures = make_figures();
  const cast = create_cast(players, figures);

  const signs = signs_of(court);
  const stadium = create_stadium({
    t,
    court,
    effects,
    sun,
    day: app.date(),
    city,
    signs,
    climate,
    kits: who.map(({ outfit }) => outfit),
  });
  const board = create_scoreboard(t, settings);
  const reasons = create_reasons(t);
  const sky = weather && create_sky(weather, effects);
  const tv = effects
    ? create_tv(t, who, figures, make_figures, () =>
        create_camera({
          court,
          signs,
          climate,
          fans: stadium.fans,
          fan_sheet: stadium.fan_sheet,
          paint_turf: (own, world) => paint_ground(own, world, bare),
        }),
      )
    : NO_TV;
  const extras = effects
    ? create_effects(t, court, cast, {
        night,
        dull: climate.dull,
        high: climate.high,
        mirror: climate.cover === "wet" && court.surface === "hard",
        sun,
      })
    : null;
  const motions = effects ? create_motions(t, played) : null;
  // The words and flashes are for who plays, and the title's match is only looked at.
  const spectacle = effects && !app.demo ? create_spectacle(t) : null;
  const marks = effects ? create_marks(t, court) : null;
  const feelings = effects ? create_celebrations(t, who, tv) : null;

  const tips = settings.tips ? create_tips(t, app, played) : null;

  t.tips = tips;

  const ground = (t.mcNet.tint = ground_tint(court));

  t.mcNet.keep = NET;
  mcGround._visible = false; // it is part of the stadium's picture
  t.mcStep0.tint = t.mcStep1.tint = () => court.dust;
  const { game } = t._movie,
    whole = game.shapes[mcGround._id],
    lines = whole.paths.filter(({ stroke }) => stroke);
  const bare = {
    shapes: {
      [mcGround._id]: {
        ...whole,
        paths: whole.paths.filter(({ stroke }) => !stroke),
      },
    },
  }; // the TV camera draws its own lines, sharp from close by

  const paint_ground = (own, world, from = game) => {
    paint_shape(from, mcGround._id, own, world, ground);
    if (effects) paint_surface(own, world, court, lines, climate);
  };

  t.mcStadium.paint = (ctx, world, part) => {
    if (tv.replaying()) return; // the TV camera covers it
    stadium.paint(ctx, world, (own) => paint_ground(own, world));
    sky?.splashes(ctx, world);
    marks?.paint(ctx, world);

    if (!tv.on()) {
      tips?.paint_spot(ctx, world);
      spectacle?.paint_words(ctx, world, part);
    }

    cast.draw(world, part);
  };

  const keep_top = create_kept(600, 44);

  t.mcScore.paint = (ctx, world, part) => {
    keep_top(
      ctx,
      world,
      `${sky && !tv.on()} ${board.seen(part)}`,
      (own, world) => {
        if (!tv.on()) sky?.badge(own, world);
        board.paint(own, world, part);
      },
    );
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
      spectacle?.paint(ctx, world, part);
      tips?.paint(ctx, world, part);
    }
  };

  if (effects)
    t.mcTv.paint = (ctx, world, part) => {
      tv.paint(ctx, world, part);
      if (tv.replaying()) sky?.falling(ctx, world);
    };

  t.mcTrail._visible = effects;
  t.all_for_vietnam = stadium.all_for_vietnam;

  return {
    holds: tv.on,
    takes_space: tv.takes_space,
    reviews: effects
      ? {
          review: tv.review,
          reviewing: tv.reviewing,
          review_takes_space: tv.review_takes_space,
          can_replay: tv.can_replay,
          replay_last: tv.replay_last,
          viewer: tv.viewer,
        }
      : {},
    parts: [
      tv,
      stadium,
      board,
      reasons,
      sky,
      motions,
      extras,
      spectacle,
      marks,
      feelings,
      tips,
    ].filter(Boolean),
  };
}
