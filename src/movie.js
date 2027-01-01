// A small Flash-like movie player: just the features this game's file uses.
// Clip properties and methods keep their Flash names (_x, gotoAndStop, ...) so the ported scripts read like the originals.
import { navy } from "./grain.js";
import { heading, lettering, write } from "./ink.js";
import { clamp } from "./util.js";

export const multiply = (a, b) => [
  a[0] * b[0] + a[2] * b[1],
  a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3],
  a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4],
  a[1] * b[4] + a[3] * b[5] + a[5],
];

function to_local(m, [x, y]) {
  const det = m[0] * m[3] - m[1] * m[2];

  if (!det) return [NaN, NaN];
  const dx = x - m[4],
    dy = y - m[5];

  return [(m[3] * dx - m[2] * dy) / det, (m[0] * dy - m[1] * dx) / det];
}

const inside = ([x0, y0, x1, y1], [x, y]) =>
  x >= x0 && x <= x1 && y >= y0 && y <= y1;

// What is on each depth at a frame. `key` is the tag that placed it, so the same key means the same instance.
function display_list(sprite, frame) {
  sprite.lists ??= [];
  if (sprite.lists[frame]) return sprite.lists[frame];
  const list = new Map(frame > 1 ? display_list(sprite, frame - 1) : []);

  for (const op of sprite.frames[frame - 1]) {
    if (op.rm) list.delete(op.rm);
    else if (op.depth)
      list.set(op.depth, {
        m: [1, 0, 0, 1, 0, 0],
        alpha: 256,
        ...list.get(op.depth),
        ...op,
        ...(op.id && { key: op }),
      });
  }

  return (sprite.lists[frame] = new Map([...list].sort((a, b) => a[0] - b[0])));
}

class Node {
  constructor(parent, place) {
    this._parent = parent;
    this._id = place.id;
    this._place = place;
    this._m = [...place.m];
    this._alpha256 = place.alpha;
    this._visible = true;
    this._removed = false;
    this.tint = null; // a function from color to color for all that is inside. A fill it gives null is not drawn
    this.still = false; // stays in place while its screen is entering
  }
  _world() {
    return this._parent ? multiply(this._parent._world(), this._m) : this._m;
  }
  _remove() {
    this._removed = true;
    this.onUnload?.();
  }
}

class Button extends Node {
  state = "up";
}

class Clip extends Node {
  constructor(movie, parent, place) {
    super(parent, place);
    this._movie = movie;
    this._sprite = movie.game.sprites[place.id];
    this._children = new Map();
    this._currentframe = 0;
    this._playing = true;
    this._scripted = false; // once a script moves a clip, its timeline no longer does
  }

  get _x() {
    return this._m[4];
  }
  set _x(v) {
    this._m[4] = v;
    this._scripted = true;
  }
  get _y() {
    return this._m[5];
  }
  set _y(v) {
    this._m[5] = v;
    this._scripted = true;
  }
  // shortcut: scale setters assume an unrotated clip, revisit if a rotated clip is ever scripted
  set _xscale(v) {
    this._m[0] = v / 100;
    this._scripted = true;
  }
  set _yscale(v) {
    this._m[3] = v / 100;
    this._scripted = true;
  }
  // Flash stores alpha in 1/256 steps rounded toward zero. The ending's fades depend on it.
  get _alpha() {
    return (this._alpha256 * 100) / 256;
  }
  set _alpha(v) {
    this._alpha256 = Math.trunc((v * 256) / 100);
    this._scripted = true;
  }
  get _xmouse() {
    return to_local(this._world(), this._movie.mouse)[0];
  }

  stop() {
    this._playing = false;
  }
  gotoAndStop(frame) {
    this._goto(frame, false);
  }
  gotoAndPlay(frame) {
    this._goto(frame, true);
  }
  nextFrame() {
    this._goto(this._currentframe + 1, false);
  }

  _goto(frame, playing) {
    const target =
      typeof frame === "string" ? this._sprite.labels[frame] : frame;

    this._playing = playing;
    if (target !== this._currentframe) this._enter(target);
  }

  _advance() {
    const count = this._sprite.frames.length;

    if (this._playing && count > 1)
      this._enter(this._currentframe === count ? 1 : this._currentframe + 1);
  }

  _enter(frame) {
    this._currentframe = frame;
    const list = display_list(this._sprite, frame);

    for (const [depth, child] of this._children) {
      if (list.get(depth)?.key !== child._place.key)
        this._remove_child(depth, child);
    }

    const script = this._movie.scripts[this._id]?.[frame];

    if (script) this._movie.queue.push([this, () => script(this, this._movie)]);
    for (const op of this._sprite.frames[frame - 1])
      if (op.sound) this._movie.app.on_sound(op.sound, op);

    for (const [depth, place] of list) {
      const child = this._children.get(depth);

      if (!child) this._add_child(depth, place);
      else if (!child._scripted) {
        child._m = [...place.m];
        child._alpha256 = place.alpha;
      }
    }

    // New children land at the end of the map, so put them back in drawing order.
    this._children = new Map([...this._children].sort((a, b) => a[0] - b[0]));
  }

  _add_child(depth, place) {
    const { game, clips } = this._movie;
    const child =
      place.id in game.sprites
        ? new Clip(this._movie, this, place)
        : place.id in game.buttons
          ? new Button(this, place)
          : new Node(this, place);

    this._children.set(depth, child);
    if (place.name) this[place.name] = child;
    const field = game.fields[place.id];

    if (field) this[field.v] ??= field.text;

    if (child instanceof Clip) {
      clips.push(child);
      child._enter(1);
    }
  }

  _remove_child(depth, child) {
    this._children.delete(depth);
    if (child._place.name) delete this[child._place.name];
    child._remove();
  }
  _remove() {
    super._remove();
    for (const child of this._children.values()) child._remove();
  }
}

export class Movie {
  // scripts: { spriteId: { frame(clip, movie) } }
  // buttons: { buttonId: { release(clip, movie), rollOver(clip, movie) } }, where clip is the one the button is in
  // pictures: { shapeId: draw(ctx, world, game) } draws a shape in code
  // app is for the scripts. The movie itself needs its on_sound(id, { loops, stop }), and settings.smooth to draw between steps.
  constructor(
    game,
    root_id,
    { scripts = {}, buttons = {}, pictures = {}, app },
  ) {
    Object.assign(this, { game, scripts, buttons, pictures, app });
    this.clips = [];
    this.queue = [];
    this.mouse = null; // until it moves
    this.hovered = null;
    this.pressed = null;
    this.quiet = false;
    this.root = new Clip(this, null, {
      id: root_id,
      m: [1, 0, 0, 1, 0, 0],
      alpha: 256,
    });
    this.clips.push(this.root);
    this.root._enter(1);
    this._flush();
  }

  // One 1/30 s frame, in Flash's order: newest clip first, each queueing its handler and then its frame scripts.
  step() {
    this.clips = this.clips.filter((clip) => !clip._removed);

    if (this.app.settings.smooth) {
      for (const clip of this.clips)
        for (const child of clip._children.values()) child._was = [...child._m];
    }

    for (const clip of this.clips) if (clip.entering) clip.entering--;

    for (const clip of this.clips.toReversed()) {
      if (clip._removed) continue;
      this.queue.push([clip, () => clip.onEnterFrame?.()]);
      clip._advance();
    }

    this._flush();
    this._hover();
  }

  key_down(code) {
    this._key("onKeyDown", code);
  }
  key_up(code) {
    this._key("onKeyUp", code);
  }
  _key(handler, code) {
    for (const clip of [...this.clips])
      if (!clip._removed) clip[handler]?.(code);
    this._flush();
  }

  mouse_move(x, y) {
    this.point([x, y]);
  }
  // place is null for nowhere, and quiet keeps the buttons silent.
  point(place, quiet = false) {
    this.quiet = quiet;
    this.mouse = place;
    this._hover();
    this.quiet = false;
  }
  mouse_down() {
    this._hover();
    this.pressed = this.hovered;

    if (this.pressed instanceof Button) {
      this.pressed.state = "down";
      this._button_sound(this.pressed, "downSound");
    }

    this.pressed?.onPress?.();
    this._flush();
  }
  mouse_up() {
    const button = this.pressed;

    this.pressed = null;
    if (
      button instanceof Button &&
      !button._removed &&
      button === this.hovered
    ) {
      button.state = "over";
      this.buttons[button._id]?.release?.(button._parent, this);
      this._flush();
    } else if (button instanceof Button) button.state = "up";
    this._hover();
  }

  // For a button of the page. The frame scripts it sets off must run before the next step, or the movie plays past them.
  act(run) {
    run();
    this._flush();
  }

  _flush() {
    while (this.queue.length) {
      const [clip, run] = this.queue.shift();

      if (!clip._removed) run();
    }
  }

  _hover() {
    if (this.hovered?._removed) this.hovered = null;
    if (this.pressed?._removed) this.pressed = null;
    const hit = this.mouse && this._pick(this.root);
    const target = this.pressed && hit !== this.pressed ? null : hit; // a held button keeps the mouse

    if (target === this.hovered) return;
    if (this.hovered instanceof Button)
      this.hovered.state = this.hovered === this.pressed ? "over" : "up";
    this.hovered = target;
    if (!(target instanceof Button)) return;
    target.state = target === this.pressed ? "down" : "over";

    if (target !== this.pressed) {
      this._button_sound(target, "overSound");
      this.buttons[target._id]?.rollOver?.(target._parent, this);
      this._flush();
    }
  }
  _button_sound(button, key) {
    const sound = this.game.buttons[button._id][key];

    if (sound && !this.quiet) this.app.on_sound(sound, {});
  }

  // The topmost button, or clip with an onPress, under the mouse.
  _pick(clip) {
    for (const child of [...clip._children.values()].reverse()) {
      if (!child._visible) continue;

      if (child instanceof Button) {
        if (
          this.game.buttons[child._id].hit.some((r) =>
            this._hit_shape(r.id, multiply(child._world(), r.m)),
          )
        )
          return child;
      } else if (child instanceof Clip) {
        if (child.onPress) {
          if (
            [...child._children.values()].some((c) =>
              this._hit_shape(c._id, c._world()),
            )
          )
            return child;
        } else {
          const hit = this._pick(child);

          if (hit) return hit;
        }
      }
    }

    return null;
  }
  // shortcut: tests the shape's bounding box, because every clickable shape in this file is a (rounded) box
  _hit_shape(id, world) {
    const shape = this.game.shapes[id];

    return !!shape && inside(shape.bounds, to_local(world, this.mouse));
  }

  // The 600 x 600 stage starts at (x, y). The scenery goes on around it, to the edges of the canvas.
  // part below 1 draws clips that far on their way from the step before to this one.
  draw(ctx, scale, x = 0, y = 0, part = 1) {
    const base = [scale, 0, 0, scale, x, y];

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    draw_clip(
      { game: this.game, pictures: this.pictures, ctx, part },
      this.root,
      base,
      1,
      as_drawn,
    );
  }
}

export const ENTER = 9; // steps a screen takes to come up from below. It works from the first one on.

// How far below its place a screen still is. It goes a little too far and settles.
function coming_up(entering, part) {
  const left = clamp((entering + 1 - part) / ENTER, 0, 1);

  return 640 * (2.3 * left ** 3 - 1.3 * left ** 2);
}

const JUMP = 60; // whatever moved further than this in one step was put there, so it does not glide

export function gliding({ _m: to, _was: from }, part) {
  if (
    part === 1 ||
    !from ||
    Math.abs(to[4] - from[4]) + Math.abs(to[5] - from[5]) > JUMP
  )
    return to;
  const m = [...to];

  for (const i of [4, 5]) m[i] = from[i] + (to[i] - from[i]) * part;

  return m;
}

const TWIP = [0.05, 0, 0, 0.05, 0, 0];
const as_drawn = (color) => color;

function draw_clip(view, clip, world, alpha, tint) {
  const { game, ctx, part } = view;

  if (clip.instead) return clip.instead(ctx, world, part);
  let mask_end = 0;
  const below = clip.entering
    ? multiply(world, [1, 0, 0, 1, 0, coming_up(clip.entering, part)])
    : world;

  for (const [depth, child] of clip._children) {
    if (mask_end && depth > mask_end) {
      ctx.restore();
      mask_end = 0;
    }

    const m = multiply(child.still ? world : below, gliding(child, part));

    if (child._place.clip) {
      mask_end = child._place.clip;
      ctx.save();
      ctx.setTransform(...multiply(m, TWIP));
      ctx.clip(shape_paths(game, child._id)[0].path, "evenodd");
      continue;
    }

    if (!child._visible || child._alpha256 <= 0) continue;
    const a = (alpha * child._alpha256) / 256;
    const c = child.tint ?? tint;

    if (child.keep) draw_kept(view, child, m, a, c);
    else if (child instanceof Clip) draw_clip(view, child, m, a, c);
    else if (child instanceof Button) {
      for (const r of game.buttons[child._id][child.state])
        draw_still(view, r.id, multiply(m, r.m), a, c);
    } else if (child._id in game.fields)
      draw_field(
        view,
        game.fields[child._id],
        String(clip[game.fields[child._id].v]),
        m,
        a,
        c,
      );
    else draw_still(view, child._id, m, a, c);
  }

  if (mask_end) ctx.restore();
  clip.paint?.(ctx, below, part);
}

// A clip that never changes but for its place. It is painted once, as a picture of the part `keep` of it: [left, top, right, bottom].
function draw_kept(view, clip, m, alpha, tint) {
  const [x0, y0, x1, y1] = clip.keep,
    [across, , , down] = m,
    [left, top] = [m[4] + x0 * across, m[5] + y0 * down];
  const key = `${across} ${down}`;

  if (clip.kept?.key !== key) {
    const canvas = clip.kept?.canvas ?? document.createElement("canvas");

    [canvas.width, canvas.height] = [
      Math.ceil((x1 - x0) * across) + 1,
      Math.ceil((y1 - y0) * down) + 1,
    ]; // also wipes it
    const [dx, dy] = [left - Math.floor(left), top - Math.floor(top)]; // it stays sharp on whole pixels

    draw_clip(
      { ...view, ctx: canvas.getContext("2d") },
      clip,
      [across, 0, 0, down, dx - x0 * across, dy - y0 * down],
      1,
      tint,
    );
    clip.kept = { key, canvas, dx, dy };
  }

  const { canvas, dx, dy } = clip.kept;

  view.ctx.setTransform(1, 0, 0, 1, 0, 0);
  view.ctx.globalAlpha = alpha;
  view.ctx.drawImage(canvas, Math.round(left - dx), Math.round(top - dy));
}

// A character with no state of its own: a shape, fixed text, or (in buttons) a one-frame sprite.
function draw_still(view, id, m, alpha, tint) {
  const { game, ctx, pictures } = view;

  if (pictures[id]) pictures[id](ctx, m, game);
  else if (id in game.shapes)
    draw_shape(ctx, shape_paths(game, id), m, alpha, tint);
  else if (id in game.texts) {
    const text = game.texts[id];

    ctx.setTransform(...multiply(m, text.m));
    ctx.globalAlpha = alpha;

    for (const g of text.glyphs) {
      ctx.textAlign = g.align ?? "left";
      ctx.font = `${g.size}px f${g.font}`;
      ctx.fillStyle = tint(g.color);
      ctx.fillText(g.c, g.x, g.y);
    }
  } else
    for (const place of display_list(game.sprites[id], 1).values()) {
      draw_still(
        view,
        place.id,
        multiply(m, place.m),
        (alpha * place.alpha) / 256,
        tint,
      );
    }
}

function shape_paths(game, id) {
  const shape = game.shapes[id];

  return (shape.ready ??= shape.paths.map((p) => {
    const path = new Path2D(p.d);

    if (!p.grad) return { ...p, path };
    // Draw in the gradient's own space, so its colors follow the original transform.
    const local = new Path2D();

    local.addPath(
      path,
      new DOMMatrix(p.grad.m).inverse().multiply(new DOMMatrix(TWIP)),
    );

    return { ...p, path: local };
  }));
}

function draw_shape(ctx, paths, m, alpha, tint) {
  for (const p of paths) {
    ctx.setTransform(...multiply(m, p.grad ? p.grad.m : TWIP));

    if (p.fill || p.grad) {
      const paint = p.grad
        ? gradient(ctx, p, tint)
        : p.fill === "navy"
          ? navy(ctx, 20)
          : tint(p.fill); // paths count in twentieths

      if (paint) {
        ctx.globalAlpha = alpha * (p.fa ?? 1);
        ctx.fillStyle = paint;
        ctx.fill(p.path, "evenodd");
      }
    }

    if (p.stroke) {
      ctx.globalAlpha = alpha * (p.sa ?? 1);
      ctx.strokeStyle = tint(p.stroke);
      ctx.lineWidth = p.w * 20;
      ctx.lineCap = "round";
      ctx.lineJoin = p.join ?? "round";
      ctx.stroke(p.path);
    }
  }
}

// Paints a clip's shape at once, for scripts that keep a picture of it.
export const paint_shape = (game, id, ctx, m, tint) =>
  draw_shape(ctx, shape_paths(game, id), m, 1, tint);

function gradient(ctx, p, tint) {
  const paints = (p.paints ??= new WeakMap());
  let paint = paints.get(tint);

  if (paint) return paint;
  // Flash gradients always span the same square, 819.2 px each way from the centre.
  paint =
    p.grad.type === "radial"
      ? ctx.createRadialGradient(0, 0, 0, 0, 0, 819.2)
      : ctx.createLinearGradient(-819.2, 0, 819.2, 0);

  for (const [offset, color, opacity] of p.grad.stops) {
    paint.addColorStop(
      offset,
      tint(color) +
        Math.round(opacity * 255)
          .toString(16)
          .padStart(2, "0"),
    );
  }

  paints.set(tint, paint);

  return paint;
}

function draw_field({ game, ctx }, f, text, m, alpha, tint) {
  ctx.setTransform(...m);
  ctx.globalAlpha = alpha;
  const x = { left: f.x0, right: f.x1, center: (f.x0 + f.x1) / 2 }[f.align];
  const y = f.y + game.fonts[f.font].ascent * f.size;

  if (f.logo === "plain") heading(ctx, text, x, y, f.size, f.align);
  else if (f.logo)
    lettering(ctx, [{ c: text, x, y }], f.size, {
      align: f.align,
      kind: f.logo,
    });
  else
    write(ctx, text, x, y, {
      size: f.size,
      color: tint(f.color),
      align: f.align,
      font: `f${f.font}`,
    });
}
