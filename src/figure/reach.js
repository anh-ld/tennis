// How far out of reach a ball is. Weakens shots, drives slides and dives.
import { clamp } from "../util.js";

// Save needed, 0..1: far to the side and not too high, or a dive. x, h: contact point, hero.js units.
export const how_far = ({ x, h, dive }) =>
  dive ? 1 : clamp((Math.abs(x) - 74) / 12, 0, 1) * clamp((92 - h) / 14, 0, 1);

// Is it a save? Never overhead. motion: see motion.js, missing with effects off.
export const is_save = (motion) => !!motion?.met && how_far(motion) > 0.5;
