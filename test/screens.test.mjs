import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Movie } from '../src/player.js';
import { ROOT, buttons, scripts } from '../src/screens.js';

const game = JSON.parse(readFileSync(new URL('../assets/game.json', import.meta.url)));
const SPACE = 32;
const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function start(seed = 1) {
  const cues = [];
  const movie = new Movie(game, ROOT, {
    scripts, buttons, random: seeded(seed), onSound: (id, cue) => cues.push(cue.stop ? `stop ${id}` : id),
  });
  const { root } = movie;
  const run = (n) => { for (let i = 0; i < n; i++) movie.step(); };
  run(1);
  const g = {
    movie, root, cues, run,
    screen: () => Object.entries(game.sprites[ROOT].labels).find(([, f]) => f === root._currentframe)?.[0],
    child: (id) => [...root._children.values()].find((c) => c._id === id),
    // Clicks a button through the mouse, like a person would.
    click: (screen, id) => {
      const { _m: m } = [...g.child(screen)._children.values()].find((c) => c._id === id);
      movie.mouseMove(m[4] + 8, m[5] + 8);
      movie.mouseDown();
      movie.mouseUp();
    },
    space: () => { movie.keyDown(SPACE); movie.keyUp(SPACE); run(13); },
    // Decides the current match at 3-0 or 0-3 on its next point.
    finish: (winner) => {
      const match = g.child(282);
      Object.assign(match, { gpoint: winner ? [0, 2] : [2, 0], point: winner ? [0, 3] : [3, 0], play_winner: winner });
      match.start_score();
      run(1);
      g.space();
      run(winner ? 32 : 1); // the losing message fades in first
      g.space();
    },
  };
  return g;
}

test('exhibition: title, setup, match, title again', () => {
  const g = start();
  assert.equal(g.screen(), 'title');
  assert.deepEqual(g.cues, [13]);
  g.click(31, 23);
  assert.equal(g.screen(), 'edit');
  g.run(1);
  const setup = g.child(51);
  const chosen = [0, 1].map((i) => [0, 1, 2, 3].map((j) => setup[`mcNum${i}${j}`].num));
  g.space();
  assert.equal(g.screen(), 'play');
  assert.equal(g.root.match_mode, 0);
  assert.deepEqual(g.root.player_data.map((row) => row.slice(0, 4)), chosen);
  g.finish(0);
  assert.equal(g.screen(), 'title');
  assert.deepEqual(g.cues.filter((c) => ![3, 4, 49].includes(c)), [13, 'stop 13', 14, 'stop 14', 13]);
});

test('the back button leaves a match', () => {
  const g = start();
  g.click(31, 23);
  g.run(1);
  g.space();
  g.click(282, 281);
  assert.equal(g.screen(), 'title');
});

test('tournament: four wins lead to the ending with four results', () => {
  const g = start();
  g.click(31, 24);
  assert.equal(g.screen(), 'tournament_init');
  g.run(1);
  g.click(316, 283 + 6);
  for (const [i, round] of ['1st MATCH', '2nd MATCH', 'SEMI FINAL', 'FINAL MATCH'].entries()) {
    assert.equal(g.screen(), 'tournament');
    assert.equal(g.child(337).match_txt, round);
    const opponent = g.root.tdat.findIndex((data) => g.child(337).vs_txt === `GRAF vs ${data.slice(6)}`);
    assert.ok(opponent >= 2 ** i && opponent < 2 ** (i + 1), `${round} against number ${opponent}`);
    g.run(1);
    g.space();
    assert.equal(g.child(282).pname[0], 'GRAF');
    assert.deepEqual(g.root.player_data[0], [9, 7, 9, 7, 4, 6]);
    assert.equal(g.root.player_data[1].join(''), g.root.tdat[opponent].slice(0, 6));
    g.finish(0);
  }
  assert.equal(g.screen(), 'ending');
  assert.equal(g.root.result_txt.length, 4);
  assert.match(g.root.result_txt[3], /^GRAF 3 - 0 [A-Z]+$/);

  // The fades are uneven because Flash rounds alpha down.
  const ending = g.child(351);
  const stay = (frame) => {
    let n = 0;
    while (ending._currentframe === frame) { g.run(1); n++; }
    return n;
  };
  stay(1);
  assert.deepEqual([2, 3, 4].map(stay), [86, 201, 52]);
  assert.deepEqual([5, 6, 7].map(stay), [1, 31, 31]);
  const lines = new Set();
  while (ending._currentframe === 8) {
    g.run(1);
    lines.add(`${ending.mcMes.mes0}: ${ending.mcMes.mes1}`);
  }
  assert.deepEqual([...lines], [
    `1st MATCH: ${g.root.result_txt[0]}`, `2nd MATCH: ${g.root.result_txt[1]}`,
    `SEMI FINAL: ${g.root.result_txt[2]}`, `FINAL MATCH: ${g.root.result_txt[3]}`,
    'Thank you: for playing!',
  ]);
  g.space();
  assert.equal(g.screen(), 'title');
  assert.deepEqual(g.cues.slice(-2), ['stop 345', 13]);
});

test('losing a semi-final returns to the title, and the next exhibition uses the default net play and technique', () => {
  const g = start(3);
  g.click(31, 24);
  g.run(1);
  g.click(316, 283);
  for (const winner of [0, 0, 1]) {
    g.run(1);
    g.space();
    g.finish(winner);
  }
  assert.equal(g.screen(), 'title');
  g.run(1);
  g.click(31, 23);
  g.run(1);
  g.space();
  const { mcPlayer0, mcPlayer1, pname } = g.child(282);
  assert.deepEqual([mcPlayer0.netplay, mcPlayer0.tech, mcPlayer1.netplay, mcPlayer1.tech], [0, 0, 5, 0]);
  assert.deepEqual(pname, ['YOU', 'COM']);
});

test('the draw keeps all 16 players once each, with the chosen one first', () => {
  for (let pn = 0; pn < 16; pn++) {
    const { root } = start(pn + 1);
    const before = [...root.tdat];
    root.tdat_shuffle(pn);
    assert.equal(root.tdat[0], before[pn]);
    assert.deepEqual([...root.tdat].sort(), before.sort());
  }
});

test('hovering a player shows their skills', () => {
  const g = start();
  g.click(31, 24);
  g.run(1);
  const select = g.child(316);
  assert.equal(select.mcBar0._visible, false);
  const { _m: m } = [...select._children.values()].find((c) => c._id === 284);
  g.movie.mouseMove(m[4] + 8, m[5] + 8);
  assert.equal(select.mcBar0._visible, true);
  assert.deepEqual([select.mcBar0, select.mcBar1, select.mcBar2, select.mcBar3].map((bar) => bar.num_txt), [10, 9, 10, 6]); // VENUS 9895
});

test('a skill bar goes from 1 at its left end to 10 at its right end', () => {
  const g = start();
  g.click(31, 23);
  g.run(1);
  const bar = g.child(51).mcNum00;
  const press = (x) => {
    g.movie.mouseMove(bar._x + x, bar._y + 5);
    g.movie.mouseDown();
    g.movie.mouseUp();
    return bar.num_txt;
  };
  assert.deepEqual([press(-3), press(1), press(99), press(199), press(205)], [1, 1, 5, 10, 10]);
});
