// Colors as "#rrggbb".
const parts = (color) =>
  [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
const hex = (list) =>
  `#${list
    .map((c) =>
      Math.max(0, Math.min(255, Math.round(c)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

export const shaded = (color, by) => hex(parts(color).map((c, i) => c * by[i]));

// A color times k. Each is worked out once, as the same few are asked for in every picture.
const known = new Map();

export function dim(color, k) {
  const key = `${color} ${k}`;

  if (!known.has(key)) known.set(key, shaded(color, [k, k, k]));

  return known.get(key);
}
