// Counts what a match is remembered by, in t.record.
import { is_ace, RESULT_FAULT, RESULT_MISS } from "./states.js";
import { clamp } from "../util.js";

// The serve speed shown is the ball's real speed scaled: a typical Serve 1 reads about 130 km/h and Serve 10 about 220.
const KMH_PER_SPEED = 20 / 3,
  KMH_OFFSET = -53,
  KMH_FLOOR = 50,
  KMH_CEILING = 263;

export function create_record(t) {
  const [you, them] = [0, 1].map(() => ({
    aces: 0,
    faults: 0,
    winners: 0,
    fastest: 0,
  }));
  // serve and rally are the last serve's speed and the length of this rally.
  const record = (t.record = {
    you,
    them,
    longest: 0,
    points: 0,
    was_behind: false,
    serve: "",
    rally: "",
  });
  const of = (side) => (side === 0 ? you : them);

  return {
    new_point() {
      record.rally = "";
    },
    struck({ side, speed }) {
      if (t.play_result) return; // shots played after the point is decided do not count

      if (t.rally_cnt === 1) {
        record.serve = clamp(
          Math.round(KMH_OFFSET + KMH_PER_SPEED * speed),
          KMH_FLOOR,
          KMH_CEILING,
        );
        of(side).fastest = Math.max(of(side).fastest, record.serve);
      }

      record.rally = t.rally_cnt;
      record.longest = Math.max(record.longest, t.rally_cnt);
    },
    result(res) {
      if (res === RESULT_FAULT && t.fault_cnt === 2) of(t.server).faults++;
      if (res === RESULT_MISS)
        of(t.mcBall.side)[is_ace(t, res) ? "aces" : "winners"]++;
    },
    point() {
      record.points++;
    },
    game() {
      record.points++;
      record.was_behind ||= t.gpoint[0] < t.gpoint[1];
    },
  };
}
