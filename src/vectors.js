// Places and directions in space, as [x, y, z].
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b, k = 1) => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
export const between = (a, b, part) => add(a, sub(b, a), part);
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const length = (a) => Math.sqrt(dot(a, a));

export const unit = (a) => {
  const long = length(a) || 1;

  return [a[0] / long, a[1] / long, a[2] / long];
};

export const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const times = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
