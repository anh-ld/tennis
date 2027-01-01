// Keyboard menus: arrows move a ring, Space clicks. The ring acts as the mouse. Optional on a screen:
// screen.focus(): start clip
// turn(): changes with each new question
// screen.chooses(clip): ring is here; true = Space continues, no click
// screen.row(clip): landing clip when coming from above or below
// clip.cells: parts [x, y, w, h]. at(): current one. slides: moving picks
import { SPACE_KEY } from "../clips.js";
import { start } from "../ink.js";
import { DOWN, LEFT, RIGHT, SPACE, UP } from "../keys.js";
import { multiply } from "../movie.js";
import { NIGHT } from "../palette.js";

const WAYS = {
  [LEFT]: [0, -1],
  [RIGHT]: [0, 1],
  [UP]: [1, -1],
  [DOWN]: [1, 1],
}; // x or y, and direction

const around = (boxes) =>
  [0, 1, 2, 3].map((i) =>
    Math[i < 2 ? "min" : "max"](...boxes.map((box) => box[i])),
  );
const placed = ([x0, y0, x1, y1], m) => [
  m[4] + m[0] * x0,
  m[5] + m[3] * y0,
  m[4] + m[0] * x1,
  m[5] + m[3] * y1,
];

// point: mouse place or null (quiet: silent). press: click. pass: key.
export function create_menu_keys({ root, game }, { point, press, pass }) {
  let in_use = true; // keyboard used last, not mouse
  let ring = null; // { clip, cell }
  let asked = null,
    focus = null;
  const screen = () =>
    [...root._children.values()].find((child) => child.focus);

  const shape_of = (clip) => {
    const button = game.buttons[clip._id];

    if (button)
      return around(
        button.hit.map(({ id, m }) =>
          placed(game.shapes[id].bounds, multiply(clip._world(), m)),
        ),
      );

    return around(
      [...clip._children.values()]
        .filter(({ _id }) => game.shapes[_id])
        .map((child) => placed(game.shapes[child._id].bounds, child._world())),
    );
  };

  function box_of({ clip, cell }) {
    if (!clip.cells) return shape_of(clip);
    const [x, y, w, h] = clip.cells[cell];

    return placed([x, y, x + w, y + h], clip._world());
  }

  function targets(clip = root, found = []) {
    for (const child of clip._children.values()) {
      if (!child._visible) continue;
      if (child._id in game.buttons || child.onPress || child._id === SPACE_KEY)
        found.push(child);
      else if (child._children) targets(child, found);
    }

    return found;
  }

  function put(clip, cell = clip.at?.() ?? 0, quiet = false) {
    ring = { clip, cell };
    const [x0, y0, x1, y1] = box_of(ring);

    point([(x0 + x1) / 2, (y0 + y1) / 2], quiet);
  }

  function move(code) {
    const [axis, way] = WAYS[code],
      { clip, cell } = ring,
      other = 1 - axis;

    if (!axis && clip.cells) {
      if (!clip.cells[cell + way]) return;
      put(clip, cell + way);
      if (clip.slides) press();

      return;
    }

    const from = box_of(ring);

    // Nearest that way; sideways counts as further.
    const far = (to) => {
      const gap =
        way > 0 ? to[axis] - from[axis + 2] : from[axis] - to[axis + 2];
      const aside = Math.max(
        0,
        to[other] - from[other + 2],
        from[other] - to[other + 2],
      );
      const middle =
        Math.abs(to[other] + to[other + 2] - from[other] - from[other + 2]) / 2;

      return gap < -8 ? Infinity : gap + 3 * aside + 0.1 * middle;
    };

    const [best] = targets()
      .filter((it) => it !== clip)
      .map((it) => [it, far(shape_of(it))])
      .filter(([, d]) => d < Infinity)
      .sort(([, a], [, b]) => a - b);

    if (!best) return;
    put(axis && screen()?.row ? screen().row(best[0]) : best[0]);
    screen()?.chooses?.(ring.clip);
  }

  // Each screen or question has its own start.
  function update() {
    const asks = screen(),
      now = `${root._currentframe} ${asks?.turn?.()}`;

    if (asked === now) return;
    [asked, focus, ring] = [now, asks?.focus() ?? null, null];
    if (!in_use) return;
    if (focus) put(focus, undefined, true);
    else point(null, true);
  }

  return {
    update,
    mouse() {
      in_use = false;
      ring = null;
    },
    key(code) {
      in_use = true;
      const go_on = targets().find(({ _id }) => _id === SPACE_KEY);

      if (code === SPACE) {
        if (
          ring &&
          ring.clip !== go_on &&
          !(go_on && screen()?.chooses?.(ring.clip))
        )
          press();
        else if (ring || go_on || !focus) pass(code);
        else put(focus); // mouse was used: first show Space's target
      } else if (code in WAYS) {
        if (ring) move(code);
        else if (focus) put(focus);
        else if (go_on) {
          put(go_on);
          move(code);
        }
      }

      update();
    },
    paint(ctx, world) {
      if (
        !ring ||
        ring.clip._removed ||
        [...root._children.values()].some(({ entering }) => entering)
      )
        return;
      const [x0, y0, x1, y1] = box_of(ring);

      start(ctx, world);

      for (const [color, width] of [
        [NIGHT, 7],
        ["#ffffff", 3.5],
      ]) {
        Object.assign(ctx, { strokeStyle: color, lineWidth: width });
        ctx.beginPath();
        ctx.roundRect(x0 - 3, y0 - 3, x1 - x0 + 6, y1 - y0 + 6, 7);
        ctx.stroke();
      }
    },
  };
}
