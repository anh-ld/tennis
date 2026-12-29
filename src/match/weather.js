// The weather of a match and what it does. The keys always answer the same: weather moves the ball and changes how fast
// players run or tire, for both of them alike, but nobody ever slides.
import { board, cell, dots } from '../ink.js';
import { RAIN, WIND } from '../sound/ids.js';

// height and speed are factors on the bounce, run on the running speed, and stamina is added to both players'.
// often is its weight when one is drawn: 2 comes twice as often as 1. wind is how hard it can blow, in km/h, as [least, most].
// sound is heard all through the match.
// The rest is how it looks: dull hides the sun, high puts it overhead, grade colors all of the stadium, light is the sun's and the sky's on
// the players, sky is what the TV camera sees of it, from the top down, and ground is what lies on the court.
export const WEATHER = {
  sunny: { name: 'Sunny', often: 5, wind: [0, 12] },
  hot: { name: 'Hot', often: 2, wind: [0, 8], height: 1.06, stamina: -3, high: true, grade: '#fffaf0', light: { sun: [1.72, 1.5, 1.08], sky: [0.5, 0.5, 0.56] }, sky: ['#4fa3e6', '#ffedc4'] },
  cloudy: { name: 'Cloudy', often: 4, wind: [4, 18], dull: true, grade: '#dde5ed', light: { sun: [0.52, 0.52, 0.54], sky: [0.86, 0.9, 1] }, sky: ['#8ea6bd', '#dfe8f0'] },
  windy: { name: 'Windy', often: 2, sound: WIND, wind: [24, 40] },
  rain: { name: 'Rain', often: 1, sound: RAIN, wind: [0, 22], height: 0.95, speed: 0.97, run: 0.94, dull: true, ground: 'wet', grade: '#cdd8e3', light: { sun: [0.36, 0.38, 0.43], sky: [0.76, 0.83, 0.96] }, sky: ['#6f8499', '#bccad6'] },
  icy: { name: 'Icy', often: 1, wind: [0, 14], height: 0.94, speed: 1.02, run: 0.96, dull: true, ground: 'snow', grade: '#e6effa', light: { sun: [0.5, 0.53, 0.6], sky: [0.92, 0.98, 1.12] }, sky: ['#a9bfd4', '#eef4fa'] },
};
const PUSH = 0.0023; // what a km/h of wind adds to the ball's speed at every step

export function draw_weather(random, wanted) {
  const kinds = Object.entries(WEATHER).flatMap(([name, { often }]) => Array(often).fill(name));
  const kind = wanted ?? kinds[Math.floor(random() * kinds.length)];
  const [least, most] = WEATHER[kind].wind;
  return { kind, kmh: Math.round(least + random() * (most - least)), angle: random() * 2 * Math.PI };
}

export const weather_text = ({ kind, kmh }) => `${WEATHER[kind].name}, ${kmh ? `wind ${kmh} km/h` : 'no wind'}`;

// The court as it plays in this weather.
export function in_weather(court, weather) {
  if (!weather) return court;
  const { height = 1, speed = 1 } = WEATHER[weather.kind];
  const by = ([n, d], factor) => [n * factor, d];
  const push = weather.kmh * PUSH;
  return { ...court, height: by(court.height, height), speed: by(court.speed, speed), wind: push ? { x: Math.cos(weather.angle) * push, y: Math.sin(weather.angle) * push } : null };
}

// Everything that shows it. Falling things are few and faint, so that the ball stands out.
export function create_sky(weather, effects) {
  const wind = { x: Math.cos(weather.angle) * weather.kmh, y: Math.sin(weather.angle) * weather.kmh / 2 };
  let clock = 0;
  const wrap = (v, size) => ((v % size) + size) % size;
  // Spread over the window by golden steps, as (x, y, a number of its own from 0 to 1). count is for a window of 1300 by 640.
  let [left, top, wide, high] = [-350, -20, 1300, 640];
  function fill({ canvas }, [scale, , , , x, y]) {
    [left, top, wide, high] = [-x / scale - 50, -y / scale - 40, canvas.width / scale + 100, canvas.height / scale + 60];
  }
  function scatter(count, vx, vy, each) {
    count *= (wide * high) / (1300 * 640);
    for (let i = 0; i < count; i++) {
      const own = (i * 0.618) % 1;
      each(wrap(i * 0.2918 * wide + clock * vx * (0.8 + 0.4 * own), wide) + left, wrap(i * 0.2703 * high + clock * vy * (0.8 + 0.4 * own), high) + top, own);
    }
  }

  const LEAVES = ['#c8642a', '#9c4a22', '#dca044'];
  function falling(ctx, world) {
    if (!effects) return;
    fill(ctx, world);
    ctx.setTransform(...world);
    ctx.globalAlpha = 1;
    if (weather.kind === 'rain') {
      // Far drops are short and faint, and near ones long and fast.
      for (const [count, speed, long, width, color] of [[90, 17, 12, 0.8, '#dcecff50'], [44, 30, 30, 1.3, '#e6f2ff70']]) {
        const lean = (wind.x * 0.25 + 1.2) * (speed / 19);
        ctx.beginPath();
        scatter(count, lean, speed, (x, y) => { ctx.moveTo(x, y); ctx.lineTo(x + (lean * long) / speed, y + long); });
        Object.assign(ctx, { strokeStyle: color, lineWidth: width, lineCap: 'butt' });
        ctx.stroke();
      }
    } else if (weather.kind === 'icy') {
      for (const [count, speed, size, color] of [[90, 1.7, 1, '#ffffffb0'], [34, 2.8, 2, '#ffffffd0'], [9, 4.4, 3.6, '#ffffff80']]) {
        ctx.beginPath();
        scatter(count, wind.x * 0.05 * speed, speed, (x, y, own) => {
          const r = size * (0.8 + 0.5 * own), at = x + 6 * Math.sin(clock * 0.05 + own * 40);
          ctx.moveTo(at + r, y);
          ctx.arc(at, y, r, 0, 7);
        });
        ctx.fillStyle = color;
        ctx.fill();
      }
    } else if (weather.kind === 'windy') {
      let i = 0;
      scatter(13, wind.x * 0.3, wind.y * 0.3 + 0.8, (x, y, own) => {
        const turn = clock * (0.12 + 0.1 * own) + own * 30;
        ctx.fillStyle = LEAVES[i++ % LEAVES.length];
        ctx.beginPath();
        ctx.ellipse(x, y + 7 * Math.sin(turn * 0.7), 4.2, 0.5 + 1.6 * Math.abs(Math.sin(turn)), turn, 0, 7);
        ctx.fill();
      });
    }
  }

  // Rings where drops hit the ground, each at a new place every time.
  const RINGS = 26, RING_TIME = 11;
  function splashes(ctx, world) {
    if (!effects || weather.kind !== 'rain') return;
    ctx.setTransform(...world);
    Object.assign(ctx, { strokeStyle: '#eaf4ff', lineWidth: 0.8 });
    for (let i = 0; i < RINGS; i++) {
      const time = clock + i * 4.3, age = (time % RING_TIME) / RING_TIME, spot = i * 131 + Math.floor(time / RING_TIME) * 77;
      ctx.globalAlpha = 0.5 * (1 - age);
      ctx.beginPath();
      ctx.ellipse(wrap(spot * 0.618, 1) * 640 - 20, 36 + wrap(spot * 0.755, 1) * 520, 1 + 5 * age, 0.5 + 2.4 * age, 0, 0, 7);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function badge(ctx, world) {
    ctx.setTransform(...world);
    ctx.globalAlpha = 1;
    board(ctx, 530, 10, 60, 24);
    cell(ctx, 534, 14, 52, 16);
    ctx.save();
    ctx.translate(543, 22);
    ctx.scale(0.64, 0.64);
    icon(ctx, weather.kind);
    ctx.restore();
    dots(ctx, weather.kmh, 576, 28, { size: 16, align: 'center', width: 19 });
    if (!weather.kmh) return;
    ctx.save();
    ctx.translate(559, 22);
    ctx.rotate(Math.atan2(wind.y, wind.x));
    ctx.scale(0.6 + weather.kmh / 160, 0.6 + weather.kmh / 160);
    Object.assign(ctx, { strokeStyle: '#ffff00', lineWidth: 2.4, lineCap: 'round', lineJoin: 'round' });
    ctx.beginPath();
    for (const [x, y] of [[-7, 0], [7, 0]]) ctx[x < 0 ? 'moveTo' : 'lineTo'](x, y);
    ctx.moveTo(2.5, -4.5);
    ctx.lineTo(7, 0);
    ctx.lineTo(2.5, 4.5);
    ctx.stroke();
    ctx.restore();
  }

  return { moved() { clock++; }, falling, splashes, badge };
}

// About 22 by 26, around the middle.
export function icon(ctx, kind) {
  const sun = (x, y, r, color) => {
    Object.assign(ctx, { fillStyle: color, strokeStyle: color, lineWidth: 2, lineCap: 'round' });
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const [c, s] = [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)];
      ctx.moveTo(x + c * (r + 2.5), y + s * (r + 2.5));
      ctx.lineTo(x + c * (r + 4.5), y + s * (r + 4.5));
    }
    ctx.stroke();
  };
  const cloud = (y) => {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (const [x, up, r] of [[-5, 0, 4.5], [1, -3, 6], [6, 0.5, 4]]) {
      ctx.moveTo(x + r, y + up);
      ctx.arc(x, y + up, r, 0, 7);
    }
    ctx.roundRect(-9.5, y - 0.5, 19.5, 5, 2.5);
    ctx.fill();
  };
  const strokes = (color, lines) => {
    Object.assign(ctx, { strokeStyle: color, lineWidth: 2, lineCap: 'round' });
    ctx.beginPath();
    for (const [x1, y1, x2, y2] of lines) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); }
    ctx.stroke();
  };
  if (kind === 'sunny') sun(0, 0, 5.5, '#ffd21f');
  else if (kind === 'hot') sun(0, 0, 6.5, '#ff6a1f');
  else if (kind === 'cloudy') cloud(0);
  else if (kind === 'windy') strokes('#ffffff', [[-9, -6, 6, -6], [-9, 0, 9, 0], [-9, 6, 3, 6]]);
  else if (kind === 'rain') {
    cloud(-4);
    strokes('#6fc4ff', [[-5, 5, -7, 10], [1, 5, -1, 10], [7, 5, 5, 10]]);
  } else strokes('#bfe8ff', [0, 1, 2].map((i) => [Math.cos((i * Math.PI) / 3) * 9, Math.sin((i * Math.PI) / 3) * 9, -Math.cos((i * Math.PI) / 3) * 9, -Math.sin((i * Math.PI) / 3) * 9]));
}
