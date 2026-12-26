// Zero-dependency autonomous promo capture script using headless Chrome over CDP.
// Serves dist/ (or project root), enters a Quick Match through the menu, and captures a 9:16
// sequence of frames + thumbnail (and optional promo.mp4 if ffmpeg is installed).
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const CHROME = process.env.BOOP_CHROME || [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].find((p) => existsSync(p));

if (!CHROME) {
  console.error('Chrome/Chromium not found. Set BOOP_CHROME=/path/to/chrome.');
  process.exit(1);
}

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i !== -1 && args[i + 1] ? args[i + 1] : fallback;
};

const WIDTH = parseInt(getArg('width', '1080'), 10);
const HEIGHT = parseInt(getArg('height', '1920'), 10);
const DURATION_MS = parseInt(getArg('duration', '6000'), 10);
const ROOT = resolve(import.meta.dir, '..');
const SERVE_DIR = existsSync(join(ROOT, 'dist/index.html')) ? join(ROOT, 'dist') : ROOT;
const OUTPUT_DIR = resolve(ROOT, getArg('output-dir', 'output'));
const FRAME_DIR = join(OUTPUT_DIR, 'frames');

mkdirSync(FRAME_DIR, { recursive: true });
// Frames of a longer run before this one would end up in the video.
for (const name of readdirSync(FRAME_DIR)) if (/^frame-\d+\.png$/.test(name)) rmSync(join(FRAME_DIR, name));

async function connectCdp(debugPort) {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${debugPort}/json/list`);
      const list = await res.json();
      const page = list.find((item) => item.type === 'page' && item.webSocketDebuggerUrl);
      if (page) return page.webSocketDebuggerUrl;
    } catch { /* wait for Chrome */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for Chrome DevTools target');
}

function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();
  const ready = new Promise((resolveReady, rejectReady) => {
    ws.addEventListener('open', resolveReady);
    ws.addEventListener('error', rejectReady);
  });
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve: ok, reject: fail } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) fail(new Error(msg.error.message));
      else ok(msg.result);
    }
  });
  const send = (method, params = {}) => new Promise((ok, fail) => {
    const id = nextId++;
    pending.set(id, { resolve: ok, reject: fail });
    ws.send(JSON.stringify({ id, method, params }));
  });
  return { ready, send, close: () => ws.close() };
}

async function main() {
  const profile = mkdtempSync(join(tmpdir(), 'tennis-promo-'));
  const server = Bun.serve({
    hostname: '127.0.0.1',
    port: 0,
    async fetch(req) {
      const { pathname } = new URL(req.url);
      if (pathname === '/favicon.ico') return new Response('', { status: 204 });
      const file = Bun.file(join(SERVE_DIR, pathname === '/' ? 'index.html' : pathname));
      return (await file.exists()) ? new Response(file) : new Response('Not found', { status: 404 });
    },
  });

  const chrome = Bun.spawn([
    CHROME,
    '--headless=new',
    '--mute-audio',
    '--no-first-run',
    '--disable-background-networking',
    '--remote-debugging-port=0',
    `--user-data-dir=${profile}`,
    `--window-size=${WIDTH},${HEIGHT}`,
    'about:blank',
  ], { stdout: 'ignore', stderr: 'ignore' });

  let cdp;
  try {
    let debugPort = null;
    for (let i = 0; i < 40; i++) {
      const portFile = join(profile, 'DevToolsActivePort');
      if (existsSync(portFile)) {
        debugPort = readFileSync(portFile, 'utf8').trim().split('\n')[0];
        if (debugPort) break;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    if (!debugPort) throw new Error('Chrome did not expose DevToolsActivePort');

    const wsUrl = await connectCdp(debugPort);
    cdp = createCdpClient(wsUrl);
    await cdp.ready;
    await cdp.send('Page.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: HEIGHT > WIDTH });
    await cdp.send('Page.navigate', { url: server.url.href });

    // Wait for boot, then advance through Quick Match menu without relying on URL shortcuts.
    for (let i = 0; i < 60; i++) {
      const res = await cdp.send('Runtime.evaluate', {
        expression: 'Boolean(window.__GAME__)',
        returnByValue: true,
      });
      if (res.result?.value) break;
      await new Promise((r) => setTimeout(r, 150));
    }
    await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const g = window.__GAME__;
        const stepN = (n) => { for (let i = 0; i < n; i++) g.step(); };
        const tapSpace = () => { g.key_down(32); g.key_up(32); };
        for (let tries = 0; tries < 10 && !g.in_match(); tries++) {
          stepN(14);
          tapSpace();
          stepN(16);
        }
      })()`,
    });
    await new Promise((r) => setTimeout(r, 450));
    await cdp.send('Runtime.evaluate', {
      expression: 'window.__GAME__.tips?.()?.skip?.(); const s = document.querySelector("#start"); if (s) s.hidden = true;',
    });
    await new Promise((r) => setTimeout(r, 250));

    // Serve and play an energetic autonomous rally pattern for promo footage.
    const keys = [
      { key: 'Space', code: 'Space', vk: 32, hold: 120 },
      { key: 'ArrowRight', code: 'ArrowRight', vk: 39, hold: 260 },
      { key: 'Space', code: 'Space', vk: 32, hold: 140 },
      { key: 'ArrowLeft', code: 'ArrowLeft', vk: 37, hold: 320 },
      { key: 'ArrowUp', code: 'ArrowUp', vk: 38, hold: 220 },
      { key: 'Space', code: 'Space', vk: 32, hold: 140 },
      { key: 'ArrowRight', code: 'ArrowRight', vk: 39, hold: 300 },
      { key: 'Space', code: 'Space', vk: 32, hold: 140 },
    ];

    const intervalMs = 100;
    const totalFrames = Math.max(8, Math.floor(DURATION_MS / intervalMs));
    let keyIdx = 0;
    let nextInputAt = Date.now() + 300;
    let savedFrames = 0;

    for (let i = 0; i < totalFrames; i++) {
      if (Date.now() >= nextInputAt) {
        const action = keys[keyIdx % keys.length];
        keyIdx++;
        await cdp.send('Runtime.evaluate', {
          expression: `window.__GAME__.key_down(${action.vk}); setTimeout(() => window.__GAME__.key_up(${action.vk}), ${action.hold});`,
        });
        nextInputAt = Date.now() + action.hold + 120;
      }
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
      const file = join(FRAME_DIR, `frame-${String(savedFrames).padStart(4, '0')}.png`);
      writeFileSync(file, Buffer.from(data, 'base64'));
      savedFrames++;
      await new Promise((r) => setTimeout(r, intervalMs));
    }

    const thumbIdx = Math.min(savedFrames - 1, Math.floor(savedFrames * 0.45));
    const thumbPath = join(OUTPUT_DIR, 'promo-thumbnail.png');
    writeFileSync(thumbPath, readFileSync(join(FRAME_DIR, `frame-${String(thumbIdx).padStart(4, '0')}.png`)));
    console.log(`Captured ${savedFrames} promo frames (${WIDTH}x${HEIGHT}) -> ${FRAME_DIR}`);
    console.log(`Saved thumbnail -> ${thumbPath}`);

    const hasFfmpeg = spawnSync('which', ['ffmpeg'], { stdio: 'ignore' }).status === 0;
    if (hasFfmpeg) {
      const mp4 = join(OUTPUT_DIR, 'promo.mp4');
      const res = spawnSync('ffmpeg', [
        '-y', '-framerate', '10', '-i', join(FRAME_DIR, 'frame-%04d.png'),
        '-c:v', 'libx264', '-crf', '22', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4,
      ], { stdio: 'inherit' });
      if (res.status === 0) console.log(`Saved promo video -> ${mp4}`);
    } else {
      console.log('Note: ffmpeg not installed — frames + promo-thumbnail.png saved. Install ffmpeg to encode promo.mp4.');
    }
  } finally {
    cdp?.close();
    chrome.kill();
    await chrome.exited;
    server.stop(true);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

main().catch((err) => {
  console.error('Promo capture failed:', err);
  process.exit(1);
});
