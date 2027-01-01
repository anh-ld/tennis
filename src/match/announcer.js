// Tells the rest of the page what happened in a match, over the bus of src/events.js.
import { Events } from "../events.js";
import { is_ace } from "./states.js";

export const create_announcer = (t, bus) => ({
  result(res) {
    if (is_ace(t, res)) bus.emit(Events.MATCH_ACE, { side: t.mcBall.side });
  },
  point() {
    bus.emit(Events.MATCH_POINT, { winner: t.play_winner });
  },
  game() {
    bus.emit(Events.MATCH_GAME, { winner: t.game_winner });
  },
  match_over() {
    bus.emit(Events.MATCH_OVER, { won: t.match_winner === 0 });
  },
});
