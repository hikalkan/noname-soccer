// node tools/snaps.mjs "query" [seconds] - the bot plays, every joint of every man is watched 60 times a second. Lists one-frame jumps (joints, turns, positions), limbs under the turf, men floating or standing inside each other
import { chromium } from 'playwright-core'; import { readFileSync } from 'node:fs';
const [q = 'rakip=2&seed=5&yagmur=0', sec = '60'] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), p = await b.newPage({ viewport: { width: 320, height: 180 } }), err = [];
p.on('pageerror', (e) => err.push(e.stack || e.message)); await p.addInitScript(() => { let a = 12345; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }); await p.goto((process.env.BASE ?? 'http://localhost:5180/') + '?shot&q=low&' + q + '&intro=0'); await p.waitForFunction('window.__ready === true', null, { timeout: 45000 });
await p.evaluate(() => { let q = []; window.requestAnimationFrame = (f) => { q.push(f); return 1; }; window.__clk = performance.now(); window.__step = (n) => { for (let i = 0; i < n; i++) { window.__clk += 1000 / 60; const l = q; q = []; for (const f of l) f(window.__clk); } }; });
await p.waitForTimeout(100); await p.keyboard.press('Enter'); await p.evaluate('__step(5)'); await p.waitForTimeout(1200); await p.evaluate('__step(150)'); await p.evaluate(readFileSync('tools/bot.js', 'utf8'));
await p.evaluate(() => {
  const g = __game, B = g.A.a, names = Object.entries(B[0].view.rig.idx).reduce((o, [k, v]) => ((o[v] = k), o), []), J = names.length, H = B.map(() => ({ q: null, a: [[], [], []], w: ['', '', ''], r: null, dr: [0, 0, 0] })), out = window.__out = {}, v = g.A.ball.clone(); let frame = 0, live = 0;
  const add = (kind, key, val, i) => { const k = kind + ' | ' + key, o = (out[k] ??= { n: 0, max: 0, at: '' }); o.n++; if (val > o.max) { o.max = val; o.at = `f${frame} id${i} ${g.S.phase} t${g.S.now.toFixed(2)}`; } }, ang = (a, b, i) => 2 * Math.acos(Math.min(1, Math.abs(a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3]))) * 57.3;
  window.__scan = (n) => { for (let s = 0; s < n; s++) {
    __step(1); frame++; const S = g.S, skip = g.rp > 0 || g.busy || g.face; if (S.phase === 'play') live++;
    S.ps.forEach((p, i) => {
      const A = B[i], R = A.view.rig, h = H[i], root = A.view.root, L = R.list, Q = new Float32Array(J * 4); for (let j = 0; j < J; j++) { const u = L[j].quaternion; Q[j * 4] = u.x; Q[j * 4 + 1] = u.y; Q[j * 4 + 2] = u.z; Q[j * 4 + 3] = u.w; }
      const label = p.state + (p.clip ? ':' + p.clip : '') + (p.state === 'kick' && p.kick ? ':' + p.kick.kind : ''), r = [root.position.x, root.position.z, root.rotation.y, root.position.y];
      if (p.off || skip || !h.q) { h.q = p.off || skip ? null : Q; h.r = r; h.a = [new Float32Array(J), new Float32Array(J), new Float32Array(J)]; h.w = [label, label, label]; h.bad = 3; h.dr = [0, 0, 0]; h.df = [0, 0, 0]; return; }
      const d = new Float32Array(J); for (let j = 0; j < J; j++) d[j] = ang(Q, h.q, j * 4); const mv = Math.hypot(r[0] - h.r[0], r[1] - h.r[1]), df = Math.abs(Math.atan2(Math.sin(r[2] - h.r[2]), Math.cos(r[2] - h.r[2]))) * 57.3; h.a = [h.a[1], h.a[2], d]; h.w = [h.w[1], h.w[2], label]; h.dr = [h.dr[1], h.dr[2], mv]; h.df = [h.df[1], h.df[2], df]; h.q = Q; h.r = r; if (h.bad > 0) { h.bad--; return; }
      if (h.dr[1] > 1.2) { h.bad = 3; return; }
      const way = h.w[0] === h.w[1] ? h.w[1] : h.w[0] + ' > ' + h.w[1];
      for (let j = 0; j < J; j++) { const a = h.a[1][j], m = Math.max(h.a[0][j], h.a[2][j]); if (a > 11 && a > m * 2.1) add('eklem', names[j].padEnd(6) + ' ' + way, a, i); }
      if (h.df[1] > 11 && h.df[1] > Math.max(h.df[0], h.df[2]) * 2) add('dönüş', way, h.df[1], i); if (h.dr[1] > 0.12 && h.dr[1] > Math.max(h.dr[0], h.dr[2]) * 1.8) add('konum', way, h.dr[1], i);
      const I = R.idx, y = (k) => g.A.joint(A, I[k], v).y; for (const k of ['handL', 'handR', 'head', 'hips']) { const t = y(k); if (t < 0.0) add('yer altı', k + ' ' + label, -t, i); }
      if (p.state === 'move' && !A.air && Math.min(y("footL"), y("footR")) > 0.40) add('havada', label, Math.min(y('footL'), y('footR')), i);
      if (p.state === 'move' && S.phase === 'play') for (let k = i + 1; k < 22; k++) { const o = S.ps[k]; if (o.off || o.state !== 'move') continue; const l = Math.hypot(o.x - p.x, o.z - p.z); if (l < 0.42) add('iç içe', p.team === o.team ? 'arkadaş' : 'rakip', 1 - l, i); }
    });
  } return live; };
});
let live = 0; for (let k = 0; k < +sec; k++) live = await p.evaluate('__scan(60)');
const o = await p.evaluate('__out'); await b.close(); { const n = Object.entries(o).filter(([k]) => k.startsWith('eklem') && !k.includes(' toe')).reduce((s, [, x]) => s + x.n, 0); console.log(`${sec} s, oyunda ${(live / 60).toFixed(0)} s, oyuncu başına dakikada ${((n / 22) * 60 / +sec).toFixed(1)} eklem sıçraması (parmak hariç)`); }
for (const kind of ['eklem', 'dönüş', 'konum', 'yer altı', 'havada', 'iç içe']) { const l = Object.entries(o).filter(([k]) => k.startsWith(kind + ' |')).sort((a, b) => b[1].max * Math.sqrt(b[1].n) - a[1].max * Math.sqrt(a[1].n)); console.log(`\n== ${kind}: ${l.reduce((s, [, x]) => s + x.n, 0)}`); for (const [k, x] of l.slice(0, kind === 'eklem' ? 26 : 9)) console.log(`${String(x.n).padStart(4)}  en çok ${x.max.toFixed(2).padStart(6)}  ${k.slice(kind.length + 3)}   (${x.at})`); }
if (err.length) console.log([...new Set(err)].join('\n'));
