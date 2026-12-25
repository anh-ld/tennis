import { board, choice, LABEL, lettering, NIGHT, start, write, YELLOW } from '../ink.js';
import { create_demo } from './demo.js';
import { begin_grand_slam, begin_quick_match, begin_tournament } from './flow.js';
import { ball, music, scenery_of } from './pieces.js';

const NAME = 'TENNIS GAME', NAME_SIZE = 74, NAME_Y = 92;
const HOP = 11; // steps the ball takes from letter to letter
const MENU = [['QUICK MATCH', 170, 212, 260, 38], ['TOURNAMENT', 170, 254, 260, 38], ['GRAND SLAM', 170, 296, 260, 38], ['SETTINGS', 170, 338, 128, 32], ['TROPHIES', 302, 338, 128, 32]];

function key(ctx, x, y, w, h, label) {
  for (const [color, dy] of [['#8d93b8', 3], ['#ffffff', 0]]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y + dy, w, h, 4);
    ctx.fill();
  }
  if (typeof label === 'string') return write(ctx, label, x + w / 2, y + h / 2 + 4.5, { size: 13, align: 'center', color: NIGHT });
  // An arrow that points up, turned clockwise by `label` quarter turns.
  ctx.save();
  ctx.translate(x + w / 2, y + h / 2);
  ctx.rotate((label * Math.PI) / 2);
  ctx.fillStyle = NIGHT;
  ctx.beginPath();
  ctx.moveTo(0, -4.5);
  ctx.lineTo(5, 3.5);
  ctx.lineTo(-5, 3.5);
  ctx.fill();
  ctx.restore();
}

// over() is the number of the menu item under the mouse, or -1.
function title_page(over) {
  let time = -1; // steps so far; the name stands still until the first
  return {
    step() { time++; },
    paint(ctx, world, part = 0) {
      start(ctx, world);
      ctx.font = `${NAME_SIZE}px ${LABEL}`;
      const left = 300 - ctx.measureText(NAME).width / 2;
      const letters = [...NAME].map((c, i) => {
        const from = left + ctx.measureText(NAME.slice(0, i)).width;
        const x = from + ctx.measureText(c).width / 2;
        return { c, x, y: NAME_Y + ((x - 300) / 100) ** 2 * 1.6 };
      }).filter(({ c }) => c !== ' ');
      // The ball hops to the last letter and back, and a letter gives way where it lands.
      const now = Math.max(0, time) + (time < 0 ? 0 : part), round = 2 * (letters.length - 1);
      const stop = (n) => letters[n % round < letters.length ? n % round : round - (n % round)];
      const hop = Math.floor(now / HOP), way = (now % HOP) / HOP;
      if (time >= 0) {
        for (const [ago, one] of [[way, stop(hop)], [way + 1, stop(hop + round - 1)]]) one.y += 7 * Math.exp(-ago * 4) * Math.cos(ago * 9);
      }
      lettering(ctx, letters, NAME_SIZE, { top: NAME_Y });
      if (time >= 0) {
        const [a, b] = [stop(hop), stop(hop + 1)];
        ball(ctx, a.x + (b.x - a.x) * way, NAME_Y - 62 - 60 * way * (1 - way), 8);
      }

      board(ctx, 160, 202, 280, 178);
      MENU.forEach(([text, x, y, w, h], i) => {
        const lit = over() === i;
        choice(ctx, text, x, y, w, h, lit && YELLOW, h > 32 ? 28 : 19);
        if (lit && h > 32) ball(ctx, x + 22, y + h / 2, 8);
      });

      board(ctx, 70, 530, 460, 52);
      key(ctx, 107, 536, 20, 17, 0);
      for (const [x, turn] of [[84, 3], [107, 2], [130, 1]]) key(ctx, x, 557, 20, 17, turn);
      write(ctx, 'Move and aim', 162, 561, { size: 14.5 });
      key(ctx, 276, 544, 84, 22, 'Space');
      write(ctx, 'Hit', 370, 561, { size: 14.5 });
      write(ctx, 'First to 3 games', 412, 561, { size: 13, color: YELLOW });
    },
  };
}

const screen = {
  1: (t, movie) => {
    const { app } = movie, main = t._parent;
    t.stop();
    app.on_mood('');
    app.on_say('');
    music(main, 'title');
    const items = [...t._children.values()].filter((child) => child._id in movie.game.buttons);
    const page = title_page(() => items.indexOf(movie.hovered));
    t.mcDemo.paint = page.paint;
    if (!app.settings.effects) return;
    const demo = create_demo(movie.game, app.settings);
    demo.step(); // so that the first picture has it, and not the menu on white
    for (const child of scenery_of(t)) child._visible = false;
    t.onUnload = demo.end;
    t.secret = demo.all_for_vietnam;
    t.mcDemo.paint = (...canvas) => {
      demo.paint(...canvas);
      page.paint(...canvas);
    };
    t.onEnterFrame = () => {
      demo.step();
      page.step();
    };
  },
  // A click plays on to here, which ends the picture above.
  2: (t, { app }) => {
    t.stop();
    t.go(t._parent, app);
  },
};

const choice_of = (go) => ({
  release: (t) => {
    t.go = go;
    t.nextFrame();
  },
});
export const title = {
  id: 31,
  script: screen,
  buttons: {
    629: choice_of(begin_quick_match),
    24: choice_of(begin_tournament),
    400: choice_of(begin_grand_slam),
    576: choice_of((main) => main.gotoAndStop('settings')), // the title music plays on, to set its volume by
    599: choice_of((main) => main.gotoAndStop('trophies')),
  },
};
