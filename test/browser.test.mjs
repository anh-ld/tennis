// The other tests draw on a fake graphics card that accepts any 3D code. These draw the game in a real Chrome, without a window or sound.
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const CHROME = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((path) => existsSync(path));
const ROOT = join(import.meta.dir, '..');

// Runs before the page: collects its errors, and every WebGL context it makes.
const WATCH = `<script>
  const errors = [], cards = [];
  addEventListener('error', (event) => errors.push(event.message || 'could not load ' + (event.target.src || event.target.href)), true);
  addEventListener('unhandledrejection', (event) => errors.push(String(event.reason?.stack ?? event.reason)));
  console.error = (...args) => errors.push(args.map((it) => it?.stack ?? it).join(' '));
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...rest) {
    const ctx = get.call(this, kind, ...rest);
    if ((kind === 'webgl2' || kind === 'webgl') && ctx && !cards.includes(ctx)) cards.push(ctx);
    return ctx;
  };
  const check_cards = () => { for (const gl of cards) if (!gl.isContextLost()) { const code = gl.getError(); if (code) errors.push('WebGL error ' + code); } };
  // How many different colors a picture has, looked at in small.
  const colors = (canvas) => {
    const small = Object.assign(document.createElement('canvas'), { width: 60, height: 40 }).getContext('2d');
    small.drawImage(canvas, 0, 0, 60, 40);
    return new Set(new Uint32Array(small.getImageData(0, 0, 60, 40).data.buffer)).size;
  };
  const gl2 = () => cards.some((c) => typeof WebGL2RenderingContext !== 'undefined' && c instanceof WebGL2RenderingContext);
  const report = (found) => fetch('/report', { method: 'POST', body: JSON.stringify({ errors, cards: cards.length, gl2: gl2(), ...found }) });
</script>`;

// Opens a page made from html in Chrome, and gives what it reports.
async function visit(html, root = ROOT) {
  const profile = mkdtempSync(join(tmpdir(), 'tennis-chrome-'));
  const { promise, resolve } = Promise.withResolvers();
  const server = Bun.serve({
    hostname: 'localhost',
    port: 0,
    async fetch(request) {
      const { pathname } = new URL(request.url);
      if (pathname === '/report') {
        resolve(await request.json());
        return new Response();
      }
      if (pathname === '/') return new Response(html, { headers: { 'Content-Type': 'text/html' } });
      if (pathname === '/favicon.ico') return new Response();
      const file = Bun.file(root + pathname);
      return (await file.exists()) ? new Response(file) : new Response('Not found', { status: 404 });
    },
  });
  const chrome = Bun.spawn([CHROME, '--headless=new', '--mute-audio', '--no-first-run', '--disable-background-networking', `--user-data-dir=${profile}`, '--window-size=900,600', server.url.href], { stdout: 'ignore', stderr: 'ignore' });
  const late = setTimeout(() => resolve({ errors: ['the page did not report in time'] }), 25000);
  try {
    return await promise;
  } finally {
    clearTimeout(late);
    chrome.kill();
    await chrome.exited;
    server.stop(true);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

const options = { skip: !CHROME && 'Chrome is not installed', timeout: 30000 };

async function title_draws(root) {
  const page = await Bun.file(join(root, 'index.html')).text();
  const seen = await visit(page.replace('<head>', `<head>${WATCH}<script>
    addEventListener('load', () => {
      let frames = 0;
      const wait = () => {
        if (++frames < 60) return requestAnimationFrame(wait);
        check_cards();
        const problem = document.querySelector('[role=alert]');
        report({ colors: colors(document.querySelector('canvas')), problem: problem.hidden ? '' : problem.textContent });
      };
      requestAnimationFrame(wait);
    });
  </script>`), root);
  assert.deepEqual(seen.errors, []);
  assert.equal(seen.problem, '');
  assert.ok(seen.cards > 0, 'the players are drawn in 3D');
  assert.ok(seen.gl2, 'uses WebGL 2');
  assert.ok(seen.colors > 100, `${seen.colors} colors`);
}

test('the title draws in a real browser', options, () => title_draws(ROOT));

test('the built game draws its title too', options, async () => {
  assert.equal(await Bun.spawn(['bun', 'run', 'build'], { cwd: ROOT, stdout: 'ignore', stderr: 'ignore' }).exited, 0);
  await title_draws(join(ROOT, 'dist'));
});

test('a match point replay draws in a real browser', options, async () => {
  const seen = await visit(`<!DOCTYPE html>${WATCH}<script type="module">
    try {
      const [{ bot_match }, { COURTS }, { ROSTER }, { seeded }] = await Promise.all(['match/bot', 'courts', 'players', 'util'].map((name) => import('/src/' + name + '.js')));
      const game = await (await fetch('/assets/game.json')).json();
      const court = COURTS.clay, random = seeded(3);
      const players = ROSTER.slice(0, 2).map((p) => ({ ...p, skills: p.sets[court.surface] }));
      const { movie, step } = bot_match(game, { players, court, opponent: 'normal' }, { random, slowness: 8, app: { random } });
      const { root } = movie, canvas = Object.assign(document.createElement('canvas'), { width: 900, height: 600 }), ctx = canvas.getContext('2d');
      for (let i = 0; i < 300; i++) step();
      Object.assign(root, { gpoint: [2, 0], point: [3, 0], play_winner: 0, play_result: 3 });
      for (let i = 0; i < 25; i++) movie.step();
      root.start_score();
      let pictures_seen = 0, fewest = Infinity;
      for (let i = 0; i < 700; i++) {
        movie.step();
        if (root.mcPlayer0._visible || i % 15) continue;
        movie.draw(ctx, 1, 150, 0, 0.5);
        check_cards();
        pictures_seen++;
        fewest = Math.min(fewest, colors(canvas));
      }
      report({ pictures: pictures_seen, colors: fewest });
    } catch (error) {
      errors.push(error.stack);
      report();
    }
  </script>`);
  assert.deepEqual(seen.errors, []);
  assert.ok(seen.cards > 0, 'the players are drawn in 3D');
  assert.ok(seen.pictures > 8, `${seen.pictures} pictures of the replay`);
  assert.ok(seen.colors > 100, `${seen.colors} colors`);
});

test('a slow device draws the same player with rough edges', options, async () => {
  const seen = await visit(`<!DOCTYPE html>${WATCH}<script type="module">
    try {
      const [{ paint_hero }, { draw_faster }, { ROSTER }] = await Promise.all(['figure/hero', 'figure/shapes3d', 'players'].map((name) => import('/src/' + name + '.js')));
      const inked = () => {
        const ctx = Object.assign(document.createElement('canvas'), { width: 400, height: 400 }).getContext('2d');
        paint_hero(ctx, 200, 340, 200, ROSTER[0]);
        check_cards();
        return ctx.getImageData(0, 0, 400, 400).data.filter((v, i) => i % 4 === 3 && v > 127).length;
      };
      const smooth = inked();
      draw_faster();
      const rough = [inked()];
      await new Promise((resolve) => setTimeout(resolve, 200)); // the old card tells that it is gone
      rough.push(inked());
      report({ smooth, rough });
    } catch (error) {
      errors.push(error.stack);
      report();
    }
  </script>`);
  assert.deepEqual(seen.errors, []);
  assert.equal(seen.cards, 2);
  assert.ok(seen.smooth > 5000, `${seen.smooth}`);
  for (const rough of seen.rough) assert.ok(Math.abs(rough / seen.smooth - 1) < 0.02, `${rough} ${seen.smooth}`);
});

test('the picture of a player has room for all of them, racket and hair too', options, async () => {
  const seen = await visit(`<!DOCTYPE html>${WATCH}<script type="module">
    try {
      const [{ paint_sheet }, { pose_at }, { ROSTER }] = await Promise.all(['figure/hero', 'figure/poses', 'players'].map((name) => import('/src/' + name + '.js')));
      const sheet = document.createElement('canvas'), cut = [];
      let widest = 0;
      ROSTER.forEach((player, i) => ['toss', 'fore', 'back', 'smash', 'dive', 'left', 'win'].forEach((label, k) => {
        const frame = 1 + (i + k) % 9, view = { time: frame, pose: pose_at(label, frame, frame), yaw: i - 8, pitch: 0.2 * (k % 5) };
        const [{ w, h }] = paint_sheet(sheet, [{ m: { a: 1, d: 1, e: 0.3, f: 0.7 }, how: [0, 0, 160, player, view] }]);
        const { data } = sheet.getContext('2d').getImageData(0, 0, w, h);
        for (let at = 0; at < w * h; at++) if (data[4 * at + 3] && (at % w === 0 || at % w === w - 1 || at < w || at >= w * (h - 1))) return cut.push(player.name + ' ' + label + ' ' + frame);
        widest = Math.max(widest, w);
      }));
      check_cards();
      report({ cut, widest });
    } catch (error) {
      errors.push(error.stack);
      report();
    }
  </script>`);
  assert.deepEqual(seen.errors, []);
  assert.deepEqual(seen.cut, []);
  assert.ok(seen.widest < 320, `${seen.widest} pixels, as each one costs time`);
});

test('nothing of an earlier picture stays beside the players', options, async () => {
  const seen = await visit(`<!DOCTYPE html>${WATCH}<script type="module">
    try {
      const [{ render_sheet }, { ROSTER }] = await Promise.all(['figure/hero', 'players'].map((name) => import('/src/' + name + '.js')));
      const draw = (size, count) => render_sheet(ROSTER.slice(0, count).map((player) => ({ m: { a: 1, d: 1, e: 0, f: 0 }, how: [0, 0, size, player] })));
      draw(200, 3);
      const { canvas, w } = draw(160, 1);
      const ctx = Object.assign(document.createElement('canvas'), { width: canvas.width, height: canvas.height }).getContext('2d');
      ctx.drawImage(canvas, 0, 0);
      const inked = (x, wide) => ctx.getImageData(x, 0, wide, canvas.height).data.filter((v, i) => i % 4 === 3 && v).length;
      report({ player: inked(0, w), beside: inked(w, canvas.width - w) });
    } catch (error) {
      errors.push(error.stack);
      report();
    }
  </script>`);
  assert.deepEqual(seen.errors, []);
  assert.ok(seen.player > 1000, `${seen.player}`);
  assert.equal(seen.beside, 0);
});
