// node tools/contact.mjs "query" [seconds] - in the browser: air between boot (forehead, glove) and ball in the frames of the strike. Real strikes and misses are counted apart
import { chromium } from 'playwright-core'; import { readFileSync } from 'node:fs';
const [q = 'rakip=2&seed=5&yagmur=0', sec = '60'] = process.argv.slice(2), FAR = 0.2, b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 480, height: 270 } });
await p.addInitScript(() => { let a = 12345; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }); await p.goto((process.env.BASE ?? 'http://localhost:5180/') + '?shot&q=low&' + q + '&intro=0'); await p.waitForFunction('window.__ready === true', null, { timeout: 45000 });
await p.evaluate(() => { let q = []; window.requestAnimationFrame = (f) => { q.push(f); return 1; }; window.__clk = performance.now(); window.__step = (n) => { for (let i = 0; i < n; i++) { window.__clk += 1000 / 60; const l = q; q = []; for (const f of l) f(window.__clk); } }; });
await p.waitForTimeout(100); await p.keyboard.press('Enter'); await p.evaluate('__step(5)'); await p.waitForTimeout(1200); await p.evaluate('__step(150)'); await p.evaluate(readFileSync('tools/bot.js', 'utf8'));

/** runs in the page. The simulation says when a ball is struck ('kick') or saved; a swing that is over without that has missed and never counts as a contact.
 *  Every picture knows which moment of the match it shows: the last step is drawn by g.acc of it. Boot and ball are together at the end of the step that strikes, and that is where the clock has to stand still */
const probe = () => {
  const g = window.__game, V = g.A.ball.clone(), out = (window.__o = { hit: [], miss: [], save: [], lost: 0 }), struck = new WeakSet(), seen = new WeakSet(), log = new Map(), open = [], BALL = 0.125, STEP = 1 / 60, R = { boot: 0.05, head: 0.11, hand: 0.05, trunk: 0.16 };
  const sub = (a, c) => a.map((x, i) => x - c[i]), dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], len = (a) => Math.hypot(...a), at = (A, j, x, y, z) => { const v = g.A.joint(A, A.view.rig.idx[j], V, x, y, z); return [v.x, v.y, v.z]; };
  /** from a point to a chain of points */
  const reach = (c, L) => { let m = 9; for (let i = 0; i + 1 < L.length; i++) { const u = sub(L[i + 1], L[i]), w = sub(c, L[i]), t = Math.max(0, Math.min(1, dot(w, u) / (dot(u, u) || 1))); m = Math.min(m, len(w.map((x, k) => x - u[k] * t))); } return m; };
  const boot = (A, s) => [at(A, 'foot' + s, 0, -0.045, -0.045), at(A, 'foot' + s, 0, -0.02, 0.03), at(A, 'toe' + s, 0, 0.012, 0), at(A, 'toe' + s, 0, 0.01, 0.065)], part = (clip) => (/^(dive)?header/.test(clip) ? 'head' : clip.endsWith('_M') ? 'L' : 'R');
  const emit = g.S.emit.bind(g.S); g.S.emit = (e) => {
    if (e.e === 'kick' && e.p.kick && !['throwin', 'gkthrow'].includes(e.kind)) { struck.add(e.p.kick); open.push({ to: 'hit', p: e.p, K: e.p.kick, clip: e.p.clip, T: g.S.now }); }
    if (e.e === 'save') open.push({ to: 'save', p: e.gk, K: null, clip: e.gk.clip, slap: !e.caught, kind: e.kind, T: g.S.now }); emit(e);
  };
  /** if the clock was held: the worst of the pictures that stood on the screen, no better one beside them counts. Otherwise the picture of the contact itself, or the two around it when it falls between them */
  const judge = (o) => {
    const F = log.get(o.p.id) ?? [], c = F.findIndex((x) => x.T > o.T - 1e-3); if (c < 1) { if (o.to !== 'miss') out.lost++; return; } const S = g.S, w = part(o.clip), glove = (x) => Math.min(...x.hand.map((h) => len(sub(h, x.ball)))) - R.hand, legs = (x) => Math.min(reach(x.ball, x.L), reach(x.ball, x.R)) - R.boot, dist = (x) => (o.kind === 'leg' ? legs(x) : o.kind === 'block' ? Math.min(glove(x), legs(x), reach(x.ball, x.trunk) - R.trunk) : o.to === 'save' ? glove(x) : w === 'head' ? reach(x.ball, x.head) - R.head : reach(x.ball, x[w]) - R.boot) - BALL;
    const stood = o.stops ? F.filter((x) => x.held && Math.abs(x.T - o.T) < 1.2 * STEP) : [], at = stood.length ? stood : F[c].T < o.T + 1e-3 ? [F[c]] : [F[c - 1], F[c]], all = at.map(dist), gap = stood.length ? Math.max(...all) : Math.min(...all), f = at[all.indexOf(gap)], off = stood.length ? Math.max(...stood.map((x) => Math.abs(x.T - o.T))) * 1000 : -1;
    let b = c - 1; while (b > 0 && F[c].T - F[b].T < STEP / 2) b--; const m = (x) => (w === 'head' ? x.head[1] : x[w][2]), v = o.to === 'hit' ? len(sub(m(F[c]), m(F[b]))) / (F[c].T - F[b].T) : 0;      // how far it came in the time of the match, not of the screen
    const c0 = Math.cos(f.f), s0 = Math.sin(f.f), x = f.ball[0] - f.x, z = f.ball[2] - f.z;
    out[o.to].push({ k: o.clip.replace('_M', '') + (o.slap ? ' (tokat)' : '') + ':' + (o.kind ?? o.K.kind), gap, v, off, s: `${stood.length ? 'duran kare ' : ''}yana ${(x * c0 - z * s0).toFixed(2)} öne ${(x * s0 + z * c0).toFixed(2)} yükseklik ${f.ball[1].toFixed(2)}${o.K?.first ? ' ilk vuruş' : ''}${o.K?.own ? ' kendi dokunuşu' : ''}${o.K?.heel ? ' topuk' : ''} hız ${Math.hypot(o.p.vx, o.p.vz).toFixed(1)} top ${Math.hypot(S.ball.vx, S.ball.vz).toFixed(1)} t${S.now.toFixed(2)} id${o.p.id}` });
  };
  window.__run = (steps) => {
    while (steps--) {
      const was = Math.max(0, g.stop), stood = was > 0 && g.ts < 0.05; window.__step(1); const S = g.S; for (const o of open) o.stops ??= g.stop > was && !stood; /* this one has stopped the clock, not its neighbour */ if (g.rp > 0 || g.busy || g.face) { out.lost += open.filter((o) => o.to !== 'miss').length; log.clear(); open.length = 0; continue; }
      const T = S.now + g.acc - STEP, held = g.ts < 0.05, W = g.w.ball, ball = [W.position.x, W.position.y - W.scale.x + BALL, W.position.z];      // the ball as it is drawn, at its true size
      for (const m of S.ps) {
        const K = m.kick; if (m.state === 'kick' && K?.done && !seen.has(K)) { seen.add(K); if (!struck.has(K) && !['throwin', 'gkthrow'].includes(K.kind)) open.push({ to: 'miss', p: m, K, clip: m.clip, T: S.now }); }
        if (m.state !== 'kick' && m.state !== 'dive' && !open.some((o) => o.p === m)) { log.delete(m.id); continue; }
        const A = g.A.a[m.id], L = log.get(m.id) ?? []; L.push({ T, held, ball, L: boot(A, 'L'), R: boot(A, 'R'), head: [at(A, 'head', 0, 0.02, 0), at(A, 'head', 0, 0.15, 0.01)], hand: [at(A, 'handL', 0.05, -0.06, 0), at(A, 'handR', -0.05, -0.06, 0)], trunk: [at(A, 'hips', 0, 0, 0), at(A, 'neck', 0, 0, 0)], x: A.x, z: A.z, f: A.f }); if (L.length > 60) L.shift(); log.set(m.id, L);
      }
      for (let i = open.length - 1; i >= 0; i--) if (T > open[i].T + STEP) judge(open.splice(i, 1)[0]);      // the clock runs again
    }
  };
};
await p.evaluate(probe); for (let t = 0; t < +sec; t += 5) await p.evaluate('__run(300)');
const o = await p.evaluate('__o'), mid = (a, u) => [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * u))] ?? 0, cm = (x) => (x * 100).toFixed(0).padStart(5);
for (const [to, name] of [['hit', 'VURUŞ: top gerçekten vuruldu'], ['miss', 'ISKA: top vurulmadı, temas sayılmaz (yalnız en yakın geçiş)'], ['save', 'KALECİ: eldiven ile top, temas karesinde (ayakla kurtarışta krampon)']]) {
  const all = o[to], by = {}; for (const h of all) (by[h.k] ??= []).push(h); console.log(`\n${name}\n${'boşluk, cm (eksi = değiyor)'.padEnd(30)}   n  orta  %95  en çok${to === 'hit' ? '   ayak m/s' : ''}`);
  for (const [k, L] of [...Object.entries(by).sort((x, y) => y[1].length - x[1].length), ['hepsi', all]]) if (L.length) console.log(k.padEnd(30), String(L.length).padStart(4), cm(mid(L.map((h) => h.gap), 0.5)), cm(mid(L.map((h) => h.gap), 0.95)), cm(mid(L.map((h) => h.gap), 1)), to === 'hit' ? mid(L.map((h) => h.v), 0.5).toFixed(1).padStart(10) : '');
  if (to !== 'miss') for (const h of all.filter((x) => x.gap > FAR).sort((x, y) => y.gap - x.gap)) { console.log('  uzak:', h.k, cm(h.gap), 'cm |', h.s); process.exitCode = 1; }
}
// a blow that stops the clock has to stop it at the contact: 0.12 s of standing still are 4 ms of the match
{ const held = [...o.hit, ...o.save].filter((h) => h.off >= 0), far = Math.max(0, ...held.map((h) => h.off)); console.log(`\nDURAKLAMA: ${held.length} vuruş ve kurtarışta saat durdu, duran kareler temastan en çok ${far.toFixed(1)} ms uzakta${o.lost ? `; sahne değiştiği için ölçülemeyen temas: ${o.lost}` : ''}`); if (far > 6) { console.log('  HATA: saat temas karesinde durmuyor'); process.exitCode = 1; } }
await b.close();
