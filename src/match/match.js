// A match on its clip: puts the rules, the sounds and the picture together.
import { after, stop, wait_for_space } from '../clips.js';
import { create_picture } from './picture.js';
import { create_record } from './record.js';
import { create_rules } from './rules.js';
import { create_sounds } from './sounds.js';
import { in_weather, WEATHER } from './weather.js';

export const MATCH = 282; // its clip in game.json

// The fixture has:
//   players: you and the computer, as in src/players.js, each with the skills for this match
//   court, weather (or null), city (what its stadium looks like, if it is a particular one)
//   opponent: the computer's strength, or undefined for the original's own computer
//   memory: what the computer remembers of you
//   on_end(result): what comes after the match
function start_match(t, { app }, fixture) {
  const { court, weather } = fixture;
  const { run = 1, stamina = 0 } = weather ? WEATHER[weather.kind] : {};
  const listeners = [];
  const tell = (event, ...args) => { for (const it of listeners) it[event]?.(...args); };
  t.stop();
  const played = in_weather(court, weather);
  const rules = create_rules(t, { ...fixture, court: played, run, more_stamina: stamina }, {
    random: app.random, tell, held: () => picture.holds(),
    on_end: (end) => fixture.on_end({ ...end, ...t.record, names: t.pname, score: t.gpoint }),
  });
  const picture = create_picture(t, app, fixture, played);
  t.replay_takes_space = picture.takes_space;
  // The title's match has no closer look, as its menu is in front.
  if (!app.demo) Object.assign(t, picture.reviews);
  listeners.push(create_record(t), create_sounds(t, app, fixture), ...picture.parts);
  t.snapshot = () => ({
    court: court?.name ?? '',
    surface: court?.surface ?? '',
    weather: weather?.kind ?? null,
    names: [...(t.pname ?? [])],
    games: [...(t.gpoint ?? [0, 0])],
    point: [...(t.point ?? [0, 0])],
    server: t.server ?? 0,
    rally: t.rally_cnt ?? 0,
    longest: t.record?.longest ?? 0,
    serveSpeed: t.record?.serve || null,
    result: t.play_result ?? 0,
    betweenGames: Boolean(t.between_games),
    matchWinner: t.match_winner ?? -1,
    ball: {
      x: Math.round(t.mcBall?.vx ?? 0),
      y: Math.round(t.mcBall?.vy ?? 0),
      h: Math.round(t.mcBall?.vh ?? 0),
      visible: Boolean(t.mcBall?._visible),
    },
    players: [t.mcPlayer0, t.mcPlayer1].map((mc) => ({
      x: Math.round(mc?.vx ?? 0),
      y: Math.round(mc?.vy ?? 0),
      stat: mc?.stat ?? 0,
    })),
    spectacle: t.spectacle_state?.() ?? null,
  });
  rules.start();
  t.onUnload = () => tell('left');
}

const reviewed = (t, then) => (t.review ? t.review(then) : then());

const stroke_end = (pn) => (t) => t._parent._parent.start_wait(pn);

// The scripts of a match and of the clips inside it. fixture_of(t) gives the match to play.
export const match_scripts = (fixture_of) => ({
  50: wait_for_space,
  [MATCH]: { 1: (t, movie) => start_match(t, movie, fixture_of(t)) },
  // The players' animations. 153 is the computer, 253 is you.
  153: { 1: stop },
  253: { 1: stop },
  150: { 8: stop },
  250: { 8: stop },
  574: { 1: stop }, // the dust of a bounce
  575: { 1: stop }, // the spark of a hit
  104: { 21: stroke_end(1) },
  122: { 21: stroke_end(1) },
  139: { 17: stroke_end(1) },
  204: { 21: stroke_end(0) },
  222: { 21: stroke_end(0) },
  239: { 17: stroke_end(0) },
  155: { // the mark where the ball bounced
    1: stop,
    2: (t) => {
      t.stop();
      t._alpha = 100;
      t.onEnterFrame = () => {
        t._alpha -= 10;
        if (t._alpha > 0) return;
        t.onEnterFrame = null;
        t.gotoAndStop(1);
      };
    },
  },
  275: { // the message box
    2: stop,
    8: (t) => after(t, 29, () => reviewed(t._parent, () => t._parent.start_score())),
    13: (t) => after(t, 29, () => reviewed(t._parent, () => {
      t.gotoAndStop('inplay');
      t._parent.after_score();
    })),
    19: (t) => {
      t.takes_space = () => t._parent.replay_takes_space();
      t.after_space = () => t._parent.after_game_winner();
      t.stop();
    },
    25: (t) => {
      t.after_space = () => t._parent.after_match();
      t.stop();
      t.mcSpace.gotoAndStop(1);
    },
    30: (t) => { t.after_space = () => t._parent.after_match(); },
    60: stop,
  },
  265: {
    1: (t) => {
      const { pname, gpoint } = t._parent._parent;
      [t.pname0, t.pname1] = pname;
      [t.gpoint0, t.gpoint1] = gpoint;
    },
  },
});
