export const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
export const mix = (a, b, part) => a + (b - a) * part;
export const pick = (list, random) => list[Math.floor(random() * list.length)];
// Random numbers from 0 to 1 that are the same every time.
export const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// The function with its answers kept.
export function memo(work) {
  const done = new Map();
  return (key) => {
    if (!done.has(key)) done.set(key, work(key));
    return done.get(key);
  };
}

// map.get(key), made if it is not there. Only the `most` last used are kept, and drop is told which one goes.
export function recent(map, key, most, make, drop = () => {}) {
  const value = map.has(key) ? map.get(key) : make();
  map.delete(key);
  map.set(key, value); // now the newest
  if (map.size > most) {
    const [[oldest, old]] = map;
    map.delete(oldest);
    drop(old);
  }
  return value;
}
