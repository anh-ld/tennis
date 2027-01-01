// The ball and its shadow, drawn over those of the original.

export const BALL_UP = 3.6; // from the ground to the middle of a ball that lies on it

const ball_grads = new WeakMap(),
  shadow_grads = new WeakMap();

// A felt ball with a seam that turns as it flies. It covers the original's drawing exactly.
export function paint_ball(ctx, world, turn) {
  ctx.save();
  ctx.setTransform(...world);
  ctx.translate(0, -BALL_UP);
  ctx.globalAlpha = 1;
  let felt = ball_grads.get(ctx);

  if (!felt) {
    felt = ctx.createRadialGradient(-1.5, -1.8, 0.2, -0.4, -0.5, 4.8);
    felt.addColorStop(0, "#f4ffd2");
    felt.addColorStop(0.35, "#ccff8a");
    felt.addColorStop(0.75, "#93d24e");
    felt.addColorStop(1, "#4d8424");
    ball_grads.set(ctx, felt);
  }

  ctx.fillStyle = felt;
  ctx.beginPath();
  ctx.arc(0, 0, 4.1, 0, 7);
  ctx.fill();
  ctx.clip();
  ctx.rotate(turn);
  Object.assign(ctx, { strokeStyle: "#ffffffd0", lineWidth: 0.7 });

  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(side * 4.6, 0, 3.4, 0, 7);
    ctx.stroke();
  }

  ctx.restore();
}

// height is from 0 on the ground. The shadow stays right under the ball, and is smaller and paler the higher it is.
export function paint_ball_shadow(ctx, world, height) {
  const far = Math.min(1, Math.max(0, height) / 120);
  const size = 6.2 - 1.6 * far;

  ctx.setTransform(...world);
  ctx.scale(size, size * 0.6);
  let dark = shadow_grads.get(ctx);

  if (!dark) {
    dark = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    dark.addColorStop(0, "#050818ff");
    dark.addColorStop(0.6, "#050818ff");
    dark.addColorStop(1, "#05081800");
    shadow_grads.set(ctx, dark);
  }

  ctx.globalAlpha = (230 - 70 * far) / 255;
  ctx.fillStyle = dark;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.globalAlpha = 1;
}
