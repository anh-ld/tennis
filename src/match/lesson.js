// How many times a new player has done each thing right, and how many times are enough.
export const ENOUGH = { serve: 3, hit: 10, aim: 3 };
// seen is the tips that the game has already waited for.
export const new_lesson = () => ({ serve: 0, hit: 0, aim: 0, seen: [] });
export const knows = (lesson, what) => lesson[what] >= ENOUGH[what];
export const knows_all = (lesson) =>
  Object.keys(ENOUGH).every((what) => knows(lesson, what));
