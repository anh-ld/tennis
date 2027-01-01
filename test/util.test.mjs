import assert from "node:assert/strict";
import { test } from "node:test";
import { memo, recent } from "../src/util.js";

test("an answer is worked out once", () => {
  let calls = 0;
  const twice = memo((n) => {
    calls++;

    return 2 * n;
  });

  assert.deepEqual([twice(2), twice(2), twice(3), calls], [4, 4, 6, 2]);
});

test("only the last used things are kept", () => {
  const map = new Map(),
    dropped = [];
  const get = (key) =>
    recent(
      map,
      key,
      2,
      () => key.toUpperCase(),
      (old) => dropped.push(old),
    );

  assert.deepEqual(["a", "b", "a", "c"].map(get), ["A", "B", "A", "C"]);
  assert.deepEqual([[...map.keys()], dropped], [["a", "c"], ["B"]]);
});
