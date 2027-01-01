import {
  board,
  choice,
  disc,
  key,
  LABEL,
  lettering,
  start,
  write,
} from "../ink.js";
import { create_demo } from "./demo.js";
import {
  begin_grand_slam,
  begin_quick_match,
  begin_tournament,
} from "./flow.js";
import { music, part_of, scenery_of } from "./pieces.js";
import { NIGHT, YELLOW } from "../palette.js";

const NAME = "TENNIS GAME",
  NAME_SIZE = 74,
  NAME_Y = 92;
const HOP = 11; // steps the ball takes from letter to letter
// Each item has a button in game.json. The title music plays on in the settings, to set its volume by.
const MENU = [
  {
    id: 629,
    text: "QUICK MATCH",
    box: [170, 212, 260, 38],
    go: begin_quick_match,
  },
  {
    id: 24,
    text: "TOURNAMENT",
    box: [170, 254, 260, 38],
    go: begin_tournament,
  },
  {
    id: 400,
    text: "GRAND SLAM",
    box: [170, 296, 260, 38],
    go: begin_grand_slam,
  },
  {
    id: 576,
    text: "SETTINGS",
    box: [170, 338, 128, 32],
    go: (main) => main.gotoAndStop("settings"),
  },
  {
    id: 599,
    text: "TROPHIES",
    box: [302, 338, 128, 32],
    go: (main) => main.gotoAndStop("trophies"),
  },
];

function ball(ctx, x, y, r) {
  disc(ctx, NIGHT, x, y, r + 2.5);
  const paint = ctx.createRadialGradient(x - r / 3, y - r / 3, 0, x, y, r);

  paint.addColorStop(0, "#eaffb0");
  paint.addColorStop(1, "#9be03c");
  disc(ctx, paint, x, y, r);
  Object.assign(ctx, { strokeStyle: "#ffffff", lineWidth: r / 6 });
  ctx.beginPath();
  ctx.arc(x - r * 1.1, y, r, -0.9, 0.9);
  ctx.stroke();
}

// over() is the button under the mouse, if any.
function title_page(over) {
  let time = -1; // steps so far; the name stands still until the first

  return {
    step() {
      time++;
    },
    paint(ctx, world, part) {
      start(ctx, world);
      ctx.font = `${NAME_SIZE}px ${LABEL}`;
      const left = 300 - ctx.measureText(NAME).width / 2;
      const letters = [...NAME]
        .map((c, i) => {
          const from = left + ctx.measureText(NAME.slice(0, i)).width;
          const x = from + ctx.measureText(c).width / 2;

          return { c, x, y: NAME_Y + ((x - 300) / 100) ** 2 * 1.6 };
        })
        .filter(({ c }) => c !== " ");
      // The ball hops to the last letter and back, and a letter gives way where it lands.
      const now = Math.max(0, time) + (time < 0 ? 0 : part),
        round = 2 * (letters.length - 1);
      const stop = (n) =>
        letters[n % round < letters.length ? n % round : round - (n % round)];
      const hop = Math.floor(now / HOP),
        way = (now % HOP) / HOP;

      if (time >= 0) {
        for (const [ago, one] of [
          [way, stop(hop)],
          [way + 1, stop(hop + round - 1)],
        ])
          one.y += 7 * Math.exp(-ago * 4) * Math.cos(ago * 9);
      }

      lettering(ctx, letters, NAME_SIZE, { top: NAME_Y });

      if (time >= 0) {
        const [a, b] = [stop(hop), stop(hop + 1)];

        ball(
          ctx,
          a.x + (b.x - a.x) * way,
          NAME_Y - 62 - 60 * way * (1 - way),
          8,
        );
      }

      board(ctx, 160, 202, 280, 178);
      MENU.forEach(({ id, text, box: [x, y, w, h] }) => {
        const lit = over()?._id === id;

        choice(ctx, text, x, y, w, h, lit && YELLOW, h > 32 ? 28 : 19);
        if (lit && h > 32) ball(ctx, x + 22, y + h / 2, 8);
      });

      board(ctx, 70, 530, 460, 52);
      key(ctx, 107, 536, 20, 17, 0);
      for (const [x, turn] of [
        [84, 3],
        [107, 2],
        [130, 1],
      ])
        key(ctx, x, 557, 20, 17, turn);
      write(ctx, "Move and aim", 162, 561, { size: 14.5 });
      key(ctx, 276, 544, 84, 22, "Space");
      write(ctx, "Hit", 370, 561, { size: 14.5 });
      write(ctx, "First to 3 games", 412, 561, { size: 13, color: YELLOW });
    },
  };
}

const screen = {
  1: (t, movie) => {
    const { app } = movie,
      main = t._parent;

    t.stop();
    app.on_mood("");
    app.on_say("");
    music(main, "title");
    t.focus = () => part_of(t, MENU[0].id);
    const page = title_page(() => movie.hovered);

    t.mcDemo.paint = page.paint;
    if (!app.settings.effects) return;
    const demo = create_demo(movie.game, app.settings);

    demo.step(); // so that the first picture has it, and not the menu on white
    scenery_of(t)._visible = false;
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

export const title = {
  id: 31,
  script: screen,
  buttons: Object.fromEntries(
    MENU.map(({ id, go }) => [
      id,
      {
        release: (t) => {
          t.go = go;
          t.nextFrame();
        },
      },
    ]),
  ),
};
