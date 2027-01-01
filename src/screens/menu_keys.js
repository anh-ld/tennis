// The menus with the keyboard: the arrows move a ring from one thing to click to the next, and Space clicks it. The ring takes the
// place of the mouse, so that a screen does not know the difference. A screen may tell more about its clips:
//   screen.focus() is the clip where the ring starts, and turn() changes when the screen asks something new
//   screen.chooses(clip) is told where the ring is, and says whether Space goes on from there instead of clicking
//   screen.row(clip) is where the ring lands when it comes to clip from above or below
//   clip.cells are the parts of a clip that is more than one thing, as [x, y, w, h], at() is the one in use, and slides says that
//   moving along them already picks one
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
}; // along x or y, and which way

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

// point, press and pass are what the movie does with a place of the mouse or null (quiet: without a sound), a click, and a key.
export function create_menu_keys({ root, game }, { point, press, pass }) {
  let in_use = true; // the keyboard was used last, and not the mouse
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

    // The nearest one that way. One further to the side counts as further off.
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

  // Another screen, or another question on the same one, has its own start.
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
        else put(focus); // the mouse was in use, so first show what Space would pick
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
