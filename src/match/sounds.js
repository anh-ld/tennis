// Everything that is heard of a match: ball, fans, umpire, weather and the music at match point.
import { game_point, match_over } from "../score.js";
import {
  BOUNCE,
  BREATH_MAN,
  BREATH_WOMAN,
  GASP,
  HIT,
  MATCH_APPLAUSE,
  POINT_APPLAUSE,
  ROAR,
  SERVE,
  SQUEAK,
} from "../sound/ids.js";
import { call_game, call_score } from "../sound/umpire.js";
import { clamp } from "../util.js";
import { COURT_H, COURT_W, SMASH } from "./physics.js";
import {
  on_match_point,
  PS_SERVE,
  PS_TOSS,
  RESULT_FAULT,
  RESULT_MISS,
  RESULT_OUT,
} from "./states.js";
import { WEATHER } from "./weather.js";

const APPLAUSE_ACE = 0.35,
  APPLAUSE_PER_SHOT = 0.1;
const BREATH = 48; // steps from one breath to the next
const RUNS = 2,
  SQUEAK_AGAIN = 12; // how fast a player must run for the shoes to squeak on a turn or a stop, and steps until they can again
const NEAR_MISS = 25,
  ROAR_AFTER = 7; // court units, shots

export function create_sounds(
  t,
  { on_sound, on_murmur, on_mood, on_fanfare, on_say },
  { players: who, court, weather },
) {
  const { mcBall } = t;
  const players = [t.mcPlayer0, t.mcPlayer1];
  const pan = (x = mcBall.vx) => clamp(x / COURT_W / 2, -0.7, 0.7);
  const noise = weather && WEATHER[weather.kind].sound;
  let murmur = 0,
    beating = false;

  if (noise) on_sound(noise, { loops: Infinity });

  // At match point the stadium is so quiet that you hear yourself breathe before the serve, and the shoes on a hard court.
  const shoes = players.map((mc) => ({ mc, x: mc.vx, ran: 0, rest: 0 }));
  let waited = 0;

  function hush(tense) {
    waited = tense && !t.rally_cnt ? waited + 1 : 0;
    if (waited % BREATH === 8)
      on_sound(who[0].shorts ? BREATH_MAN : BREATH_WOMAN, { volume: 0.5 });
    shoes.forEach((shoe, side) => {
      const { mc, ran } = shoe,
        now = mc.vx - shoe.x;

      Object.assign(shoe, { x: mc.vx, ran: now, rest: shoe.rest - 1 });
      if (
        !tense ||
        !t.rally_cnt ||
        court.surface !== "hard" ||
        shoe.rest > 0 ||
        Math.abs(ran) < RUNS ||
        now * ran > 0
      )
        return;
      shoe.rest = SQUEAK_AGAIN;
      on_sound(SQUEAK, {
        volume: side ? 0.25 : 0.45,
        pan: pan(mc.vx),
      });
    });
  }

  // An ordinary short point gets no applause, or a few faint claps.
  function applaud(share = 1) {
    const loud =
      t.rally_cnt === 1
        ? APPLAUSE_ACE
        : Math.min(1, APPLAUSE_PER_SHOT * (t.rally_cnt - 2));

    if (loud > 0) on_sound(POINT_APPLAUSE, { volume: share * loud });
  }

  function murmur_now() {
    if (!t.play_result && on_match_point(t)) return 0.03; // the stadium holds its breath
    const tense = game_point(t.point, 0) || game_point(t.point, 1) ? 0.08 : 0;

    if (t.play_result) return tense + 0.34;
    const { stat } = players[t.server];

    return (
      tense +
      (stat === PS_SERVE || stat === PS_TOSS
        ? 0.08
        : Math.min(0.4, 0.14 + 0.02 * t.rally_cnt))
    );
  }

  return {
    struck({ side, speed }) {
      const power = clamp((speed - 18) / 34, 0, 1);
      const hard = t.rally_cnt === 1 || players[side].stroke_type === SMASH;

      // A bigger pitch change makes the recordings sound fake.
      on_sound(hard ? SERVE : HIT, {
        volume: 0.75 + 0.25 * power,
        pan: pan(),
        rate: 1.03 - 0.06 * power,
      });
    },
    bounced() {
      const { rate, volume } = court.bounce;

      on_sound(BOUNCE, {
        volume: volume * 0.6 ** (mcBall.bound - 1),
        pan: pan(),
        rate,
      });
    },
    // Gasps for a near miss, polite applause for another ball that ends a rally outside, and a roar for a long rally.
    result(res) {
      if (res === RESULT_FAULT) {
        if (t.fault_cnt === 2) on_sound(GASP, {});
        on_say(t.fault_cnt === 2 ? "Double fault" : "Fault");
      } else if (res === RESULT_OUT) {
        if (
          Math.max(
            Math.abs(mcBall.vx) - COURT_W,
            Math.abs(mcBall.vy) - COURT_H,
          ) < NEAR_MISS
        )
          on_sound(GASP, {});
        else applaud(0.5);
        on_say("Out");
      } else if (res === RESULT_MISS) {
        if (t.rally_cnt >= ROAR_AFTER) on_sound(ROAR, {});
        applaud();
      }
    },
    point() {
      const { point, pname, server, receiver } = t;

      on_say(
        call_score(
          [point[server], point[receiver]],
          pname[server],
          pname[receiver],
        ),
      );
    },
    game() {
      on_say(call_game(t.pname[t.game_winner], match_over(t.gpoint)));
      on_sound(ROAR, {});
    },
    match_over() {
      on_sound(MATCH_APPLAUSE, {});
      if (t.match_winner === 0) on_fanfare();
    },
    step() {
      const level = murmur_now();

      if (level !== murmur) on_murmur((murmur = level));
      const tense = on_match_point(t);

      if (tense !== beating) on_mood((beating = !beating) ? "heart" : "");
      hush(tense && !t.play_result);
    },
    left() {
      on_murmur(0);
      if (noise) on_sound(noise, { stop: true });
    },
  };
}
