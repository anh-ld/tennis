// The face of a figure, painted on a picture that src/figure/shapes3d.js lays on the front of its head.
import { dim, shaded } from "../color.js";
import { recent } from "../util.js";
import { FACES } from "./shapes3d.js";

// who is { key, hair, eyes, beard, woman, skin, face }, where face is as in src/figure/heads.js and key is the same only for the same face.
const faces = new Map();

export const face_of = (who, mood, shut, side) =>
  recent(faces, `${who.key},${mood},${shut},${side}`, FACES, () =>
    paint_face(who, mood, shut, side),
  );

// Eyes, brows, mouth and beard, painted on the front of the head.
function paint_face(
  { hair, eyes, beard, woman, skin, face },
  mood,
  shut,
  side,
) {
  const {
    eye: [wide, tall],
    gap,
    tilt,
    brow: [thick, high, rise, arch],
    mouth: [half, lips],
    freckles,
    mole,
    smile: up,
    lash: long,
    tint,
  } = face;
  const canvas = document.createElement("canvas");

  canvas.width = canvas.height = side;
  const ctx = canvas.getContext("2d");

  ctx.scale(side / 30, side / 30);
  ctx.translate(15, 15);
  Object.assign(ctx, { lineCap: "round", lineJoin: "round" });

  const line = (color, width, draw) => {
    Object.assign(ctx, { strokeStyle: color, lineWidth: width });
    ctx.beginPath();
    draw();
    ctx.stroke();
  };

  const oval = (color, x, y, rx, ry) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, 7);
    ctx.fill();
  };

  const soft = (color, alpha, x, y, r) => {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);

    glow.addColorStop(0, color + alpha);
    glow.addColorStop(1, color + "00");
    ctx.fillStyle = glow;
    ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  };

  // Shades of skin are redder than the skin itself, not only darker, which would look like dirt.
  const deep = (k) => shaded(skin, [k ** 0.7, k ** 1.35, k ** 1.2]),
    dark = deep(0.5);

  for (const side of [-1, 1])
    soft("#f0604c", woman ? "34" : "1c", side * 7, 4.4, 4.2);
  if (freckles)
    for (let i = 0; i < 16; i++)
      oval(
        `${deep(0.72)}b0`,
        (i % 2 ? 1 : -1) * (2.6 + ((i * 2.3) % 5)),
        2.9 + ((i * 1.7) % 2.6),
        0.3,
        0.26,
      );
  if (mole) oval("#3a1c14c0", ...mole, 0.34, 0.34);

  // A beard is one clean soft shape, and thin stubble only a tint.
  if (beard) {
    ctx.save();
    ctx.filter = `blur(${side * 0.011}px)`;
    ctx.fillStyle =
      dim(hair, 0.8) +
      Math.round(beard * 255)
        .toString(16)
        .padStart(2, "0");
    ctx.beginPath();
    ctx.moveTo(-16, -1);
    ctx.lineTo(-11.4, -1);
    ctx.bezierCurveTo(-10.8, 4.6, -8.6, 8.2, -5.4, 7.2);
    ctx.quadraticCurveTo(-3, 5.7, 0, 6.1);
    ctx.quadraticCurveTo(3, 5.7, 5.4, 7.2);
    ctx.bezierCurveTo(8.6, 8.2, 10.8, 4.6, 11.4, -1);
    ctx.lineTo(16, -1);
    ctx.lineTo(16, 16);
    ctx.lineTo(-16, 16);
    ctx.fill();
    ctx.restore();
  }

  const lash = dim(hair, 0.3),
    narrow = mood === "effort" ? 0.72 : mood === "happy" ? 0.85 : 1;

  for (const side of [-1, 1]) {
    const x = side * gap,
      y = 0.2,
      w = wide * 1.12,
      h = tall * 1.45 * narrow,
      lean = tilt * 0.8;
    const corner_in = [x - side * w, y + 0.25 + lean * 0.4],
      corner_out = [x + side * w, y - lean];

    const upper = () => {
      ctx.moveTo(...corner_in);
      ctx.bezierCurveTo(
        x - side * w * 0.72,
        y - h * 1.3,
        x + side * w * 0.55,
        y - h * 1.4 - lean * 0.5,
        ...corner_out,
      );
    };

    if (shut)
      line(lash, 0.6, () => {
        ctx.moveTo(...corner_in);
        ctx.quadraticCurveTo(x, y + h * 0.9, ...corner_out);
      });
    else {
      ctx.save();
      ctx.beginPath();
      upper();
      ctx.bezierCurveTo(
        x + side * w * 0.7,
        y + h * 1.05,
        x - side * w * 0.6,
        y + h * 1.15,
        ...corner_in,
      );
      ctx.clip();
      const iris = 1.62;

      oval("#fbf8f4", x, y, 5, 5);
      oval(dim(eyes, 0.5), x, y - 0.1, iris, iris);
      oval(eyes, x, y + 0.15, iris * 0.82, iris * 0.8);
      oval("#0b0a12", x, y - 0.1, iris * 0.5, iris * 0.5);
      oval("#ffffff", x - 0.55, y - 0.65, 0.46, 0.46);
      ctx.fillStyle = "#20183030"; // the shade of the lid
      ctx.fillRect(x - 5, y - 5, 10, 5 - h * 0.6);
      ctx.restore();
      line(lash, woman ? 0.45 + long * 0.27 : 0.5, upper);

      if (woman && long) {
        // Lashes: one small wing.
        ctx.fillStyle = lash;
        ctx.beginPath();
        ctx.moveTo(corner_out[0] - side * 0.9, corner_out[1] - 0.75);
        ctx.quadraticCurveTo(
          corner_out[0] + side * 0.3,
          corner_out[1] - 0.5,
          corner_out[0] + side * 1.05 * long,
          corner_out[1] - 1.05 * long,
        );
        ctx.quadraticCurveTo(
          corner_out[0] + side * 0.6,
          corner_out[1] + 0.15,
          corner_out[0] - side * 0.2,
          corner_out[1] + 0.25,
        );
        ctx.fill();
      }
    }

    // Round brows, thinner at their outer end.
    const top =
        y -
        high -
        0.75 +
        (mood === "effort" ? 0.6 : mood === "happy" ? -0.4 : 0),
      sad = mood === "sad" ? 0.9 : 0,
      cross = mood === "effort" ? 0.6 : 0;
    const from = [x - side * w * 0.85, top + rise * 0.5 - sad + cross],
      over = [x + side * 0.6, top - arch - rise * 0.6],
      to = [x + side * w * 1.25, top - rise * 0.6 + 0.4 + sad * 0.6];

    for (let i = 0; i <= 14; i++) {
      const t = i / 14,
        at = (k) =>
          (1 - t) ** 2 * from[k] + 2 * t * (1 - t) * over[k] + t * t * to[k];

      oval(dim(hair, 0.72), at(0), at(1), 0.5, thick * (0.52 - 0.3 * t * t));
    }
  }

  const lip = shaded(skin, tint ?? [0.84, 0.66, 0.64]),
    y = 8.3;

  if (mood === "happy") {
    const wide_open = half * 1.12;

    ctx.beginPath();
    ctx.moveTo(-wide_open, y - 1);
    ctx.quadraticCurveTo(0, y - 0.1, wide_open, y - 1);
    ctx.bezierCurveTo(
      wide_open * 0.8,
      y + 2.8,
      -wide_open * 0.8,
      y + 2.8,
      -wide_open,
      y - 1,
    );
    ctx.save();
    ctx.clip();
    oval("#6d1a26", 0, y + 1, 6, 5);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-6, y - 1.4, 12, 2.1);
    oval("#e2706c", 0, y + 2.4, 2, 1);
    ctx.restore();
    if (woman)
      line(lip, 0.3 + lips * 0.3, () => {
        ctx.moveTo(-wide_open, y - 1);
        ctx.quadraticCurveTo(0, y - 0.1, wide_open, y - 1);
        ctx.bezierCurveTo(
          wide_open * 0.8,
          y + 2.8,
          -wide_open * 0.8,
          y + 2.8,
          -wide_open,
          y - 1,
        );
      });
  } else if (mood === "sad")
    line(dark, 0.7, () => {
      ctx.moveTo(-half * 0.8, y + 0.9);
      ctx.quadraticCurveTo(0, y - 0.5, half * 0.8, y + 0.9);
    });
  else if (mood === "effort") {
    ctx.fillStyle = "#ffffff"; // clenched teeth
    ctx.beginPath();
    ctx.roundRect(-half * 0.75, y - 0.7, half * 1.5, 1.6, 0.7);
    ctx.fill();
    line(dark, 0.45, () =>
      ctx.roundRect(-half * 0.75, y - 0.7, half * 1.5, 1.6, 0.7),
    );
  } else {
    // The lips lie on both sides of the line between them.
    const smile = (drop) =>
      ctx.quadraticCurveTo(0, y + up + drop, half * 0.82, y - up * 0.55);

    if (woman || lips > 0.9) {
      ctx.fillStyle = lip;
      ctx.beginPath();
      ctx.moveTo(-half * 0.82, y - up * 0.55);
      ctx.bezierCurveTo(
        -half * 0.3,
        y - lips * 0.8,
        -half * 0.12,
        y - lips * 0.75,
        0,
        y - lips * 0.4,
      );
      ctx.bezierCurveTo(
        half * 0.12,
        y - lips * 0.75,
        half * 0.3,
        y - lips * 0.8,
        half * 0.82,
        y - up * 0.55,
      );
      ctx.quadraticCurveTo(0, y + up + lips * 2.1, -half * 0.82, y - up * 0.55);
      ctx.fill();
    }

    line(dark, 0.46, () => {
      ctx.moveTo(-half * 0.82, y - up * 0.55);
      smile(0.1);
    });
  }

  return canvas;
}
