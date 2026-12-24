export const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
export const pick = (list, random) => list[Math.floor(random() * list.length)];
// Random numbers from 0 to 1 that are the same every time.
export const seeded = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
