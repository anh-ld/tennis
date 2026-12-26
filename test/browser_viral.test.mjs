// Real-browser E2E QA for remaining viral upgrades: zero console/WebGL errors, render_game_to_text(),
// no instant/daily/share chrome, quick mute (M & button), Quick Match flow, and mobile portrait touch UI.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { before, test } from 'node:test';

const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => existsSync(p));
const ROOT = resolve(import.meta.dir, '..');
const DIST = join(ROOT, 'dist');
const SHOT_DIR = process.env.VIRAL_SHOT_DIR || '';

async function withChrome(urlPath, { width = 1280, height = 720, mobile = false, hasTouch = false } = {}, fn) {
  const profile = mkdtempSync(join(tmpdir(), 'tennis-viral-qa-'));
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    async fetch(req) {
      const { pathname } = new URL(req.url);
      if (pathname === '/favicon.ico') return new Response('', { status: 204 });
      const file = Bun.file(join(DIST, pathname === '/' ? 'index.html' : pathname));
      return (await file.exists()) ? new Response(file) : new Response('Not found', { status: 404 });
    },
  });
  const chrome = Bun.spawn([
    CHROME, '--headless=new', '--mute-audio', '--no-first-run', '--disable-background-networking',
    '--remote-debugging-port=0', `--user-data-dir=${profile}`, `--window-size=${width},${height}`, 'about:blank',
  ], { stdout: 'ignore', stderr: 'ignore' });
  let ws;
  try {
    let port = null;
    for (let i = 0; i < 40; i++) {
      const p = join(profile, 'DevToolsActivePort');
      if (existsSync(p)) { port = readFileSync(p, 'utf8').trim().split('\n')[0]; if (port) break; }
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.ok(port, 'Chrome DevToolsActivePort available');
    const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    ws = new WebSocket(list.find((it) => it.type === 'page').webSocketDebuggerUrl);
    await new Promise((ok) => ws.addEventListener('open', ok));
    let id = 1;
    const pending = new Map();
    const errors = [];
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(String(ev.data));
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params?.exceptionDetails?.text || 'uncaught exception');
      if (m.method === 'Runtime.consoleAPICalled' && m.params?.type === 'error') errors.push(m.params.args?.map((a) => a.value ?? a.description).join(' '));
      if (m.id && pending.has(m.id)) {
        const { ok, fail } = pending.get(m.id);
        pending.delete(m.id);
        if (m.error) fail(new Error(m.error.message));
        else ok(m.result);
      }
    });
    const send = (method, params = {}) => new Promise((ok, fail) => {
      const n = id++;
      pending.set(n, { ok, fail });
      ws.send(JSON.stringify({ id: n, method, params }));
    });
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    if (hasTouch) await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await send('Page.navigate', { url: `${server.url.href}${urlPath.replace(/^\//, '')}` });
    for (let i = 0; i < 60; i++) {
      const res = await send('Runtime.evaluate', { expression: 'Boolean(window.__GAME__ && window.render_game_to_text)', returnByValue: true });
      if (res.result?.value) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    const evalJson = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.value;
    const startQuickMatch = () => evalJson(`(() => {
      const g = window.__GAME__;
      const stepN = (n) => { for (let i = 0; i < n; i++) g.step(); };
      const tapSpace = () => { g.key_down(32); g.key_up(32); };
      for (let tries = 0; tries < 10 && !g.in_match(); tries++) {
        stepN(14);
        tapSpace();
        stepN(16);
      }
    })()`);
    const shot = async (name) => {
      if (!SHOT_DIR) return;
      mkdirSync(SHOT_DIR, { recursive: true });
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      writeFileSync(join(SHOT_DIR, name), Buffer.from(data, 'base64'));
    };
    return await fn({ evalJson, startQuickMatch, shot, errors });
  } finally {
    ws?.close();
    chrome.kill();
    await chrome.exited;
    server.stop(true);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

before(async () => {
  if (CHROME) assert.equal(await Bun.spawn(['bun', 'run', 'build'], { cwd: ROOT, stdout: 'ignore', stderr: 'ignore' }).exited, 0);
});

const opts = { skip: !CHROME && 'Chrome is not installed', timeout: 30000 };

test('title screen exposes render_game_to_text, omits removed shortcuts/share UI, and toggles mute cleanly', opts, async () => {
  await withChrome('/', { width: 1280, height: 720 }, async ({ evalJson, shot, errors }) => {
    await evalJson('window.advanceTime(450)');
    await evalJson('const s = document.querySelector("#start"); if (s) s.hidden = true;');
    const state = JSON.parse(await evalJson('window.render_game_to_text()'));
    assert.equal(state.screen, 'title');
    assert.equal(state.mode, 'menu');
    assert.equal(state.muted, false);
    assert.equal(await evalJson('document.querySelector("#quick-launch")'), null);
    assert.equal(await evalJson('document.querySelector("#share-bar")'), null);
    assert.equal(await evalJson('document.querySelector("#challenge-banner")'), null);
    await shot('qa-title-clean.png');

    await evalJson('window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyM", key: "m" }))');
    assert.equal(JSON.parse(await evalJson('window.render_game_to_text()')).muted, true);
    assert.equal(await evalJson('document.querySelector("#mute").getAttribute("aria-pressed")'), 'true');
    await evalJson('document.querySelector("#mute").click()');
    assert.equal(JSON.parse(await evalJson('window.render_game_to_text()')).muted, false);
    assert.deepEqual(errors, []);
  });
});

test('Quick Match menu flow enters live gameplay with spectacle state and zero errors', opts, async () => {
  await withChrome('/', { width: 1280, height: 720 }, async ({ evalJson, startQuickMatch, shot, errors }) => {
    await startQuickMatch();
    await evalJson('window.advanceTime(450)');
    await evalJson('const s = document.querySelector("#start"); if (s) s.hidden = true;');
    const playing = JSON.parse(await evalJson('window.render_game_to_text()'));
    assert.equal(playing.screen, 'play');
    assert.equal(playing.mode, 'playing');
    assert.equal(playing.match.names.length, 2);
    assert.ok(playing.match.surface);
    assert.ok(playing.match.ball);
    await shot('qa-match-clean.png');
    assert.deepEqual(errors, []);
  });
});

test('mobile portrait viewport shows touch controls above bottom tray with court framed cleanly', opts, async () => {
  await withChrome('/', { width: 393, height: 851, mobile: true, hasTouch: true }, async ({ evalJson, startQuickMatch, shot, errors }) => {
    await startQuickMatch();
    await evalJson('window.advanceTime(450)');
    await evalJson('const s = document.querySelector("#start"); if (s) s.hidden = true;');
    const state = JSON.parse(await evalJson('window.render_game_to_text()'));
    assert.equal(state.mode, 'playing');
    assert.equal(await evalJson('document.querySelector("#touch-controls").hidden'), false);
    assert.equal(await evalJson('document.querySelector("#touch-hit").textContent'), 'SERVE');
    await shot('qa-mobile-clean.png');
    assert.deepEqual(errors, []);
  });
});
