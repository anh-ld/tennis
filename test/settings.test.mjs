import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULTS, load_settings, save_settings } from '../src/settings.js';

const storage = (text = null) => () => ({ getItem: () => text, setItem: (_, saved) => { text = saved; } });

test('settings come back as saved', () => {
  const place = storage();
  const settings = { music: 0, sound: 7, umpire: false, effects: false, serve_board: false, opponent: 'hard', smooth: true };
  save_settings(place, settings);
  assert.deepEqual(load_settings(place), settings);
});

test('missing, broken or blocked storage gives the defaults, value by value', () => {
  const blocked = () => { throw new Error('blocked'); };
  save_settings(blocked, DEFAULTS); // must not throw
  for (const place of [storage(), storage('{'), storage('null'), blocked]) assert.deepEqual(load_settings(place), DEFAULTS);
  assert.deepEqual(load_settings(storage('{"music":3,"sound":99,"effects":"no","opponent":"god"}')), { ...DEFAULTS, music: 3 });
  assert.equal(load_settings(storage('{"opponent":"classic"}')).opponent, 'easy'); // its old name
  assert.equal(load_settings(storage('{"opponent":"legend"}')).opponent, 'hard'); // its old name
  assert.equal(load_settings(storage('{"opponent":"auto","level":7}')).opponent, 'normal'); // gone
});
