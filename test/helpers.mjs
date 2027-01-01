// Steps until done(). Fails instead of hanging.
export function until(done, step, most = 20_000) {
  for (let i = 0; !done(); i++) {
    if (i === most) throw new Error(`not done after ${most} steps: ${done}`);
    step();
  }
}

// Clip or button with this game.json id, directly inside.
export const child = (clip, id) =>
  [...clip._children.values()].find(({ _id }) => _id === id);
