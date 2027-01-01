// Pictures that more than one screen shows, and what their scripts share.
import { turf_of } from "../courts.js";
import { write } from "../ink.js";
import { OPPONENTS } from "../settings.js";
import { BOUNCE } from "../sound/ids.js";
import { clamp } from "../util.js";

// The scenery is behind the board of every screen.
export const BACKDROP = 16;
const NET = 19;

export const part_of = (screen, id) =>
  [...screen._children.values()].find(({ _id }) => _id === id);
export const scenery_of = (screen) => part_of(screen, BACKDROP);

// The court of the scenery has a net of its own.
export const hide_net = (screen) => {
  part_of(screen, NET)._visible = false;
};

// Counts the steps a clip has been there.
export function ticks(clip) {
  let n = 0;

  clip.onEnterFrame = () => {
    n++;
  };

  return () => n;
}

// Tells the title's and the menus' music what to do: it is a clip of its own, and cue one of its labels.
export const music = (main, cue) => main.mcBGM.gotoAndStop(cue);
export const SETTLE = 10; // steps before a menu takes a click, so a double-click does not pick on the next screen too
export const UNLIT = () => "#5a5a00"; // the color of letters on the board that are not chosen
// On a page that is `age` steps old, whether what comes up at `turn` is there.
export const lit_up = (age, turn) => age >= 6 + turn;

export function podium(ctx, x, y, r, high, court) {
  const flat = r * 0.24;

  const top = (grow = 0) => {
    ctx.beginPath();
    ctx.ellipse(x, y, r + grow, flat + grow * 0.5, 0, 0, 7);
    ctx.fill();
  };

  ctx.fillStyle = "#0a103060";
  ctx.beginPath();
  ctx.ellipse(x + r * 0.16, y + high + 3, r * 1.08, flat * 1.1, 0, 0, 7);
  ctx.fill();
  const side = ctx.createLinearGradient(x - r, 0, x + r, 0);

  for (const [at, color] of [
    [0, "#8fa3d8"],
    [0.25, "#ffffff"],
    [0.6, "#b4c0e4"],
    [1, "#4a5a9a"],
  ])
    side.addColorStop(at, color);
  ctx.fillStyle = side;
  ctx.beginPath();
  ctx.ellipse(x, y + high, r, flat, 0, 0, Math.PI);
  ctx.lineTo(x - r, y);
  ctx.lineTo(x + r, y);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  top();
  const [light, dark] = turf_of(court);
  const floor = ctx.createRadialGradient(
    x - r * 0.3,
    y - flat * 0.3,
    0,
    x,
    y,
    r,
  );

  floor.addColorStop(0, light);
  floor.addColorStop(1, dark);
  ctx.fillStyle = floor;
  top(-3);
  ctx.fillStyle = "#0a103050";
  ctx.beginPath();
  ctx.ellipse(x + r * 0.26, y - flat * 0.1, r * 0.5, flat * 0.42, -0.12, 0, 7);
  ctx.fill();
}

// A cup of polished gold, or of dull blue until it is won.
// A band of light passes over it every so often if time, in steps, is given.
export function trophy(ctx, x, y, won, time) {
  const metal = (from, to) => {
    const paint = ctx.createLinearGradient(x + from, 0, x + to, 0);
    const tones = won
      ? [
          "#b8730a",
          "#ffd84a",
          "#fffbe0",
          "#ffcf3a",
          "#c98412",
          "#8a5206",
          "#e8a92c",
        ]
      : [
          "#4a5a9a",
          "#8d9dd6",
          "#ccd6f8",
          "#8696d2",
          "#5c6cae",
          "#3c4a88",
          "#7383c2",
        ];

    [0, 0.16, 0.28, 0.42, 0.68, 0.88, 1].forEach((at, i) =>
      paint.addColorStop(at, tones[i]),
    );

    return paint;
  };

  const shape = (paint, draw) => {
    ctx.fillStyle = paint;
    ctx.beginPath();
    draw();
    ctx.fill();
  };

  for (const side of [-1, 1]) {
    const at = side * 22;

    for (const [paint, wide] of [
      [won ? "#8a5206" : "#182058", 4.6],
      [metal(at - 11, at + 11), 3.4],
    ]) {
      Object.assign(ctx, { strokeStyle: paint, lineWidth: wide });
      ctx.beginPath();
      ctx.ellipse(x + at, y + 13, 9, 10.5, 0, 0, 7);
      ctx.stroke();
    }
  }

  const bowl = () => {
    ctx.moveTo(x - 22, y);
    ctx.lineTo(x + 22, y);
    ctx.bezierCurveTo(x + 21, y + 24, x + 13, y + 34, x + 3.5, y + 38);
    ctx.lineTo(x - 3.5, y + 38);
    ctx.bezierCurveTo(x - 13, y + 34, x - 21, y + 24, x - 22, y);
  };

  shape(metal(-22, 22), bowl);
  // Round at the bottom, so darker there.
  const under = ctx.createLinearGradient(0, y + 12, 0, y + 38);

  under.addColorStop(0, "#3a1a0000");
  under.addColorStop(1, won ? "#5a2a0099" : "#0a104099");
  shape(under, () => {
    ctx.moveTo(x - 21, y + 12);
    ctx.lineTo(x + 21, y + 12);
    ctx.bezierCurveTo(x + 18, y + 28, x + 12, y + 34, x + 3.5, y + 38);
    ctx.lineTo(x - 3.5, y + 38);
    ctx.bezierCurveTo(x - 12, y + 34, x - 18, y + 28, x - 21, y + 12);
  });
  shape(metal(-3.5, 3.5), () => ctx.rect(x - 3.5, y + 37, 7, 9));
  shape(metal(-6, 6), () => ctx.ellipse(x, y + 41, 6, 2.2, 0, 0, 7));
  shape(metal(-13, 13), () => {
    ctx.moveTo(x - 5, y + 45);
    ctx.lineTo(x + 5, y + 45);
    ctx.quadraticCurveTo(x + 8, y + 49, x + 14, y + 50);
    ctx.lineTo(x - 14, y + 50);
    ctx.quadraticCurveTo(x - 8, y + 49, x - 5, y + 45);
  });
  const wood = ctx.createLinearGradient(x - 16, 0, x + 16, 0);

  for (const [at, color] of won
    ? [
        [0, "#3a2012"],
        [0.3, "#9a6238"],
        [1, "#26130a"],
      ]
    : [
        [0, "#10184a"],
        [0.3, "#2f3d90"],
        [1, "#0c1240"],
      ])
    wood.addColorStop(at, color);
  shape(wood, () => ctx.roundRect(x - 16, y + 49.5, 32, 7, 1.6));
  write(ctx, "anh-ld", x, y + 54.7, {
    size: 4.6,
    align: "center",
    color: won ? "#ffd84a" : "#8d9dd6",
  }); // the maker's engraving
  shape(metal(-24, 24), () => ctx.ellipse(x, y, 24, 5, 0, 0, 7));
  shape(won ? "#7a4a06" : "#141c52", () =>
    ctx.ellipse(x, y - 0.3, 20.5, 3.4, 0, 0, 7),
  );
  if (!won) return;

  if (time !== undefined) {
    const at = x - 60 + ((time * 1.7) % 190);
    const band = ctx.createLinearGradient(at, y, at + 16, y + 8);

    [
      ["#ffffff00", 0],
      ["#ffffffd0", 0.5],
      ["#ffffff00", 1],
    ].forEach(([color, stop]) => band.addColorStop(stop, color));
    shape(band, bowl);
  }

  const star = time === undefined ? 1 : 0.75 + 0.45 * Math.sin(time / 9);

  shape("#ffffffe6", () => {
    for (let i = 0; i < 8; i++) {
      const r = i % 2 ? 1 : 5.5 * star,
        turn = (i * Math.PI) / 4;

      ctx.lineTo(x - 11 + r * Math.cos(turn), y + 9 + r * Math.sin(turn));
    }
  });
}

// The three strengths of the computer, on the settings screen and before a quick match.
const LEVEL_STEP = 106.7; // from one strength to the next

export function strength_picker(clip, app) {
  const { settings } = app;
  const show = () =>
    OPPONENTS.forEach((level, i) => {
      clip[`mcLevel${i}`].tint = level === settings.opponent ? null : UNLIT;
    });

  Object.assign(clip, {
    slides: true,
    at: () => OPPONENTS.indexOf(settings.opponent),
    cells: OPPONENTS.map((_, i) => [6 + i * LEVEL_STEP, 5, LEVEL_STEP - 2, 32]),
  });

  clip.onPress = () => {
    settings.opponent =
      OPPONENTS[
        clamp(
          Math.floor((clip._xmouse - 6) / LEVEL_STEP),
          0,
          OPPONENTS.length - 1,
        )
      ];
    show();
    app.on_settings();
    app.on_sound(BOUNCE, {});
  };

  show();
}
