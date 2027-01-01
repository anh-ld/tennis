// Tournament: 16 players, 4 rounds, you first. Season: 4 tournaments. Plain data, saved as is. All functions return a
// new cup.
// surface: tournament court, null = season
// event: current season event. titles: those won
// draw: player names by place
// rounds: per round, [{ win, lose, low }]: 2 places, loser's games
// rival: last opponent
import { court_name, COURTS, EVENTS } from "./courts.js";
import { player_named, ROSTER } from "./players.js";

export const ROUNDS = ["1st MATCH", "2nd MATCH", "SEMI FINAL", "FINAL MATCH"];
const LUCK = 20; // max luck added to 80 skill points
const REVENGE = 14; // bonus for your rival, so you meet again

const NAMES = ROSTER.map(({ name }) => name);
const PLACES = NAMES.map((_, place) => place);

export const new_cup = (surface = null) => ({
  surface,
  event: 0,
  titles: [],
  rival: null,
  draw: NAMES,
  rounds: [],
});
export const is_season = ({ surface }) => surface === null;
export const events_of = (cup) =>
  is_season(cup)
    ? EVENTS
    : [{ name: court_name(COURTS[cup.surface]), court: COURTS[cup.surface] }];
export const event_of = (cup) => events_of(cup)[cup.event];
export const is_over = (cup) => cup.event === events_of(cup).length;

// Places still in, in draw order. You first: play ends when you lose.
export const still_in = ({ rounds }) =>
  rounds.length ? rounds.at(-1).map(({ win }) => win) : PLACES;
export const opponent_of = (cup) => still_in(cup)[1];

// Draws an event, `you` first.
export function enter(cup, you, random) {
  const draw = [...cup.draw],
    at = draw.indexOf(you);

  [draw[0], draw[at]] = [draw[at], draw[0]];

  for (let i = 1; i < 16; i++) {
    const r = 1 + Math.floor(random() * 15);

    [draw[i], draw[r]] = [draw[r], draw[i]];
  }

  return { ...cup, draw, rounds: [] };
}

// yours: your result, if you play this round.
function play_round(cup, random, yours) {
  const { surface } = event_of(cup).court;

  const chance = (place) => {
    const name = cup.draw[place];

    return (
      player_named(name).sets[surface].reduce((sum, skill) => sum + skill) +
      (name === cup.rival ? REVENGE : 0) +
      random() * LUCK
    );
  };

  const places = still_in(cup),
    results = [];

  for (let i = 0; i < places.length; i += 2) {
    const pair = [places[i], places[i + 1]];

    if (yours && i === 0) {
      const [win, lose] = yours.won ? pair : pair.toReversed();

      results.push({ win, lose, low: yours.low });
      continue;
    }

    const [a, b] = pair.map(chance);
    const [win, lose] = b > a ? pair.toReversed() : pair;
    const gap = Math.abs(a - b);

    results.push({ win, lose, low: gap > 14 ? 0 : gap > 6 ? 1 : 2 });
  }

  return { ...cup, rounds: [...cup.rounds, results] };
}

// Cup after your match. others: [winner, loser's games, loser]. champion: set once it is over for you.
export function after_match(before, yours, random) {
  let cup = play_round(before, random, yours);
  const { draw, event, titles } = cup;
  const others = cup.rounds
    .at(-1)
    .slice(1)
    .map(({ win, lose, low }) => [draw[win], low, draw[lose]]);
  const rival = draw[opponent_of(before)];

  if (yours.won && cup.rounds.length < ROUNDS.length)
    return { cup: { ...cup, rival }, others };
  while (cup.rounds.length < ROUNDS.length) cup = play_round(cup, random);
  const champion = draw[still_in(cup)[0]];

  cup = {
    ...cup,
    rival,
    event: event + 1,
    titles: yours.won ? [...titles, event] : titles,
  };

  return {
    cup: is_over(cup) ? cup : enter(cup, draw[0], random),
    others,
    champion,
  };
}

// A saved season, null if odd.
export function check_season(saved) {
  const whole = (value, end) =>
    Number.isInteger(value) && value >= 0 && value < end;

  if (!saved || !whole(saved.event, EVENTS.length)) return null;
  const { event, titles, draw, rounds, rival } = saved;

  if (
    !Array.isArray(titles) ||
    new Set(titles).size !== titles.length ||
    !titles.every((title) => whole(title, event))
  )
    return null;
  if (
    !Array.isArray(draw) ||
    draw.length !== 16 ||
    new Set(draw).size !== 16 ||
    !draw.every((name) => NAMES.includes(name))
  )
    return null;
  if (!Array.isArray(rounds) || rounds.length >= ROUNDS.length) return null;

  for (let i = 0; i < rounds.length; i++) {
    const places = still_in({ rounds: rounds.slice(0, i) });

    if (!Array.isArray(rounds[i]) || rounds[i].length !== places.length / 2)
      return null;
    const fits = rounds[i].every(
      (result, j) =>
        whole(result?.low, Infinity) &&
        [
          [0, 1],
          [1, 0],
        ].some(
          ([a, b]) =>
            result.win === places[2 * j + a] &&
            result.lose === places[2 * j + b],
        ),
    );

    if (!fits || rounds[i][0].win !== 0) return null;
  }

  return {
    surface: null,
    event,
    titles,
    rival: NAMES.includes(rival) ? rival : null,
    draw,
    rounds,
  };
}
