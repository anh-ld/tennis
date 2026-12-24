import { test } from 'node:test';
import assert from 'node:assert/strict';
import { check_season, path_of, play_round, still_in } from '../src/draw.js';
import { ROSTER } from '../src/players.js';
import { winner_games } from '../src/rules.js';

const names = ROSTER.map(({ name }) => name);
const all = (rounds) => { while (still_in(rounds).length > 1) play_round(rounds, (place) => place, () => 0.5, { won: true, low: 1 }); return rounds; };

test('the stronger player goes on, and your own result is kept', () => {
  const rounds = [];
  play_round(rounds, (place) => place, () => 0.5, { won: false, low: 2 });
  assert.deepEqual(rounds[0][0], { win: 1, lose: 0, low: 2 });
  assert.deepEqual(still_in(rounds), [1, 3, 5, 7, 9, 11, 13, 15]);
  assert.deepEqual(still_in(all([])), [0]);
});

test('the lines of two who meet end in one place', () => {
  for (const [a, b, won] of [[0, 1, 1], [2, 0, 2], [7, 1, 3], [8, 13, 3]]) assert.deepEqual(path_of(a, won).at(-2)[1], path_of(b, won).at(-2)[1]);
});

test('a saved season is taken only if it is whole', () => {
  const rounds = all([]).slice(0, 2);
  const good = { event: 1, kaisen: 2, titles: [0], draw: names, rounds, rival: names[3] };
  assert.deepEqual(check_season(good, names), good);
  const long = { ...good, rounds: [rounds[0].with(0, { ...rounds[0][0], low: 3 }), rounds[1]] }; // won 5-3
  assert.deepEqual(check_season(long, names), long);
  const odd = [null, 5, {}, { ...good, event: 4 }, { ...good, kaisen: 1 }, { ...good, titles: [1] }, { ...good, titles: 'x' }, { ...good, draw: names.with(2, 'NOBODY') },
    { ...good, draw: names.with(2, names[3]) }, { ...good, rounds: [rounds[0], null] }, { ...good, rounds: [rounds[0], rounds[0]] }, { ...good, rounds: [rounds[0].with(1, null), rounds[1]] }];
  for (const saved of odd) assert.equal(check_season(saved, names), null);
  assert.equal(check_season({ ...good, rival: 'NOBODY' }, names).rival, null);
});

test('a match goes on until someone leads by two games', () => {
  for (const [low, high] of [[0, 3], [1, 3], [2, 4], [3, 5]]) assert.equal(winner_games(low), high);
});
