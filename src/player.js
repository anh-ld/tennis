// A small Flash-like movie player: just the features this game's file uses.
// Clip properties and methods keep their Flash names (_x, gotoAndStop, ...) so the ported scripts read like the originals.
import { heading, lettering, write } from './boards.js';
import { new_career, today } from './career.js';
import { DEFAULTS } from './settings.js';

export const multiply = (a, b) => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];
function toLocal(m, [x, y]) {
  const det = m[0] * m[3] - m[1] * m[2];
  if (!det) return [NaN, NaN];
  const dx = x - m[4], dy = y - m[5];
  return [(m[3] * dx - m[2] * dy) / det, (m[0] * dy - m[1] * dx) / det];
}
const inside = ([x0, y0, x1, y1], [x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

// What is on each depth at a frame. `key` is the tag that placed it, so the same key means the same instance.
function displayList(sprite, frame) {
  sprite.lists ??= [];
  if (sprite.lists[frame]) return sprite.lists[frame];
  const list = new Map(frame > 1 ? displayList(sprite, frame - 1) : []);
  for (const op of sprite.frames[frame - 1]) {
    if (op.rm) list.delete(op.rm);
    else if (op.depth) list.set(op.depth, { m: [1, 0, 0, 1, 0, 0], alpha: 256, ...list.get(op.depth), ...op, ...(op.id && { key: op }) });
  }
  return (sprite.lists[frame] = new Map([...list].sort((a, b) => a[0] - b[0])));
}

// A colour map for a clip or shape and everything inside it (set it as `colour`). Each colour is worked out once.
// A fill the map gives null is not drawn.
export function recolour(map) {
  const done = new Map();
  return (color) => {
    if (!done.has(color)) done.set(color, map(color));
    return done.get(color);
  };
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
  state = 'up';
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
    this._lines = [];
  }

  get _x() { return this._m[4]; }
  set _x(v) { this._m[4] = v; this._scripted = true; }
  get _y() { return this._m[5]; }
  set _y(v) { this._m[5] = v; this._scripted = true; }
  // shortcut: scale setters assume an unrotated clip, revisit if a rotated clip is ever scripted
  set _xscale(v) { this._m[0] = v / 100; this._scripted = true; }
  set _yscale(v) { this._m[3] = v / 100; this._scripted = true; }
  // Flash stores alpha in 1/256 steps rounded toward zero. The ending's fades depend on it.
  get _alpha() { return (this._alpha256 * 100) / 256; }
  set _alpha(v) { this._alpha256 = Math.trunc((v * 256) / 100); this._scripted = true; }
  get _xmouse() { return toLocal(this._world(), this._movie.mouse)[0]; }

  stop() { this._playing = false; }
  gotoAndStop(frame) { this._goto(frame, false); }
  gotoAndPlay(frame) { this._goto(frame, true); }
  nextFrame() { this._goto(this._currentframe + 1, false); }

  lineStyle(width, color) { this._lines.push({ width, color, points: [] }); }
  moveTo(x, y) { this._lines.at(-1).points.push([x, y, true]); }
  lineTo(x, y) { this._lines.at(-1).points.push([x, y, false]); }

  _goto(frame, playing) {
    const target = typeof frame === 'string' ? this._sprite.labels[frame] : frame;
    this._playing = playing;
    if (target !== this._currentframe) this._enter(target);
  }

  _advance() {
    const count = this._sprite.frames.length;
    if (this._playing && count > 1) this._enter(this._currentframe === count ? 1 : this._currentframe + 1);
  }

  _enter(frame) {
    this._currentframe = frame;
    const list = displayList(this._sprite, frame);
    for (const [depth, child] of this._children) {
      if (list.get(depth)?.key !== child._place.key) this._removeChild(depth, child);
    }
    const script = this._movie.scripts[this._id]?.[frame];
    if (script) this._movie.queue.push([this, () => script(this, this._movie)]);
    for (const op of this._sprite.frames[frame - 1]) if (op.sound) this._movie.onSound(op.sound, op);
    for (const [depth, place] of list) {
      const child = this._children.get(depth);
      if (!child) this._addChild(depth, place);
      else if (!child._scripted) {
        child._m = [...place.m];
        child._alpha256 = place.alpha;
      }
    }
    // New children land at the end of the map, so put them back in drawing order.
    this._children = new Map([...this._children].sort((a, b) => a[0] - b[0]));
  }

  _addChild(depth, place) {
    const { game, clips } = this._movie;
    const child = place.id in game.sprites ? new Clip(this._movie, this, place)
      : place.id in game.buttons ? new Button(this, place) : new Node(this, place);
    this._children.set(depth, child);
    if (place.name) this[place.name] = child;
    const field = game.fields[place.id];
    if (field) this[field.v] ??= field.text;
    if (child instanceof Clip) {
      clips.push(child);
      child._enter(1);
    }
  }

  _removeChild(depth, child) {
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
  /**
   * scripts: { spriteId: { frame(clip, movie) } }, buttons: { buttonId: { release(clip, movie), rollOver(clip, movie) } }
   * pictures: { shapeId: draw(ctx, world) } draws a shape in code.
   * onSound(id, { loops, stop }) reports what the page has to play, onCrowd(kind, level) what the crowd does, onMood(name) which music made in code fits, onSay(text) what the umpire says, and onSettings() and onCareer() that the settings or the career have changed. date() gives the day.
   */
  constructor(game, rootId, { scripts = {}, buttons = {}, pictures, onSound = () => {}, onCrowd = () => {}, onMood = () => {}, onSay = () => {}, random = Math.random, settings = { ...DEFAULTS }, onSettings = () => {}, career = new_career(), onCareer = () => {}, date = today } = {}) {
    Object.assign(this, { game, scripts, buttons, onSound, onCrowd, onMood, onSay, random, settings, onSettings, career, onCareer, date });
    if (pictures) game.pictures = pictures;
    this.clips = [];
    this.queue = [];
    this.mouse = [-1, -1];
    this.hovered = null;
    this.pressed = null;
    this.root = new Clip(this, null, { id: rootId, m: [1, 0, 0, 1, 0, 0], alpha: 256 });
    this.clips.push(this.root);
    this.root._enter(1);
    this._flush();
  }

  // One 1/30 s frame, in Flash's order: newest clip first, each queueing its handler and then its frame scripts.
  step() {
    this.clips = this.clips.filter((clip) => !clip._removed);
    if (this.settings.smooth) {
      for (const clip of this.clips) for (const child of clip._children.values()) child._was = [...child._m];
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

  keyDown(code) { this._key('onKeyDown', code); }
  keyUp(code) { this._key('onKeyUp', code); }
  _key(handler, code) {
    for (const clip of [...this.clips]) if (!clip._removed) clip[handler]?.(code);
    this._flush();
  }

  mouseMove(x, y) {
    this.mouse = [x, y];
    this._hover();
  }
  mouseDown() {
    this._hover();
    this.pressed = this.hovered;
    if (this.pressed instanceof Button) {
      this.pressed.state = 'down';
      this._buttonSound(this.pressed, 'downSound');
    }
    this.pressed?.onPress?.();
    this._flush();
  }
  mouseUp() {
    const button = this.pressed;
    this.pressed = null;
    if (button instanceof Button && !button._removed && button === this.hovered) {
      button.state = 'over';
      this.buttons[button._id]?.release?.(button._parent, this);
      this._flush();
    } else if (button instanceof Button) button.state = 'up';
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
    const hit = this._pick(this.root);
    const target = this.pressed && hit !== this.pressed ? null : hit; // a held button keeps the mouse
    if (target === this.hovered) return;
    if (this.hovered instanceof Button) this.hovered.state = this.hovered === this.pressed ? 'over' : 'up';
    this.hovered = target;
    if (!(target instanceof Button)) return;
    target.state = target === this.pressed ? 'down' : 'over';
    if (target !== this.pressed) {
      this._buttonSound(target, 'overSound');
      this.buttons[target._id]?.rollOver?.(target._parent, this);
      this._flush();
    }
  }
  _buttonSound(button, key) {
    const sound = this.game.buttons[button._id][key];
    if (sound) this.onSound(sound, { loops: 1, stop: false });
  }

  // The topmost button, or clip with an onPress, under the mouse.
  _pick(clip) {
    for (const child of [...clip._children.values()].reverse()) {
      if (!child._visible) continue;
      if (child instanceof Button) {
        if (this.game.buttons[child._id].hit.some((r) => this._hitShape(r.id, multiply(child._world(), r.m)))) return child;
      } else if (child instanceof Clip) {
        if (child.onPress) {
          if ([...child._children.values()].some((c) => this._hitShape(c._id, c._world()))) return child;
        } else {
          const hit = this._pick(child);
          if (hit) return hit;
        }
      }
    }
    return null;
  }
  // shortcut: tests the shape's bounding box, because every clickable shape in this file is a (rounded) box
  _hitShape(id, world) {
    const shape = this.game.shapes[id];
    return !!shape && inside(shape.bounds, toLocal(world, this.mouse));
  }

  // The 600 x 600 stage starts at (x, y). The scenery goes on around it, to the edges of the canvas.
  // part below 1 draws clips that far on their way from the step before to this one.
  draw(ctx, scale, x = 0, y = 0, part = 1) {
    way = part;
    const base = [scale, 0, 0, scale, x, y];
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    drawClip(this.game, ctx, this.root, base, 1, as_drawn);
  }
}

let way = 1; // the part of the step being drawn
export const ENTER = 9; // steps a screen takes to come up from below. It works from the first one on.
const SCENERY = [16, 19]; // the backdrop and its net, which stay where they are
// How far below its place a screen still is. It goes a little too far and settles.
export function coming_up(entering, part = 1) {
  const left = Math.min(1, Math.max(0, (entering + 1 - part) / ENTER));
  return entering ? 640 * (2.3 * left ** 3 - 1.3 * left ** 2) : 0;
}
const JUMP = 60; // whatever moved further than this in one step was put there, so it does not glide
function gliding({ _m: to, _was: from }) {
  if (way === 1 || !from || Math.abs(to[4] - from[4]) + Math.abs(to[5] - from[5]) > JUMP) return to;
  const m = [...to];
  for (const i of [4, 5]) m[i] = from[i] + (to[i] - from[i]) * way;
  return m;
}

const TWIP = [0.05, 0, 0, 0.05, 0, 0];
const as_drawn = (color) => color;

function drawClip(game, ctx, clip, world, alpha, colour) {
  if (clip.instead) return clip.instead(ctx, world, way); // a script's own drawing in place of the clip's
  let maskEnd = 0;
  const below = clip.entering ? multiply(world, [1, 0, 0, 1, 0, coming_up(clip.entering, way)]) : world;
  for (const [depth, child] of clip._children) {
    if (maskEnd && depth > maskEnd) {
      ctx.restore();
      maskEnd = 0;
    }
    const m = multiply(SCENERY.includes(child._id) ? world : below, gliding(child));
    if (child._place.clip) {
      maskEnd = child._place.clip;
      ctx.save();
      ctx.setTransform(...multiply(m, TWIP));
      ctx.clip(shapePaths(game, child._id)[0].path, 'evenodd');
      continue;
    }
    if (!child._visible || child._alpha256 <= 0) continue;
    const a = (alpha * child._alpha256) / 256;
    const c = child.colour ?? colour;
    if (child instanceof Clip) drawClip(game, ctx, child, m, a, c);
    else if (child instanceof Button) {
      for (const r of game.buttons[child._id][child.state]) drawStill(game, ctx, r.id, multiply(m, r.m), a, c);
    } else if (child._id in game.fields) drawField(game, ctx, game.fields[child._id], String(clip[game.fields[child._id].v]), m, a, c);
    else drawStill(game, ctx, child._id, m, a, c);
  }
  if (maskEnd) ctx.restore();
  clip.paint?.(ctx, below, way); // a script's own drawing
  if (clip._lines.length) drawLines(ctx, clip._lines, below, alpha);
}

// A character with no state of its own: a shape, fixed text, or (in buttons) a one-frame sprite.
function drawStill(game, ctx, id, m, alpha, colour) {
  if (game.pictures?.[id]) game.pictures[id](ctx, m);
  else if (id in game.shapes) drawShape(ctx, shapePaths(game, id), m, alpha, colour);
  else if (id in game.texts) {
    const text = game.texts[id];
    ctx.setTransform(...multiply(m, text.m));
    ctx.globalAlpha = alpha;
    for (const g of text.glyphs) {
      ctx.textAlign = g.align ?? 'left';
      ctx.font = `${g.size}px f${g.font}`;
      ctx.fillStyle = colour(g.color);
      ctx.fillText(g.c, g.x, g.y);
    }
  } else for (const place of displayList(game.sprites[id], 1).values()) {
    drawStill(game, ctx, place.id, multiply(m, place.m), (alpha * place.alpha) / 256, colour);
  }
}

function shapePaths(game, id) {
  const shape = game.shapes[id];
  return (shape.ready ??= shape.paths.map((p) => {
    const path = new Path2D(p.d);
    if (!p.grad) return { ...p, path };
    // Draw in the gradient's own space, so its colours follow the original transform.
    const local = new Path2D();
    local.addPath(path, new DOMMatrix(p.grad.m).inverse().multiply(new DOMMatrix(TWIP)));
    return { ...p, path: local };
  }));
}

function drawShape(ctx, paths, m, alpha, colour) {
  for (const p of paths) {
    ctx.setTransform(...multiply(m, p.grad ? p.grad.m : TWIP));
    if (p.fill || p.grad) {
      const paint = p.grad ? gradient(ctx, p, colour) : colour(p.fill);
      if (paint) {
        ctx.globalAlpha = alpha * (p.fa ?? 1);
        ctx.fillStyle = paint;
        ctx.fill(p.path, 'evenodd');
      }
    }
    if (p.stroke) {
      ctx.globalAlpha = alpha * (p.sa ?? 1);
      ctx.strokeStyle = colour(p.stroke);
      ctx.lineWidth = p.w * 20;
      ctx.lineCap = ctx.lineJoin = 'round';
      ctx.stroke(p.path);
    }
  }
}

function gradient(ctx, p, colour) {
  const paints = (p.paints ??= new WeakMap());
  let paint = paints.get(colour);
  if (paint) return paint;
  // Flash gradients always span the same square, 819.2 px each way from the centre.
  paint = p.grad.type === 'radial' ? ctx.createRadialGradient(0, 0, 0, 0, 0, 819.2) : ctx.createLinearGradient(-819.2, 0, 819.2, 0);
  for (const [offset, color, opacity] of p.grad.stops) {
    paint.addColorStop(offset, colour(color) + Math.round(opacity * 255).toString(16).padStart(2, '0'));
  }
  paints.set(colour, paint);
  return paint;
}

function drawField(game, ctx, f, text, m, alpha, colour) {
  ctx.setTransform(...m);
  ctx.globalAlpha = alpha;
  ctx.font = `${f.size}px f${f.font}`;
  ctx.fillStyle = colour(f.color);
  ctx.textAlign = f.align;
  const x = { left: f.x0, right: f.x1, center: (f.x0 + f.x1) / 2 }[f.align];
  const y = f.y + game.fonts[f.font].ascent * f.size;
  if (f.logo === 'plain') heading(ctx, text, x, y, f.size, f.align);
  else if (f.logo) lettering(ctx, [{ c: text, x, y }], f.size, { align: f.align, kind: f.logo });
  else write(ctx, text, x, y, { size: f.size, color: colour(f.color), align: f.align, font: `f${f.font}` });
}

function drawLines(ctx, lines, m, alpha) {
  ctx.setTransform(...m);
  ctx.globalAlpha = alpha;
  ctx.lineCap = ctx.lineJoin = 'round';
  for (const { width, color, points } of lines) {
    ctx.lineWidth = width;
    ctx.strokeStyle = `#${color.toString(16).padStart(6, '0')}`;
    ctx.beginPath();
    for (const [x, y, move] of points) move ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    ctx.stroke();
  }
}
