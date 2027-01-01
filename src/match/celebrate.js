// What the players feel after a point: a fist or a hanging head, a winner's celebration after a game, and tired shoulders.
// The figures (src/match/figures.js) draw it.
import { clamp } from "../util.js";

export const cheer_of = ({ look }) => look?.cheer ?? "fist";

export function create_celebrations(t, who, tv) {
  const people = [t.mcPlayer0, t.mcPlayer1].map((mc, side) => ({
    mc,
    side,
    cheer: cheer_of(who[side]),
    weary: 0,
  }));

  function feel(person) {
    const { mc, side, cheer } = person;

    person.weary = t.play_result
      ? Math.max(0, person.weary - 0.006)
      : Math.max(person.weary - 0.004, Math.min(1, (t.rally_cnt - 5) / 12));
    const joy = t.between_games ? cheer : "fist";
    const mood =
      t.play_winner < 0 ? undefined : t.play_winner === side ? joy : "lose";

    mc.act = { mood, weary: clamp(person.weary, 0, 1) };
  }

  return {
    step() {
      if (tv.replaying()) for (const { mc } of people) mc.act = null;
      else people.forEach(feel);
    },
  };
}
