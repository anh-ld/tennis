// A tournament: 16 players and four rounds, with you in the first place of the draw. A season is four tournaments on tour.
// Both are the same plain data, which is also how a season is saved. Everything here returns a new cup.
//   surface: of a tournament's court, or null for a season
//   event: which of its events is on, and titles: the ones you won
//   draw: the players' names by place
//   rounds: the results of this event, for each round a list of { win, lose, low }: two places, and the loser's games
//   rival: who you met last
import { court_name, COURTS, EVENTS } from "./courts.js";
import { player_named, ROSTER } from "./players.js";

export const ROUNDS = ["1st MATCH", "2nd MATCH", "SEMI FINAL", "FINAL MATCH"];
const LUCK = 20; // the most that luck can add to a player's 80 points of skill
const REVENGE = 14; // points added for your rival, so that you are likely to meet again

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

// The places still in, from the top of the draw down. Yours is the first, as nobody plays on after your loss.
export const still_in = ({ rounds }) =>
  rounds.length ? rounds.at(-1).map(({ win }) => win) : PLACES;
export const opponent_of = (cup) => still_in(cup)[1];

// Draws the places of an event, with `you` in the first.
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

// yours is your own result, if you play in this round.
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

// The cup after your match. others are the round's other matches, as [winner, loser's games, loser], and champion
// is who won the event, once it is over for you.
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

// A season as saved, or null if anything about it is odd.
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
