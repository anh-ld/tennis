// What a match leaves on the court: ball marks and slides on clay, worn grass at the baselines. Drawing only.
import { burst } from "./stage.js";

const SCALE = 2,
  MARGIN = 100,
  STAGE = 600; // the marks are kept in a picture of the stage and a margin around it
const KEPT = 600; // marks waiting while nothing is drawn, as in tests and hidden tabs

export function create_marks(t, { surface }) {
  const { mcBall } = t;
  const clay = surface === "clay",
    grass = surface === "grass";
  // ran is how many steps in a row they have run, and dx and dy the last of them on the screen.
  const feet = [t.mcPlayer0, t.mcPlayer1].map((mc, i) => ({
    mc,
    cloud: t[`mcStep${i}`],
    x: 0,
    y: 0,
    dx: 0,
    dy: 0,
    ran: 0,
  }));
  let waiting = [];
  let picture = null;

  const add = (mark) => {
    if (waiting.length < KEPT) waiting.push(mark);
  };

  function follow(foot) {
    const { mc, cloud } = foot,
      { vx, vy, _x: x, _y: y } = mc;
    const dx = vx - foot.x,
      dy = vy - foot.y,
      moved = Math.abs(dx) + Math.abs(dy);

    if (clay && !moved && foot.ran > 5)
      add({ kind: "slide", x, y, dx: foot.dx * 2.2, dy: foot.dy * 2.2 });
    Object.assign(foot, {
      x: vx,
      y: vy,
      dx,
      dy: dy / 2,
      ran: moved && moved < 40 ? foot.ran + 1 : 0,
    });
    if (grass && foot.ran % 3 === 1) add({ kind: "wear", x, y });
    if (clay && foot.ran % 10 === 3) burst(cloud, mc, 70);
  }

  function stamp(ctx, { kind, x, y, dx, dy }) {
    ctx.save();
    ctx.translate(x, y);

    if (kind === "ball") {
      ctx.rotate(Math.atan2(dy, dx));

      for (const [color, at, long] of [
        ["#7a3410", 0, 3.4],
        ["#f0a878", 2.6, 1.2],
      ]) {
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(at, 0, long, 1.7, 0, 0, 7);
        ctx.fill();
      }
    } else if (kind === "slide") {
      ctx.globalAlpha = 0.3;
      Object.assign(ctx, {
        strokeStyle: "#8a3f16",
        lineWidth: 2.6,
        lineCap: "round",
      });

      for (const side of [-3, 3]) {
        ctx.beginPath();
        ctx.moveTo(side - dx, -dy);
        ctx.lineTo(side, 0);
        ctx.stroke();
      }
    } else {
      ctx.globalAlpha = 0.045;
      ctx.fillStyle = "#a07a3a";
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 6, 0, 0, 7);
      ctx.fill();
    }

    ctx.restore();
  }

  return {
    bounced() {
      if (clay && mcBall.bound === 1)
        add({
          kind: "ball",
          x: mcBall._x,
          y: mcBall._y,
          dx: mcBall.ax,
          dy: mcBall.ay / 2,
        });
    },
    moved() {
      if (clay || grass) feet.forEach(follow);
    },
    paint(ctx, world) {
      if (waiting.length) {
        if (!picture) {
          picture = document.createElement("canvas");
          picture.width = picture.height = (STAGE + 2 * MARGIN) * SCALE;
          picture
            .getContext("2d")
            .setTransform(SCALE, 0, 0, SCALE, MARGIN * SCALE, MARGIN * SCALE);
        }

        for (const mark of waiting) stamp(picture.getContext("2d"), mark);
        waiting = [];
      }

      if (!picture) return;
      ctx.setTransform(...world);
      ctx.globalAlpha = 1;
      ctx.drawImage(
        picture,
        -MARGIN,
        -MARGIN,
        STAGE + 2 * MARGIN,
        STAGE + 2 * MARGIN,
      );
    },
  };
}
