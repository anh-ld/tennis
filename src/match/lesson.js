// Times done right, and times needed.
export const ENOUGH = { serve: 3, hit: 10, aim: 3 };
// seen: tips already waited for.
export const new_lesson = () => ({ serve: 0, hit: 0, aim: 0, seen: [] });
export const knows = (lesson, what) => lesson[what] >= ENOUGH[what];
export const knows_all = (lesson) =>
  Object.keys(ENOUGH).every((what) => knows(lesson, what));
