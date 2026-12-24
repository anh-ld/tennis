const STEP = 1000 / 30;
const EARLY = 4; // accept a step this many ms early, so uneven 60 Hz ticks still give an even rhythm
const LONGEST_GAP = 250;

// Returns a function that takes the time in ms and says how many 1/30 s steps are due.
export function createClock() {
  let last;
  let due = 0;
  return (now) => {
    const gap = now - (last ?? now);
    last = now;
    if (gap > LONGEST_GAP) due = 0; // the tab was hidden: carry on from here
    else due += gap;
    let steps = 0;
    while (due >= STEP - EARLY) {
      due -= STEP;
      steps++;
    }
    return steps;
  };
}
