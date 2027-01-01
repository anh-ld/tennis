// Keeps a picture of what changes seldom, at the top left of the stage, w x h of its units.
// key says what it shows, and paint(ctx, world) paints it when that is new.
export function create_kept(w, h) {
  let canvas = null,
    shown = null;

  return (ctx, [scale, , , , x, y], key, paint) => {
    const [wide, high] = [w, h].map((v) => Math.ceil(v * scale)),
      now = `${wide} ${high} ${key}`;

    if (now !== shown) {
      shown = now;
      canvas ??= document.createElement("canvas");
      [canvas.width, canvas.height] = [wide, high]; // also wipes it
      paint(canvas.getContext("2d"), [scale, 0, 0, scale, 0, 0]);
    }

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(canvas, x, y);
  };
}
