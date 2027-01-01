// How far a ball is out of a player's reach. The rules make a shot at full stretch weaker by it, and the figures slide and dive by it.
import { clamp } from "../util.js";

// How much of a save a ball needs, from 0 to 1: only one far to the side that is not too high, or a dive.
// x and h are where the racket meets it, in the units of src/figure/hero.js.
export const how_far = ({ x, h, dive }) =>
  dive ? 1 : clamp((Math.abs(x) - 74) / 12, 0, 1) * clamp((92 - h) / 14, 0, 1);

// Whether a stroke is a save. motion is as in src/match/motion.js, and is not there when effects are off. An overhead never is one.
export const is_save = (motion) => !!motion?.met && how_far(motion) > 0.5;
