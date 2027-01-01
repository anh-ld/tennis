import assert from "node:assert/strict";
import { test } from "node:test";
import { TUNES } from "../src/sound/band.js";
import { make_buffer, render } from "../src/sound/synth.js";

const RATE = 8000;
const loudest = (samples) =>
  samples.reduce((most, x) => Math.max(most, Math.abs(x)), 0);

test("every tune is as long as it says, can be heard and never clips", () => {
  for (const [name, tune] of Object.entries(TUNES)) {
    const notes = tune();
    const samples = render(notes, RATE);

    assert.equal(samples.length, Math.round(notes.length * RATE), name);
    const peak = loudest(samples);

    assert.ok(peak > 0.1 && peak <= 1, `${name} ${peak}`); // also fails for NaN
  }
});

test("a note past the end rings on at the start of a loop, and is cut off otherwise", () => {
  const tune = {
    length: 1,
    notes: [
      { at: 0.9, hz: 200, long: 0.4, volume: 0.5, type: "sine", cut: 2000 },
    ],
  };

  assert.ok(
    loudest(render({ ...tune, loop: true }, RATE).subarray(0, 800)) > 0.05,
  );
  assert.equal(loudest(render(tune, RATE).subarray(0, 800)), 0);
});

test("a tune made ahead pauses after each note, and is the same as one made at once", async () => {
  let turns = 0,
    made = null;
  const context = {
    sampleRate: RATE,
    createBuffer: () => ({
      copyToChannel(samples) {
        this.samples = samples;
      },
    }),
  };
  const work = make_buffer(context, TUNES.heart()).then((buffer) => {
    made = buffer;
  });

  while (!made && turns < 1000) {
    await new Promise((resolve) => setTimeout(resolve));
    turns++;
  }

  await work;
  assert.ok(turns > 1);
  assert.deepEqual(made.samples, render(TUNES.heart(), RATE));
});
