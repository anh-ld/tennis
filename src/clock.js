export const STEP = 1000 / 30; // ms
const EARLY = 4; // accept a step this many ms early, so uneven 60 Hz ticks still give an even rhythm
const LONGEST_GAP = 250;

// Returns a function that takes the time in ms and says how many 1/30 s steps are due.
// pace below 1 makes the steps rarer, and 0 stops them.
// Its part() is how far the time is from the last step to the next, from 0 to 1.
export function create_clock() {
  let last;
  let due = 0;
  const tick = (now, pace = 1) => {
    const gap = now - (last ?? now);
    last = now;
    if (gap > LONGEST_GAP) due = 0; // the tab was hidden: carry on from here
    else due += gap * pace;
    let steps = 0;
    while (due >= STEP - EARLY) {
      due -= STEP;
      steps++;
    }
    return steps;
  };
  tick.part = () => Math.min(1, Math.max(0, due / STEP));
  return tick;
}
