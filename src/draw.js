// The tournament's draw: 16 places, you in the first. rounds holds the results so far, a list of { win, lose, low } for
// each round, where win and lose are places and low is the loser's number of games.
const LUCK = 20; // the most that luck can add to a player's 80 points of skill
export const REVENGE = 14; // points added for your rival, so that you are likely to meet again

// The places still in after the results so far, from the top of the draw down.
export const still_in = (rounds) => (rounds.length ? rounds.at(-1).map(({ win }) => win) : Array.from({ length: 16 }, (_, i) => i));

// Plays the next round. strength(place) decides with some luck. yours is your own result, if you played.
export function play_round(rounds, strength, random, yours) {
  const places = still_in(rounds);
  const results = [];
  for (let i = 0; i < places.length; i += 2) {
    const pair = [places[i], places[i + 1]];
    if (yours && i === 0) {
      const [win, lose] = yours.won ? pair : [pair[1], pair[0]];
      results.push({ win, lose, low: yours.low });
      continue;
    }
    const [a, b] = pair.map((place) => strength(place) + random() * LUCK);
    const [win, lose] = b > a ? [pair[1], pair[0]] : pair;
    const gap = Math.abs(a - b);
    results.push({ win, lose, low: gap > 14 ? 0 : gap > 6 ? 1 : 2 });
  }
  rounds.push(results);
  return results;
}

// The line that a place follows through the bracket after `won` wins.
export function path_of(place, won) {
  const side = place >= 8 ? -1 : 1;
  let x = place >= 8 ? 440 : 160;
  let y = 150 + (place % 8) * 40;
  const points = [[x, y], [(x += 40 * side), y]];
  for (let round = 1; round <= won; round++) {
    const upper = Math.floor(place / 2 ** (round - 1)) % 2 === 0;
    y += (upper ? 20 : -20) * 2 ** (round - 1);
    points.push([x, y], [(x += (round === 3 ? 10 : 40) * side), y]);
  }
  return points;
}

// A season as saved, or null if anything about it is odd. names are all the players there are.
export function check_season(saved, names) {
  const whole = (value, end) => Number.isInteger(value) && value >= 0 && value < end;
  if (!saved || !whole(saved.event, 4) || !whole(saved.kaisen, 4)) return null;
  const { event, kaisen, titles, draw, rounds, rival } = saved;
  if (!Array.isArray(titles) || new Set(titles).size !== titles.length || !titles.every((title) => whole(title, event))) return null;
  if (!Array.isArray(draw) || draw.length !== 16 || new Set(draw).size !== 16 || !draw.every((name) => names.includes(name))) return null;
  if (!Array.isArray(rounds) || rounds.length !== kaisen) return null;
  for (let i = 0; i < kaisen; i++) {
    const places = still_in(rounds.slice(0, i));
    if (!Array.isArray(rounds[i]) || rounds[i].length !== places.length / 2) return null;
    const fits = rounds[i].every((result, j) => whole(result?.low, Infinity) && [[0, 1], [1, 0]].some(([a, b]) => result.win === places[2 * j + a] && result.lose === places[2 * j + b]));
    if (!fits || rounds[i][0].win !== 0) return null;
  }
  return { event, kaisen, titles, draw, rounds, rival: names.includes(rival) ? rival : null };
}
