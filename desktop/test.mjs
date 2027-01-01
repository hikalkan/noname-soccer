// End-to-end checks use a fresh profile and the real Electron runtime, without network access.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import electron from 'electron';

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const game = join(root, 'game/package.json');
const { version } = JSON.parse(readFileSync(game, 'utf8'));
const { _electron } = createRequire(game)('playwright-core');
const input = join(root, 'artifacts/desktop', version, 'app');
execFileSync(process.execPath, [join(here, 'build.mjs'), 'stage'], { stdio: 'inherit' });
const data = mkdtempSync(join(tmpdir(), 'noname-soccer-offline-'));
let app;
try {
  app = await _electron.launch({
    executablePath: electron, args: ['--user-data-dir=' + data, '--ns-test', '--mute-audio', input],
  });
  const page = await app.firstWindow();
  // Hidden Windows surfaces may receive only one animation frame per second.
  await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.setFocusable(false);
    win.setIgnoreMouseEvents(true);
    win.setSkipTaskbar(true);
    win.setOpacity(0);
    win.showInactive();
  });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 200)); });
  await page.context().setOffline(true);
  await page.waitForFunction(() => window.__ready);
  assert.equal(page.url(), 'nsoccer://game/');
  assert(await page.evaluate(() => isSecureContext && typeof require === 'undefined' && !navigator.onLine));
  const quit = page.locator('.lb-exit');
  const text = await quit.innerText();
  await page.locator('.lb-lang').click();
  assert.deepEqual([text, await quit.innerText()].sort(), ['OYUNDAN ÇIK', 'QUIT GAME']);
  await page.reload();
  await page.waitForFunction(() => window.__ready);
  assert.notEqual(await quit.innerText(), text);
  const fullscreen = () => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isFullScreen());
  // CDP key presses bypass Electron's native before-input-event.
  const send = async (keyCode, modifiers = []) => app.evaluate(({ BrowserWindow }, keys) => {
    const wc = BrowserWindow.getAllWindows()[0].webContents;
    for (const type of ['keyDown', 'keyUp']) wc.sendInputEvent({ type, ...keys });
  }, { keyCode, modifiers });
  await send('F11');
  assert(await fullscreen());
  await send('Enter', ['alt']);
  assert.equal(await fullscreen(), false);
  await page.keyboard.press('F3');
  await page.locator('.pf-version').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.pf-version').textContent(), 'v' + version);
  console.log('Offline lobby, language persistence, window shortcuts and version OK');
  await page.addInitScript(() => {
    const pad = { id: 'Virtual Gamepad', connected: true, index: 0, mapping: 'standard', axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false, touched: false })) };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null] });
    window.tap = (i, on) => Object.assign(pad.buttons[i], { value: +on, pressed: on, touched: on });
  });
  const tap = async index => {
    await page.evaluate(i => window.tap(i, true), index);
    await page.waitForTimeout(170);
    await page.evaluate(i => window.tap(i, false), index);
    await page.waitForTimeout(270);
  };
  await page.goto('nsoccer://game/?mode=single&intro=0&seed=3&video=1&lang=en');
  await page.waitForFunction(() => window.__ready);
  await tap(0);
  await page.waitForFunction(() => window.__game.S.phase === 'kickoff' && window.__game.started);
  assert.deepEqual(await page.evaluate(() => window.__game.ctl.seats[0].padMap[2]), ['pass']);
  await tap(2);
  await page.waitForFunction(() => window.__game.S.phase === 'play');
  const metrics = await page.evaluate(async () => {
    const { snd } = window.__game;
    const ctx = snd.c;
    const meter = ctx.createAnalyser();
    snd.out.connect(meter);
    const samples = new Float32Array(meter.fftSize);
    const gl = Array.from(document.querySelectorAll('canvas')).map(c => c.getContext('webgl2')).find(Boolean);
    const debug = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const start = performance.now();
    let frames = 0, peak = 0;
    while (performance.now() - start < 4000) {
      await new Promise(requestAnimationFrame);
      frames++;
      meter.getFloatTimeDomainData(samples);
      for (const n of samples) peak = Math.max(peak, Math.abs(n));
    }
    snd.out.disconnect(meter);
    return { gpu, fps: Math.round(1000 * frames / (performance.now() - start)), audio: ctx.state, peak };
  });
  console.log('Offline kickoff with a virtual controller', metrics);
  assert(metrics.fps > 0 && metrics.audio === 'running' && metrics.peak > 0.001);
  await page.waitForFunction(() => window.__game.video.lit, null, { timeout: 9000 });
  // Same rolling finish used in game/tools/video.mjs. Leave goal detection, replay and capture to the game.
  await page.evaluate(() => {
    const { S } = window.__game;
    const d = S.dir[0], x = S.goalX(0);
    Object.assign(S.gk(1), { x: x - d * 2, z: 9 });
    Object.assign(S.ball, { owner: null, shot: null, last: S.ps[9], x: x - d * 7, y: 0.6, z: 0, vx: d * 24, vy: 1, vz: 0 });
  });
  await page.waitForFunction(() => window.__game.video.clip, null, { timeout: 24000 });
  // Keep the shell's will-download validation. Only replace the OS file picker.
  await app.evaluate(({ session }, paths) => {
    globalThis.saved = {};
    session.defaultSession.on('will-download', (event, item) => {
      if (event.defaultPrevented) return;
      const ext = item.getFilename().split('.').pop();
      if (!Object.hasOwn(paths, ext)) return event.preventDefault();
      item.setSavePath(paths[ext]);
      item.once('done', (_, state) => { globalThis.saved[ext] = state; });
    });
  }, { webm: join(data, 'goal.webm'), json: join(data, 'moment.json') });
  async function download(ext) {
    for (let i = 0; i < 80; i++) {
      const state = await app.evaluate((_, name) => globalThis.saved[name], ext);
      if (state) return assert.equal(state, 'completed');
      await page.waitForTimeout(100);
    }
    assert.fail('Missing download for ' + ext);
  }
  await page.evaluate(() => window.__game.video.button()[0][2]());
  await download('webm');
  const bytes = readFileSync(join(data, 'goal.webm'));
  assert.equal(bytes.readUInt32BE(0), 0x1a45dfa3);
  assert(bytes.includes('A_OPUS') && bytes.length > 10000);
  console.log('Goal video with sound', bytes.length, 'bytes');
  await page.goto('nsoccer://game/?mode=single&intro=0&seed=5&video=0&lang=en');
  await page.waitForFunction(() => window.__ready);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__game.started && window.__game.S.phase === 'kickoff');
  await page.keyboard.press('s', { delay: 160 });
  await page.waitForFunction(() => window.__game.S.phase === 'play' && window.__game.S.time > 2);
  await page.keyboard.press('F8');
  await page.waitForFunction(() => window.__game.desk.page === 'note');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => !window.__game.desk.on);
  await page.reload();
  await page.waitForFunction(() => window.__ready);
  await page.evaluate(() => window.__game.desk.list());
  await page.locator('.mk-row button').nth(1).click({ timeout: 4500 });
  await download('json');
  assert(JSON.parse(readFileSync(join(data, 'moment.json'), 'utf8')));
  console.log('Keyboard, saved moment, offline persistence and JSON export OK');
  assert.deepEqual(errors, []);
} finally {
  await app?.close();
  rmSync(data, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
}
