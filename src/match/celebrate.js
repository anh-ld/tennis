// How the players show what they feel: a winner's dance, a fist or a hanging head after a point, and tired shoulders.
// It moves and turns their clips, which the figures (src/match/figures.js) then draw.
import { clamp } from '../util.js';
import { place_player } from './stage.js';
import { PS_AFTER } from './states.js';

// What each celebration does, by the steps since it began.
const CHEERS = {
  jump: (n) => ({ up: 22 * Math.abs(Math.sin(n * 0.24)) }),
  fist: (n) => (n % 30 < 14 ? { up: 7 * Math.abs(Math.sin(n * 0.45)), tall: 1 + 0.05 * Math.sin(n * 0.9) } : {}),
  spin: (n) => (n < 42 ? { up: 5, turn: n * 0.3 } : {}),
  bow: (n) => ({ bow: Math.max(0, Math.sin(n * 0.12)) }),
  point: (n) => ({ tall: 1 + 0.08 * Math.max(0, Math.sin(n * 0.15)), turn: 0.7 * Math.sin(n * 0.16) }),
  dance: (n) => ({ side: 9 * Math.sin(n * 0.3), up: 5 * Math.abs(Math.sin(n * 0.3)), turn: 0.8 * Math.sin(n * 0.3) }),
};

export function create_celebrations(t, who, tv) {
  const people = [t.mcPlayer0, t.mcPlayer1].map((mc, side) => ({ mc, side, cheer: CHEERS[who[side].look?.cheer], joy: 0, weary: 0 }));

  function feel(person) {
    const { mc, side, cheer } = person;
    const happy = (mc.stat === PS_AFTER || tv.on()) && mc._currentframe === mc._sprite.labels.win;
    person.joy = happy ? person.joy + 1 : 0;
    person.weary = t.play_result ? Math.max(0, person.weary - 0.006) : Math.max(person.weary - 0.004, Math.min(1, (t.rally_cnt - 5) / 12));
    if (happy && cheer) {
      const { up = 0, tall = 1, side: aside = 0, ...act } = cheer(person.joy);
      mc.act = act;
      place_player(mc, tall);
      mc._x += aside;
      mc._y -= up;
      return;
    }
    const mood = t.play_winner < 0 || tv.on() ? undefined : t.play_winner === side ? 'fist' : 'lose';
    mc.act = { mood, weary: clamp(person.weary, 0, 1) };
  }

  return {
    step() {
      if (tv.replaying()) for (const { mc } of people) mc.act = null;
      else people.forEach(feel);
    },
  };
}
