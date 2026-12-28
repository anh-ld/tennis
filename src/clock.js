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

const DENSE = 10; // ms: screens with less than this between pictures are faster than 60 a second needs

// Returns a function that says whether to draw at this time: every other one on a fast screen, which halves the work.
export function create_thinner() {
  let last = -Infinity, skipped = false;
  return (now) => {
    const gap = now - last;
    last = now;
    skipped = gap < DENSE && !skipped;
    return !skipped;
  };
}

const WATCHED = 60; // pictures looked at together
const HEAVY = 12; // ms to draw one, of the 16.7 there are at 60 a second

// Adaptive watcher for 120+ Hz displays:
// Tier 1 disables WebGL antialiasing if >50% of 60 frames exceed 72% of the frame interval.
// Tier 2 caps rendering to ~60 Hz (on_cap_60) only if a high-refresh screen still misses budget after Tier 1.
// The interval is the shortest that was usual so far, as a screen that misses pictures looks like a slower one.
export function create_adaptive_watch({ on_antialias_off, on_cap_60 }) {
  let tier = 0, screen = 16.67, draws = [], gaps = [];
  return (drawMs, frameDt) => {
    if (tier >= 2) return;
    draws.push(drawMs);
    if (frameDt > 0) gaps.push(frameDt);
    if (draws.length < WATCHED) return;
    screen = Math.min(screen, gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 4)] ?? screen);
    const budget = Math.min(HEAVY, Math.max(5.5, screen * 0.72));
    const slow = draws.filter((ms) => ms > budget).length > WATCHED / 2;
    [draws, gaps] = [[], []];
    if (!slow) return;
    if (tier === 0) {
      tier = 1;
      on_antialias_off?.();
    } else if (tier === 1 && screen < 11) {
      tier = 2;
      on_cap_60?.();
    } else {
      tier = 2;
    }
  };
}
