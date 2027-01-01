// Runs step until done() is true. A game that never gets there fails the test, where a plain loop would hang all of them.
export function until(done, step, most = 20_000) {
  for (let i = 0; !done(); i++) {
    if (i === most) throw new Error(`not done after ${most} steps: ${done}`);
    step();
  }
}

// The clip or button with this id of game.json that lies right inside clip.
export const child = (clip, id) =>
  [...clip._children.values()].find(({ _id }) => _id === id);
