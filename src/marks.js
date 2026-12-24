// What a match leaves on the court: ball marks and slides on clay, worn grass at the baselines. Drawing only.
const SCALE = 2, MARGIN = 100, STAGE = 600; // the marks are kept in a picture of the stage and a margin around it
const KEPT = 600; // marks waiting while nothing is drawn, as in tests and hidden tabs

export function createMarks({ surface, effects }) {
  const clay = surface === 1, grass = surface === 2;
  let waiting = [];
  let picture = null;
  const add = (mark) => {
    if (effects && waiting.length < KEPT) waiting.push(mark);
  };

  function stamp(ctx, { kind, x, y, dx, dy }) {
    ctx.save();
    ctx.translate(x, y);
    if (kind === 'ball') {
      ctx.rotate(Math.atan2(dy, dx));
      for (const [color, at, long] of [['#7a3410', 0, 3.4], ['#f0a878', 2.6, 1.2]]) {
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(at, 0, long, 1.7, 0, 0, 7);
        ctx.fill();
      }
    } else if (kind === 'slide') {
      ctx.globalAlpha = 0.3;
      Object.assign(ctx, { strokeStyle: '#8a3f16', lineWidth: 2.6, lineCap: 'round' });
      for (const side of [-3, 3]) {
        ctx.beginPath();
        ctx.moveTo(side - dx, -dy);
        ctx.lineTo(side, 0);
        ctx.stroke();
      }
    } else {
      ctx.globalAlpha = 0.045;
      ctx.fillStyle = '#a07a3a';
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 6, 0, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  }

  return {
    waiting: () => waiting,
    ball: (x, y, dx, dy) => clay && add({ kind: 'ball', x, y, dx, dy }),
    slide: (x, y, dx, dy) => clay && add({ kind: 'slide', x, y, dx, dy }),
    wear: (x, y) => grass && add({ kind: 'wear', x, y }),
    paint(ctx, world) {
      if (waiting.length) {
        if (!picture) {
          picture = document.createElement('canvas');
          picture.width = picture.height = (STAGE + 2 * MARGIN) * SCALE;
          picture.getContext('2d').setTransform(SCALE, 0, 0, SCALE, MARGIN * SCALE, MARGIN * SCALE);
        }
        for (const mark of waiting) stamp(picture.getContext('2d'), mark);
        waiting = [];
      }
      if (!picture) return;
      ctx.setTransform(...world);
      ctx.globalAlpha = 1;
      ctx.drawImage(picture, -MARGIN, -MARGIN, STAGE + 2 * MARGIN, STAGE + 2 * MARGIN);
    },
  };
}
