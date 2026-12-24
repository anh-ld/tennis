import assert from 'node:assert/strict';
import { test } from 'node:test';
import { recent } from '../src/util.js';

test('only the last used things are kept', () => {
  const map = new Map(), dropped = [];
  const get = (key) => recent(map, key, 2, () => key.toUpperCase(), (old) => dropped.push(old));
  assert.deepEqual(['a', 'b', 'a', 'c'].map(get), ['A', 'B', 'A', 'C']);
  assert.deepEqual([[...map.keys()], dropped], [['a', 'c'], ['B']]);
});
