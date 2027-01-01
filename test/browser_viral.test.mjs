// The built page in a real Chrome: the keys, the buttons and the touch controls around the game.
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";
import { build, options, with_chrome } from "./chrome.mjs";

async function wait_for(what, check) {
  for (const end = Date.now() + 15_000; Date.now() < end;) {
    const found = await check();

    if (found) return found;
    await Bun.sleep(50);
  }

  throw new Error(`no ${what} in time`);
}

// Opens the built game in a window of this size and runs use(page) in it.
async function visit({ width, height, touch = false }, use) {
  const chrome = {
    root: await build(),
    args: ["--remote-debugging-port=0", `--window-size=${width},${height}`],
    open: () => "about:blank",
  };

  await with_chrome(chrome, async ({ url, profile }) => {
    const file = join(profile, "DevToolsActivePort");
    const port = await wait_for(
      "port of Chrome",
      () => existsSync(file) && readFileSync(file, "utf8").split("\n")[0],
    );
    const { webSocketDebuggerUrl } = await wait_for("page", async () =>
      (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find(
        ({ type }) => type === "page",
      ),
    );
    const ws = new WebSocket(webSocketDebuggerUrl);

    await new Promise((ok) => ws.addEventListener("open", ok));
    let id = 0;
    const pending = new Map(),
      errors = [];

    ws.addEventListener("message", ({ data }) => {
      const { id, method, params, error, result } = JSON.parse(String(data));

      if (method === "Runtime.exceptionThrown")
        errors.push(params.exceptionDetails.text);
      if (method === "Runtime.consoleAPICalled" && params.type === "error")
        errors.push(
          params.args.map((arg) => arg.value ?? arg.description).join(" "),
        );
      if (!pending.has(id)) return;
      const { resolve, reject } = pending.get(id);

      pending.delete(id);
      if (error) reject(new Error(error.message));
      else resolve(result);
    });

    const send = (method, params = {}) => {
      const answer = Promise.withResolvers();

      pending.set(++id, answer);
      ws.send(JSON.stringify({ id, method, params }));

      return answer.promise;
    };

    const run = async (expression) => {
      const { result, exceptionDetails } = await send("Runtime.evaluate", {
        expression,
        returnByValue: true,
      });

      assert.equal(exceptionDetails, undefined, expression);

      return result.value;
    };

    try {
      await send("Page.enable");
      await send("Runtime.enable");
      await send("Emulation.setDeviceMetricsOverride", {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: touch,
      });
      await send("Emulation.setTouchEmulationEnabled", { enabled: touch });
      await send("Page.navigate", { url });
      await wait_for("game", () =>
        run("Boolean(window.__GAME__ && window.render_game_to_text)"),
      );
      await use({
        run,
        state: async () => JSON.parse(await run("render_game_to_text()")),
        play: () =>
          run(`(() => {
            const g = __GAME__, steps = (n) => { for (let i = 0; i < n; i++) g.step(); };
            for (let tries = 0; tries < 10 && !g.in_match(); tries++) {
              steps(14);
              g.key_down(32);
              g.key_up(32);
              steps(16);
            }
            advanceTime(450);
          })()`),
      });
      assert.deepEqual(errors, []);
    } finally {
      ws.close();
    }
  });
}

before(() => options.skip || build());

test("M and its button switch the sound off and on", options, () =>
  visit({ width: 1280, height: 720 }, async ({ run, state }) => {
    await run("advanceTime(450)");
    const { screen, mode, muted } = await state();

    assert.deepEqual([screen, mode, muted], ["title", "menu", false]);
    await run(
      'dispatchEvent(new KeyboardEvent("keydown", { code: "KeyM", key: "m" }))',
    );
    assert.equal((await state()).muted, true);
    assert.equal(
      await run('document.querySelector("#mute").getAttribute("aria-pressed")'),
      "true",
    );
    await run('document.querySelector("#mute").click()');
    assert.equal((await state()).muted, false);
  }),
);

test("a quick match starts without errors", options, () =>
  visit({ width: 1280, height: 720 }, async ({ play, state }) => {
    await play();
    const { screen, mode, match } = await state();

    assert.deepEqual([screen, mode], ["play", "playing"]);
    assert.equal(match.names.length, 2);
    assert.ok(match.surface && match.ball);
  }),
);

test("an upright phone shows the touch controls in a match", options, () =>
  visit(
    { width: 393, height: 851, touch: true },
    async ({ run, play, state }) => {
      await play();
      assert.equal((await state()).mode, "playing");
      assert.equal(
        await run('document.querySelector("#touch-controls").hidden'),
        false,
      );
      assert.equal(
        await run('document.querySelector("#touch-hit").textContent'),
        "SERVE",
      );
    },
  ),
);
