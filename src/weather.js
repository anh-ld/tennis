// The weather of a match and what it does. The keys always answer the same: weather moves the ball and changes how fast
// players run or tire, for both of them alike, but nobody ever slides.
import { board, cell, dots } from './boards.js';

// height and speed are factors on the bounce, run on the running speed, and stamina is added to both players'.
// often is how many times it comes against the others. wind is how hard it can blow, in km/h, as [least, most]. tint colours the ground. sound is heard all through the match.
export const WEATHER = {
  sunny: { name: 'Sunny', often: 5, wind: [0, 12] },
  hot: { name: 'Hot', often: 2, wind: [0, 8], height: 1.06, stamina: -3, tint: '#ffb04022' },
  cloudy: { name: 'Cloudy', often: 4, wind: [4, 18], dull: true, tint: '#0a183026' },
  windy: { name: 'Windy', often: 2, sound: 633, wind: [24, 40], dull: true, tint: '#0a183014' },
  rain: { name: 'Rain', often: 1, sound: 632, wind: [0, 22], height: 0.95, speed: 0.97, run: 0.94, dull: true, tint: '#0a183040' },
  icy: { name: 'Icy', often: 1, wind: [0, 14], height: 0.94, speed: 1.02, run: 0.96, dull: true, tint: '#e6f4ff52' },
};
const PUSH = 0.0023; // what a km/h of wind adds to the ball's speed at every step

export function draw_weather(random) {
  const kinds = Object.entries(WEATHER).flatMap(([name, { often }]) => Array(often).fill(name));
  const kind = kinds[Math.floor(random() * kinds.length)];
  const [least, most] = WEATHER[kind].wind;
  return { kind, kmh: Math.round(least + random() * (most - least)), angle: random() * 2 * Math.PI };
}

export const weather_text = ({ kind, kmh }) => `${WEATHER[kind].name}, ${kmh ? `wind ${kmh} km/h` : 'no wind'}`;

// What the newspaper says of it.
export const forecast = ({ kind }) => ({
  sunny: 'sunny, with a chance of aces', hot: 'hot, so bring two towels', cloudy: 'cloudy, but the ball was bright', windy: 'hold on to your hat',
  rain: 'wet, like both pairs of socks', icy: 'icy, and so were the stares',
})[kind];

// The court as it plays in this weather.
export function in_weather(court, weather) {
  if (!weather) return court;
  const { height = 1, speed = 1 } = WEATHER[weather.kind];
  const by = ([n, d], factor) => [n * factor, d];
  const push = weather.kmh * PUSH;
  return { ...court, height: by(court.height, height), speed: by(court.speed, speed), wind: push ? { x: Math.cos(weather.angle) * push, y: Math.sin(weather.angle) * push } : null };
}

// Everything that shows it. Falling things are few and faint, so that the ball stands out.
export function createSky(weather, effects) {
  const wind = { x: Math.cos(weather.angle) * weather.kmh, y: Math.sin(weather.angle) * weather.kmh / 2 };
  let clock = 0;
  const wrap = (v, size) => ((v % size) + size) % size;
  // Spread over the window by golden steps, as (x, y, a number of its own from 0 to 1).
  function scatter(count, vx, vy, each) {
    for (let i = 0; i < count; i++) {
      const own = (i * 0.618) % 1;
      each(wrap(i * 377 + clock * vx * (0.8 + 0.4 * own), 1300) - 350, wrap(i * 173 + clock * vy * (0.8 + 0.4 * own), 640) - 20, own);
    }
  }

  function falling(ctx, world) {
    if (!effects) return;
    ctx.setTransform(...world);
    ctx.globalAlpha = 1;
    ctx.beginPath();
    if (weather.kind === 'rain') {
      const lean = wind.x * 0.25;
      scatter(100, lean, 19, (x, y) => { ctx.moveTo(x, y); ctx.lineTo(x + lean * 0.8, y + 15); });
      Object.assign(ctx, { strokeStyle: '#dcecff66', lineWidth: 1.1, lineCap: 'butt' });
      ctx.stroke();
    } else if (weather.kind === 'icy') {
      scatter(80, wind.x * 0.12, 2.2, (x, y, own) => {
        const r = 1 + own * 1.1, at = x + 5 * Math.sin(clock * 0.05 + own * 40);
        ctx.moveTo(at + r, y);
        ctx.arc(at, y, r, 0, 7);
      });
      ctx.fillStyle = '#ffffffb0';
      ctx.fill();
    } else if (weather.kind === 'windy') {
      const [dx, dy] = [wind.x, wind.y].map((v) => v / weather.kmh);
      scatter(14, wind.x * 0.4, wind.y * 0.4, (x, y, own) => { ctx.moveTo(x, y); ctx.lineTo(x - dx * (24 + 30 * own), y - dy * (24 + 30 * own)); });
      Object.assign(ctx, { strokeStyle: '#ffffff42', lineWidth: 1.4, lineCap: 'round' });
      ctx.stroke();
    }
  }

  // The board at the top right: the weather, where the wind blows to and how hard.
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

  return { step() { clock++; }, falling, badge };
}

// About 22 by 26, around the middle.
function icon(ctx, kind) {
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
