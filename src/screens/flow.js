// What comes after what: from the title to the court, and from a match to its report and the next one.
// The state of a visit is on the root clip, `main`:
//   quick: { picks, sky }, the players picked for a quick match and the kind of weather or null for any. Otherwise it is null
//   cup: the tournament or season, as in src/cup.js
//   fixture: the match being played, as in src/match/match.js, with each player's form and the name of the place
//   report: what the newspaper shows of the match just played
import {
  dressed,
  record_match,
  record_title,
  remember,
  rivalry,
} from "../career.js";
import { COURTS, court_name, EVENTS } from "../courts.js";
import {
  after_match,
  enter,
  event_of,
  is_over,
  is_season,
  new_cup,
  opponent_of,
} from "../cup.js";
import { draw_weather, weather_text } from "../match/weather.js";
import { draw_form } from "../form.js";
import { player_named } from "../players.js";
import { match_words } from "./words.js";
import { music } from "./pieces.js";

export const main_clip = {
  2: (t) => {
    t.stop();
    Object.assign(t, { quick: null, cup: null, fixture: null });
  },
};

export function begin_quick_match(main, { picks }) {
  main.quick = { picks: [], sky: picks.sky };
  music(main, "title_end");
  main.gotoAndStop("tournament_init");
}

// The court comes first, and the title music plays on until it is chosen.
export const begin_tournament = (main) => main.gotoAndStop("court");
export const begin_grand_slam = (main, { career }) =>
  career.season ? main.gotoAndStop("resume") : begin_season(main);

export function begin_season(main) {
  main.cup = new_cup();
  music(main, "title_end");
  main.gotoAndStop("tournament_init");
}

export function continue_season(main, { career }) {
  main.cup = career.season;
  music(main, "title_end");
  main.gotoAndStop("tournament");
}

export function choose_court(main, app, court) {
  music(main, main.quick ? "start_end" : "title_end");
  pick(app, { court: court.surface });

  if (main.quick) {
    const {
        picks: [you, them],
        sky,
      } = main.quick,
      weather = draw_weather(app.random, sky);

    pick(app, { you: you.name, them: them.name, sky });
    set_fixture(main, app, {
      players: turn_up(main.quick.picks, court, app),
      court,
      weather,
      place: court_name(court),
    });
    main.gotoAndStop("versus");
  } else {
    main.cup = new_cup(court.surface);
    main.gotoAndStop("tournament_init");
  }
}

export function back_to_opponent(main) {
  music(main, "start_end");
  main.quick.picks.pop();
  main.gotoAndStop("tournament_init");
}

export function leave_players(main) {
  if (main.quick || is_season(main.cup)) return main.gotoAndStop("title");
  music(main, "title"); // the court step has no music of its own
  main.gotoAndStop("court");
}

// The court of the event that is on. A quick match picks its players before its court.
export const court_of = ({ cup }) => (cup ? event_of(cup).court : COURTS.hard);

export function choose_player(main, app, player) {
  music(main, "select_end");
  pick(app, { you: player.name });
  keep(main, app, enter(main.cup, player.name, app.random));
  main.gotoAndStop("tournament");
}

function pick(app, picks) {
  Object.assign(app.picks, picks);
  app.on_picks();
}

function keep(main, { career, on_career }, cup) {
  main.cup = cup;
  if (is_season(cup)) career.season = is_over(cup) ? null : cup;
  on_career();
}

// Draws the forms and the weather for the next match of the cup.
export function next_match(main, app) {
  const { cup } = main,
    { court, name: place, city } = event_of(cup);
  const players = turn_up(
    [0, opponent_of(cup)].map((at) => player_named(cup.draw[at])),
    court,
    app,
  );

  set_fixture(main, app, {
    players,
    court,
    weather: draw_weather(app.random),
    place,
    city,
  });

  return players;
}

// The two as they walk on court: with the skills of the day, and you in the outfit you chose.
function turn_up(pair, court, { random, career }) {
  return pair.map((player, i) => ({
    ...(i ? player : dressed(player, career)),
    ...draw_form(player, court, random),
  }));
}

function set_fixture(main, app, fixture) {
  main.fixture = {
    ...fixture,
    opponent: app.settings.opponent,
    memory: rivalry(app.career, fixture.players[1].name).memory,
    on_end: (result) => report(main, app, result),
  };
}

// The report comes after every match. By then the match counts and the cup is saved, so that leaving there cannot play it again.
function report(main, app, result) {
  const {
      cup,
      fixture: { players, court, weather, place },
    } = main,
    { career } = app;
  const {
      won,
      names: [you, them],
      score,
    } = result,
    match = {
      ...result,
      surface: court.surface,
      night: court.night,
      opponent: them,
    };
  const words = match_words(match);
  let news = [],
    others = [];

  if (cup) {
    const after = after_match(
        cup,
        { won, low: Math.min(...score) },
        app.random,
      ),
      { titles } = after.cup;

    others = after.others;
    if (!won) words.quip = `${after.champion} went on to win the title.`;
    else if (is_season(cup))
      words.quip =
        cup.rival === them
          ? `${them} has now seen enough of ${you}.`
          : `${them}: "We will meet again."`;
    news = record_match(
      career,
      { ...match, their_form: players[1].form },
      app.date(),
    );
    if (won && after.champion)
      news.unshift(
        ...record_title(
          career,
          is_season(cup) ? cup.event : null,
          titles.length === EVENTS.length,
        ),
      );
    keep(main, app, after.cup);
  } else {
    remember(career, match);
    app.on_career();
  }

  main.report = {
    ...result,
    ...words,
    news,
    others,
    again: !cup,
    place: `${place} - ${weather_text(weather)}`,
    court,
    winner: players[won ? 0 : 1],
  };
  main.gotoAndStop("news");
}

export function play(main, app) {
  app.on_mood("");
  main.gotoAndStop("play");
}

export function after_report(main, app) {
  const { quick, cup, fixture } = main;

  if (quick) {
    set_fixture(main, app, {
      ...fixture,
      weather: draw_weather(app.random, quick.sky),
    });
    play(main, app);
  } else if (!is_over(cup)) main.gotoAndStop("tournament");
  else main.gotoAndStop(cup.titles.length ? "ending" : "title");
}
