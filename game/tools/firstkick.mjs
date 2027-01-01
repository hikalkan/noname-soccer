// node tools/firstkick.mjs - from the address to the kick-off in a real browser: a first visit, the same tab loaded again, and a first visit without KHR_parallel_shader_compile. Each time one Enter has to be enough, with the pitch in the picture and no error in the console.
// Prints how long it took, the longest main thread task and the number of shader programs. The clock judges nothing: a slow computer is slow, not broken. BASE = address of the game
import { chromium } from 'playwright-core';
const GAME = (process.env.BASE ?? 'http://localhost:5180/') + '?q=high&intro=0&yagmur=0', KHR = 'KHR_parallel_shader_compile', VIEW = { width: 1280, height: 720 };
/** ms after which nothing will come any more. Not a measure of speed: the game itself gives a driver a whole minute */
const HANG = 300000;
/** what WebGL complains about is only a warning for the browser. Slow reads and remarks of the shader compiler are no errors */
const GL = /INVALID_(ENUM|VALUE|OPERATION|FRAMEBUFFER)|OUT_OF_MEMORY|context.lost/i;
/** every line has a browser of its own, so its first visit finds no shaders of the one before */
const RUNS = [['', ['ilk giriş', 'yenileme']], [KHR, ['uzantısız ilk giriş']]];

// ---- these run in the page
const before = (hide) => {
  window.__tasks = []; new PerformanceObserver((l) => { for (const t of l.getEntries()) window.__tasks.push([t.startTime, t.duration]); }).observe({ type: 'longtask', buffered: true });
  addEventListener('keydown', (e) => { window.__enter ??= e.timeStamp; }, true); if (!hide) return;
  const P = WebGL2RenderingContext.prototype, ask = P.getExtension; P.getExtension = function (name) { return name === hide ? null : ask.call(this, name); };
};
/** the next three answer with the time since the page was asked for, as soon as it is so */
const menu = () => {
  if (window.__ready !== true || !document.querySelector('.ld').classList.contains('off')) return false;
  const go = document.querySelector('.tt .go'); return !go.closest('[hidden]') && go.getAttribute('aria-disabled') !== 'true' && document.activeElement === go && !__game.started && performance.now();
};
const kickoff = () => __game.started && !__game.busy && document.querySelector('.tt').hidden && ['kickoff', 'play'].includes(__game.S.phase) && performance.now();
/** the match runs: the ball may be kicked, or the computer has done it already */
const rolling = () => (__game.S.phase === 'play' || (__game.S.phase === 'kickoff' && __game.S.set?.ready)) && performance.now();
const state = (name) => { const g = __game; return { programs: g.r.info.programs.length, parallel: g.r.getContext().getExtension(name) !== null, tasks: window.__tasks, enter: window.__enter }; };
/** One picture, read in the frame that has drawn it: afterwards the browser has taken it away. The samples are places on the turf, wherever the lens is. The lens is still low behind the ball: men and chalk may cover many of them, a third in green is a pitch */
const look = () => new Promise((done) => requestAnimationFrame(() => {
  const g = __game, S = g.S, gl = g.r.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, px = new Uint8Array(W * H * 4), was = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING); let seen = 0, green = 0;
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.READ_FRAMEBUFFER, was);
  for (let x = -48; x <= 48; x += 6) for (let z = -30; z <= 30; z += 6) {
    const [u, v, on] = g.project(x, 0, z), i = Math.floor((u / innerWidth) * W), j = Math.floor((1 - v / innerHeight) * H); if (!on || i < 0 || i >= W || j < 0 || j >= H) continue;
    const o = (j * W + i) * 4; seen++; if (px[o + 1] > 24 && px[o + 1] > 1.1 * Math.max(px[o], px[o + 2])) green++;
  }
  done({ seen, green, size: `${W}x${H}`, quality: g.w.quality, error: gl.getError(), men: [0, 1].map((t) => S.ps.filter((p) => p.team === t && !p.off).length).join('-'), score: S.score.join('-') });
}));

// ---- and this out here
const check = (ok, what) => { if (!ok) throw new Error(what); }, sec = (ms) => (ms / 1000).toFixed(2) + ' sn';
/** the browser only tells of tasks from 50 ms on */
const longest = (tasks, from, to) => { const d = Math.max(0, ...tasks.filter(([at]) => at >= from && at < to).map(([, d]) => d)); return d ? Math.round(d) + ' ms' : '50 ms altı'; };

for (const [hide, names] of RUNS) {
  const err = []; let name = names[0], b, alarm; const broken = new Promise((_, no) => { alarm = no; }); broken.catch(() => {});
  const report = (text) => { err.push(text.slice(0, 800)); alarm(new Error('sayfa hata verdi')); };
  try {
    b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }); const p = await b.newPage({ viewport: VIEW });
    p.on('pageerror', (e) => report(e.stack || String(e))); p.on('crash', () => report('sayfa çöktü')); p.on('console', (m) => { if (m.type() === 'error' || GL.test(m.text())) report(m.text()); }); await p.addInitScript(before, hide);
    /** waits for as long as it takes, but not after an error */
    const until = async (what, f) => { try { return await (await Promise.race([broken, p.waitForFunction(f, null, { timeout: HANG })])).jsonValue(); } catch (e) { throw new Error(`${what}: ${e.message.split('\n')[0]}`); } };
    for (name of names) {
      if (name === names[0]) await p.goto(GAME, { waitUntil: 'commit' }); else await p.reload({ waitUntil: 'commit' });
      const ready = await until('menü hazır olmadı', menu), first = await p.evaluate(state, KHR); check(!hide || !first.parallel, `${KHR} kapatılamadı, yedek yol denenmedi`);
      await p.keyboard.press('Enter'); const kick = await until('tek Enter maça götürmedi', kickoff), runs = await until('başlama vuruşu hazır olmadı', rolling), s = await p.evaluate(look), last = await p.evaluate(state, KHR);
      check(!err.length, 'sayfa hata verdi'); check(!s.error, `WebGL hatası 0x${s.error.toString(16)}`); check(s.quality === 'high' && s.size === `${VIEW.width}x${VIEW.height}`, `görüntü ${s.size} ${s.quality}, beklenen 1280x720 high`);
      check(s.seen >= 12 && s.green >= s.seen / 3, `saha görünmüyor: ${s.seen} noktanın ${s.green} tanesi çim`); check(s.men === '11-11' && s.score === '0-0', `maç eşit başlamadı: oyuncu ${s.men}, skor ${s.score}`);
      console.log(`${name}: açılış ${sec(ready)} · Enter'dan başlama vuruşuna ${sec(kick - last.enter)} · en uzun ana iş açılışta ${longest(last.tasks, 0, ready)}, maça girişte ${longest(last.tasks, last.enter, runs)} · çizim programı ${first.programs}, maçta ${last.programs} · paralel derleme ${first.parallel ? 'var' : 'yok'} · çim ${s.green}/${s.seen}`);
    }
  } catch (e) { process.exitCode = 1; console.error(`BAŞARISIZ · ${name} · ${e.message}`); for (const t of new Set(err)) console.error('  ' + t); } finally { await b?.close(); }
}
console.log(process.exitCode ? 'açılış testi başarısız' : 'hata yok');
