// Cached picture at the stage's top left, w x h units. paint(ctx, world) runs when key changes.
export function create_kept(w, h) {
  let canvas = null,
    shown = null;

  return (ctx, [scale, , , , x, y], key, paint) => {
    const [wide, high] = [w, h].map((v) => Math.ceil(v * scale)),
      now = `${wide} ${high} ${key}`;

    if (now !== shown) {
      shown = now;
      canvas ??= document.createElement("canvas");
      [canvas.width, canvas.height] = [wide, high]; // also wipes
      paint(canvas.getContext("2d"), [scale, 0, 0, scale, 0, 0]);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(canvas, x, y);
  };
}
