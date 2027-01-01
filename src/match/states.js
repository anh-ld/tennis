// What a player is doing, how a point ended, and what the score means.
import { match_point } from "../score.js";

export const PS_WAIT = 1,
  PS_STROKE = 3,
  PS_SERVE = 4,
  PS_TOSS = 5,
  PS_FREEZE = 6,
  PS_AFTER = 7;
export const RESULT_FAULT = 1,
  RESULT_OUT = 2,
  RESULT_MISS = 3,
  RESULT_VOLLEY = 4;
// A serve that bounced twice: nobody touched it.
export const is_ace = (t, res) => res === RESULT_MISS && t.rally_cnt === 1;
export const on_match_point = (t) =>
  t.play_winner < 0 && match_point(t.gpoint, t.point);
