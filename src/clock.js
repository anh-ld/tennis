export const STEP = 1000 / 30; // ms
const EARLY = 4; // ms a step may come early, evens out 60 Hz ticks
const LONGEST_GAP = 250;

// ms -> number of 1/30 s steps due. pace < 1 slows, 0 stops. part(): progress to the next step, 0..1.
export function create_clock() {
  let last;
  let due = 0;

  const tick = (now, pace = 1) => {
    const gap = now - (last ?? now);

    last = now;
    if (gap > LONGEST_GAP)
      due = 0; // tab was hidden: resume here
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

const DENSE = 10; // ms between pictures; less = faster than 60 Hz

// Whether to draw now. Skips every 2nd picture on fast screens.
export function create_thinner() {
  let last = -Infinity,
    skipped = false;

  return (now) => {
    const gap = now - last;

    last = now;
    skipped = gap < DENSE && !skipped;

    return !skipped;
  };
}

const WATCHED = 60; // pictures judged together
const HEAVY = 12; // ms per picture, of 16.7 at 60 Hz

// For 120+ Hz. Tier 1: antialiasing off if > 50% of 60 frames take > 72% of the interval. Tier 2: cap at ~60 Hz if
// still slow. Interval = shortest usual one, as dropped pictures mimic a slower screen.
export function create_adaptive_watch({ on_antialias_off, on_cap_60 }) {
  let tier = 0,
    screen = 16.67,
    draws = [],
    gaps = [];

  return (drawMs, frameDt) => {
    if (tier >= 2) return;
    draws.push(drawMs);
    if (frameDt > 0) gaps.push(frameDt);
    if (draws.length < WATCHED) return;
    screen = Math.min(
      screen,
      gaps.sort((a, b) => a - b)[Math.floor(gaps.length / 4)] ?? screen,
    );
    const budget = Math.min(HEAVY, Math.max(5.5, screen * 0.72));
    const slow = draws.filter((ms) => ms > budget).length > WATCHED / 2;

    [draws, gaps] = [[], []];
    if (!slow) return;
    tier++;
    if (tier === 1) on_antialias_off();
    else if (screen < 11) on_cap_60();
  };
}
