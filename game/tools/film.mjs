// node tools/film.mjs out.jpg "query" "setup js" [--from s] [--every s] [--n 12] [--cols 4] [--crop w,h] [--w 480] [--bot]
// Steps the game frame by frame (fixed 60 fps clock) and lays the frames out as a film strip, cropped around the ball.
import { chromium } from 'playwright-core'; import { execFileSync } from 'node:child_process'; import { mkdtempSync, readFileSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path';
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; }, N = +opt('n', 12), every = +opt('every', 0.1), from = +opt('from', 0), crop = opt('crop', '') && opt('crop', '').split(',').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 1600, height: 900 } }), err = [];
p.on('pageerror', (e) => err.push(e.stack || e.message)); p.on('console', (m) => { if (m.type() === 'error') err.push(m.text().slice(0, 600)); });
await p.goto((process.env.BASE ?? 'http://localhost:5180/') + '?shot&' + a[1] + '&intro=0'); await p.waitForFunction('window.__ready === true', null, { timeout: 45000 });
await p.evaluate(() => { let q = []; const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => { q.push(f); return 1; }; window.__clk = performance.now(); window.__step = (n) => { for (let i = 0; i < n; i++) { window.__clk += 1000 / 60; const l = q; q = []; for (const f of l) f(window.__clk); } }; window.__raf = raf; });
await p.waitForTimeout(100); await p.keyboard.press('Enter'); await p.evaluate('__step(5)'); await p.waitForTimeout(1500); await p.evaluate(`__step(${opt('pre', 150)})`);
if (a.includes('--bot')) await p.evaluate(readFileSync('tools/bot.js', 'utf8')); await p.evaluate(readFileSync('tools/scene.js', 'utf8')); await p.evaluate(a[2] || '0'); const until = opt('until', ''); if (until) { let k = 0; while (k++ < 260 && !(await p.evaluate('__step(4);' + until))); console.log('until', k); } if (from) await p.evaluate(`__step(${Math.round(from * 60)})`); const dir = mkdtempSync(join(tmpdir(), 'film')), files = [];
for (let i = 0; i < N; i++) {
  const s = await p.evaluate((n) => { __step(n); const g = window.__game, B = g.A.ball; return g.project(B.x, B.y, B.z); }, Math.max(1, Math.round(every * 60))); const f = join(dir, i + '.png'); const o = { path: f };
  if (crop) o.clip = { x: Math.max(0, Math.min(1600 - crop[0], s[0] - crop[0] / 2)), y: Math.max(0, Math.min(900 - crop[1], s[1] - crop[1] * 0.62)), width: crop[0], height: crop[1] }; await p.screenshot(o); files.push(f);
}
const info = opt('eval', ''); if (info) console.log(JSON.stringify(await p.evaluate(info))); await b.close(); execFileSync('python', ['tools/sheet.py', a[0], opt('cols', '4'), opt('w', '480'), ...files]); console.log(err.length ? [...new Set(err)].join('\n') : 'ok');
