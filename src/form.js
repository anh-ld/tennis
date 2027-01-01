// The form a player turns up in for one match: how many skills it moves, and by how much.
export const FORMS = {
  fire: { name: "On fire", count: 6, by: [2, 3] },
  good: { name: "Good", count: 3, by: [1, 1] },
  normal: { name: "Normal", count: 0, by: [0, 0] },
  off: { name: "Off day", count: 4, by: [-3, -1] },
};
const UNSTEADY = 0.08; // the chance of not being Normal grows by this for each point of stability below 10
const UNSTEADY_AT_10 = 0.04;
const FIRE_SHARE = 0.3,
  GOOD_SHARE = 0.35; // of the matches that are not Normal; the rest are off days

// The player's skills on this court for one match, as a new list: the roster never changes.
export function draw_form({ sets, stability }, { surface }, random) {
  const skills = [...sets[surface]];
  const chance = UNSTEADY_AT_10 + UNSTEADY * (10 - stability);
  const roll = random();
  const share = roll / chance;
  const form =
    roll >= chance
      ? FORMS.normal
      : share < FIRE_SHARE
        ? FORMS.fire
        : share < FIRE_SHARE + GOOD_SHARE
          ? FORMS.good
          : FORMS.off;
  const [low, high] = form.by;
  // Only skills with room to move, so the form is never wasted on one already at its limit.
  const open = [0, 1, 2, 3, 4, 5, 6, 7].filter((i) =>
    low > 0 ? skills[i] < 10 : skills[i] > 1,
  );

  for (let n = 0; n < form.count && open.length; n++) {
    const [i] = open.splice(Math.floor(random() * open.length), 1);

    skills[i] = Math.min(
      10,
      Math.max(1, skills[i] + low + Math.floor(random() * (high - low + 1))),
    );
  }

  return { form: form.name, skills };
}
