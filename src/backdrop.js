// What lies behind the boards of every screen: a full stadium on a sunny day, seen from the court and out of focus.
const [X, Y, W, H] = [-1000, -700, 2600, 2000];
const SMALL = 1 / 5; // drawn this small and stretched, which blurs it in every browser
const CROWD = ['#f4f4f4', '#ffd34d', '#7fc4ff', '#ff8f7a', '#c9b6ff', '#9fe08a', '#e8543f', '#f3cfa6', '#7d4e2d'];
const WALL = 404; // where the stand meets the ground
let picture = null;

function draw(ctx) {
  let seed = 23;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const fade = (from, to, ...colors) => {
    const paint = ctx.createLinearGradient(0, from, 0, to);
    colors.forEach((color, i) => paint.addColorStop(i / (colors.length - 1), color));
    return paint;
  };
  const shape = (paint, ...points) => {
    ctx.fillStyle = paint;
    ctx.beginPath();
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.fill();
  };
  const glow = (color, x, y, r) => {
    const paint = ctx.createRadialGradient(x, y, 0, x, y, r);
    paint.addColorStop(0, color);
    paint.addColorStop(1, `${color.slice(0, 7)}00`);
    ctx.fillStyle = paint;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  };
  ctx.fillStyle = fade(-300, 260, '#0f7fe0', '#4fc0ff', '#c4f0ff');
  ctx.fillRect(X, Y, W, H);
  for (const [x, y, r] of [[-120, 60, 120], [20, 40, 90], [-260, 90, 110], [620, 20, 130], [760, 60, 100], [470, 60, 80], [-700, 0, 170], [1200, -10, 190]]) glow('#ffffffe0', x, y, r);

  // The stand rises towards the sides. Its rows are cut out of the shade under the roof.
  const rim = (x) => 176 - ((x - 300) / 620) ** 2 * 190;
  const along = [...Array(53)].map((_, i) => X + i * 50);
  shape(fade(-200, WALL, '#0d1c58', '#24489e', '#2f62c4'), ...along.map((x) => [x, rim(x)]), [X + W, WALL], [X, WALL]);
  for (let row = 0; row < 24; row++) {
    for (let x = X; x < X + W; x += 15) {
      const high = 26 + rim(x), y = high + ((WALL - 10 - high) * (row + 0.5)) / 24;
      if (random() < 0.12) continue;
      ctx.globalAlpha = 0.5 + 0.5 * (row / 24);
      ctx.fillStyle = CROWD[Math.floor(random() * CROWD.length)];
      ctx.beginPath();
      ctx.arc(x + random() * 7, y, 6.5, 0, 7);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  // The roof's edge, in the sun.
  shape('#ffffff', ...along.map((x) => [x, rim(x) - 16]), ...along.toReversed().map((x) => [x, rim(x)]));
  shape('#0a103066', ...along.map((x) => [x, rim(x)]), ...along.toReversed().map((x) => [x, rim(x) + 22]));
  ctx.fillStyle = fade(WALL, WALL + 40, '#2f66d8', '#163a8e');
  ctx.fillRect(X, WALL, W, 40);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(X, WALL - 3, W, 6);

  // The court, in stripes that meet far behind the wall.
  ctx.fillStyle = fade(WALL + 40, 760, '#5fa000', '#8fd400', '#79bd00');
  ctx.fillRect(X, WALL + 40, W, H);
  const far = (at, y) => 300 + at * (y - 330);
  for (let i = -12; i < 12; i++) shape('#ffffff20', [far(i * 0.9, WALL + 40), WALL + 40], [far(i * 0.9 + 0.45, WALL + 40), WALL + 40], [far(i * 0.9 + 0.45, 1300), 1300], [far(i * 0.9, 1300), 1300]);
  for (const at of [-1.95, -1.55, 1.55, 1.95]) shape('#ffffff', [far(at, 470), 470], [far(at + 0.03, 470), 470], [far(at + 0.05, 1300), 1300], [far(at - 0.02, 1300), 1300]);
  shape('#ffffff', [far(-1.95, 470), 468], [far(1.98, 470), 468], [far(1.98, 473), 473], [far(-1.95, 473), 473]);
  ctx.fillStyle = fade(WALL + 40, WALL + 74, '#0a103070', '#0a103000');
  ctx.fillRect(X, WALL + 40, W, 34);
  // Sunlight, and lenses of light in the crowd.
  glow('#fff6c8c0', -60, -40, 520);
  for (let i = 0; i < 26; i++) glow('#fffbe090', X + random() * W, 150 + random() * 230, 12 + random() * 16);
}

export function paint_backdrop(ctx, world) {
  if (!picture) {
    picture = document.createElement('canvas');
    picture.width = W * SMALL;
    picture.height = H * SMALL;
    const small = picture.getContext('2d');
    small.setTransform(SMALL, 0, 0, SMALL, -X * SMALL, -Y * SMALL);
    draw(small);
    // Twice the size at a time keeps the blur round.
    for (let i = 0; i < 2; i++) {
      const next = document.createElement('canvas');
      next.width = picture.width * 2;
      next.height = picture.height * 2;
      const larger = next.getContext('2d');
      larger.imageSmoothingQuality = 'high';
      larger.drawImage(picture, 0, 0, next.width, next.height);
      picture = next;
    }
  }
  ctx.setTransform(...world);
  ctx.globalAlpha = 1;
  ctx.drawImage(picture, X, Y, W, H);
}
