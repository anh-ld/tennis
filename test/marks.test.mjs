import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMarks } from '../src/marks.js';

const left = (surface, effects = true) => {
  const marks = createMarks({ surface, effects });
  marks.ball(1, 2, 3, 4);
  marks.slide(1, 2, 3, 4);
  marks.wear(1, 2);
  return marks.waiting().map(({ kind }) => kind);
};

test('clay keeps ball marks and slides, grass wears, hard keeps nothing, and effects off leaves no trace', () => {
  assert.deepEqual([left(0), left(1), left(2), left(1, false)], [[], ['ball', 'slide'], ['wear'], []]);
});

test('marks do not pile up while nothing is drawn', () => {
  const marks = createMarks({ surface: 1, effects: true });
  for (let i = 0; i < 5000; i++) marks.ball(i, 0, 1, 1);
  assert.ok(marks.waiting().length <= 600);
});
