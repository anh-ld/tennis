// Stands in for the browser's canvas and graphics card until the tests of a file are over. It draws nothing, but takes no number
// that is not finite, no empty picture and no figure without a size.
import assert from "node:assert/strict";
import { after } from "node:test";

// The game keeps one graphics card for all the files of a test run, so they share its count.
const count = { sizes: {}, figures: 0, faces: 0 };

// page is a window to draw on, texts what was written, made every canvas the game made, and count the figures drawn and the faces
// kept on the graphics card.
export function fake_canvas() {
  const texts = [],
    made = [];

  const finite = (name, args) => {
    const odd = args
      .flat()
      .some(
        (v) =>
          (v === undefined && !name.endsWith("Text")) ||
          Number.isNaN(v) ||
          Math.abs(v) === Infinity,
      );

    if (odd) assert.fail(`${name}(${args})`); // written only when needed, as a shape has thousands of numbers
  };

  const make_gl = (it, kind) => {
    const gl = new Proxy(
      { canvas: it },
      {
        get: (own, name) =>
          name === "canvas"
            ? own.canvas
            : /^[A-Z_\d]+$/.test(name)
              ? name
              : (...args) => {
                  if (
                    name.startsWith("uniform") ||
                    name === "bufferData" ||
                    name === "bufferSubData"
                  )
                    finite(
                      name,
                      args.map((v) => (ArrayBuffer.isView(v) ? [...v] : v)),
                    );
                  if (name === "getExtension") return gl;
                  if (name === "createTexture" && kind === "webgl2")
                    count.faces++; // the ground of a replay has a card of its own
                  if (name === "deleteTexture") count.faces--;

                  if (args[0] === "view") {
                    count.figures++;
                    assert.ok(
                      args[1] > 0 && args[2] > 0,
                      `a figure of size ${args}`,
                    );
                  }

                  return name === "getUniformLocation"
                    ? args[1]
                    : name === "getShaderParameter" ||
                        name === "getProgramParameter"
                      ? true
                      : name === "isContextLost"
                        ? false
                        : {};
                },
      },
    );

    return gl;
  };

  function canvas(width = 300, height = 150) {
    const it = { width, height, addEventListener() {} };
    let m = [1, 0, 0, 1, 0, 0],
      gl = null;
    const special = {
      canvas: it,
      fillText: (text) => {
        texts.push(text);
      },
      measureText: (text) => ({ width: 8 * String(text).length }),
      getTransform: () => ({
        a: m[0],
        b: m[1],
        c: m[2],
        d: m[3],
        e: m[4],
        f: m[5],
        m,
      }),
      setTransform: (...to) => {
        m = to.length === 1 ? to[0].m : to;
      },
      scale: (x, y) => {
        m = [m[0] * x, m[1] * x, m[2] * y, m[3] * y, m[4], m[5]];
      },
      translate: (x, y) => {
        m = [
          m[0],
          m[1],
          m[2],
          m[3],
          m[4] + m[0] * x + m[2] * y,
          m[5] + m[1] * x + m[3] * y,
        ];
      },
      drawImage: (from, ...at) => {
        count.sizes[from.width] = (count.sizes[from.width] ?? 0) + 1;
        assert.ok(
          from.width > 0 &&
            from.height > 0 &&
            (at.length < 4 || at.slice(-2).every(Boolean)),
          `an empty picture ${from.width} x ${from.height}, ${at}`,
        );
      },
      createPattern: () => ({ setTransform() {} }),
      createImageData: (w, h) => ({
        width: w,
        height: h,
        data: new Uint8ClampedArray(w * h * 4),
      }),
    };
    const set = {};
    const ctx = new Proxy(special, {
      get: (_, name) =>
        name in set
          ? set[name]
          : name === "canvas"
            ? it
            : (...args) => {
                finite(
                  name,
                  args.filter((v) => typeof v !== "object"),
                );
                const made = special[name]?.(...args);

                return name.startsWith("create") && !made
                  ? { addColorStop: (...stop) => finite("addColorStop", stop) }
                  : made;
              },
      set: (_, name, value) => {
        finite(name, [value]);
        set[name] = value;

        return true;
      },
    });

    it.getContext = (kind) =>
      kind === "webgl2" || kind === "webgl" ? (gl ??= make_gl(it, kind)) : ctx;

    return it;
  }

  const page_parts = {
    document: {
      createElement: () => {
        made.push(canvas());

        return made.at(-1);
      },
    },
    Path2D: class {
      addPath() {}
    },
    DOMMatrix: class {
      inverse() {
        return this;
      }
      multiply() {
        return this;
      }
    },
  };
  const before = Object.fromEntries(
    Object.keys(page_parts).map((name) => [name, globalThis[name]]),
  );

  Object.assign(globalThis, page_parts);
  after(() => Object.assign(globalThis, before));

  return { page: canvas(1400, 900).getContext("2d"), texts, made, count };
}
