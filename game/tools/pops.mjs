// node tools/pops.mjs [outDir] - the call-outs over the pitch (KARŞI KARŞIYA!, TAM İSABET!) in a real browser, frame by frame: one after another in one place, two at once, two places at once, a burst, the rim of the window, names, long words; five windows. BASE = address of the game
import { chromium } from 'playwright-core';
const out = process.argv[2], BASE = process.env.BASE ?? 'http://localhost:5180/', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }); let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, LONG = 'ÇOK GÜÇLÜ BİR VURUŞ, ÜSTELİK IĞDIRLI ŞÖHRETTEN!', A = 'KARŞI KARŞIYA!', B = 'TAM İSABET!';

/** in the page: the match keeps its own words to itself, ours come up where we want them, and every frame is written down */
const setup = () => {
  const G = window.__game, say = G.pop.bind(G), real = G.project.bind(G), man = () => G.S.ctrl; let spot = null; G.pop = () => {}; G.S.step = () => {}; /* nobody moves: no whistle and no goal wipes our words away */ G.project = (x, y, z) => (y === 2.5 && spot ? spot : real(x, y, z));
  /** list: [milliseconds, text, x, y] with x, y in parts of the window; without x over the man we play */
  window.__say = (list, ms) => new Promise((done) => {
    const F = [], t0 = performance.now(), todo = [...list], frame = () => {
      const t = performance.now() - t0; while (todo.length && todo[0][0] <= t) { const [, text, x, y] = todo.shift(); spot = x === undefined ? null : [x * innerWidth, y * innerHeight, true]; const at = spot ?? real(G.A.a[man().id].x, 2.5, G.A.a[man().id].z); say(text, man(), '#ffc531'); F.push({ say: text, t, y: at[1] }); spot = null; }
      const W = [...document.querySelectorAll('#hud .po')].filter((e) => !e.classList.contains('off')).map((e) => { const c = e.firstElementChild, s = getComputedStyle(c), m = new DOMMatrix(s.transform), q = new DOMMatrix(getComputedStyle(e).transform), k = Math.hypot(m.a, m.b) * Math.hypot(q.a, q.b), r = c.getBoundingClientRect(); return { text: c.textContent, o: +s.opacity, slam: Math.hypot(m.a, m.b), x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2, w: c.offsetWidth * k, h: c.offsetHeight * k, box: [r.left, r.top, r.right, r.bottom] }; });
      const tag = document.querySelector('#hud .tag:not(.off) b')?.getBoundingClientRect(); F.push({ t, W, tag: tag ? [tag.left, tag.top, tag.right, tag.bottom] : null }); if (t < ms) requestAnimationFrame(frame); else done(F);
    }; requestAnimationFrame(frame);
  });
};
/** do two words touch? They lean by the same 4 degrees, so they are compared along that line. The first instant, when a word falls into place, does not count */
const seen = (w) => w.o > 0.25 && w.slam < 1.12, touch = (p, q) => { const a = (-4 * Math.PI) / 180, dx = q.x - p.x, dy = q.y - p.y; return Math.abs(dx * Math.cos(a) + dy * Math.sin(a)) < (p.w + q.w) / 2 && Math.abs(dy * Math.cos(a) - dx * Math.sin(a)) < (p.h + q.h) / 2; };
const pics = (F) => F.filter((f) => f.W), clash = (F) => pics(F).filter((f) => f.W.some((p, i) => f.W.some((q, j) => j > i && seen(p) && seen(q) && touch(p, q)))).length, lines = (F) => Math.max(...pics(F).map((f) => f.W.length));
/** milliseconds a word could be read, and whether it came and went only once */
const read = (F, text) => { const L = pics(F); let ms = 0; for (let i = 1; i < L.length; i++) if (L[i].W.some((w) => w.text === text && w.o > 0.6)) ms += L[i].t - L[i - 1].t; return Math.round(ms); }, times = (F, text) => { let n = 0, on = false; for (const f of pics(F)) { const now = f.W.some((w) => w.text === text && w.o > 0.5); if (now && !on) n++; on = now; } return n; };
const inside = (F, W, H) => pics(F).every((f) => f.W.every((w) => w.slam > 1.04 || w.o < 0.7 || (w.box[0] >= -1 && w.box[2] <= W + 1 && w.box[1] >= -1 && w.box[3] <= H + 1)));

for (const [W, H] of [[1600, 900], [2560, 1080], [1024, 768], [960, 540], [390, 844]]) {
  console.log(`\n${W} x ${H}`); const c = await b.newContext({ viewport: { width: W, height: H } }), p = await c.newPage(), err = []; p.on('pageerror', (e) => err.push(String(e)));
  await p.goto(BASE + '?seed=3&draw=draw&time=evening&yagmur=0&intro=0'); await p.waitForFunction('window.__ready === true', null, { timeout: 60000 }); await p.keyboard.press('Enter', { delay: 80 }); for (let i = 0; i < 150 && !(await p.evaluate("__game.started&&__game.S.phase==='play'")); i++) { await p.keyboard.press('KeyS', { delay: 60 }); await p.waitForTimeout(150); }
  check('maç başladı', await p.evaluate("__game.started&&__game.S.phase==='play'")); await p.evaluate(setup); const say = async (list, ms = 1100) => { const F = await p.evaluate(([l, m]) => window.__say(l, m), [list, ms]); await p.waitForTimeout(1000); return F; };
  for (const gap of [450, 560, 700]) { const F = await say([[0, A, 0.5, 0.4], [gap, B, 0.51, 0.41]], gap + 1050), i = F.findIndex((f) => f.say === B); check(`${gap} ms sonra gelen, öncekinin yerini aynı karede alır`, i > 0 && F.slice(i).every((f) => !f.W || f.W.every((w) => w.text === B)) && clash(F) === 0 && read(F, A) > 250 && read(F, B) > 400 && times(F, B) === 1, `${read(F, A)} ve ${read(F, B)} ms okunur`); }
  { const F = await say([[0, A, 0.5, 0.45], [0, B, 0.5, 0.45]]); check('aynı anda aynı yerde: ikisi de okunur, üst üste binmez', clash(F) === 0 && read(F, A) > 400 && read(F, B) > 400 && lines(F) === 2, `${read(F, A)} ve ${read(F, B)} ms, çakışan kare ${clash(F)}`); if (out) { void p.evaluate(([l, m]) => window.__say(l, m), [[[0, A, 0.5, 0.45], [0, B, 0.5, 0.45]], 900]); await p.waitForTimeout(260); await p.screenshot({ path: `${out}/ileti_${W}x${H}.png` }); await p.waitForTimeout(1500); } }
  { const F = await say([[0, 'FAUL!', 0.2, 0.3], [0, B, 0.75, 0.6], [150, 'DEVAM!', 0.25, 0.7]], 1250); check('başka yerdekiler birbirini susturmaz', clash(F) === 0 && ['FAUL!', B, 'DEVAM!'].every((t) => read(F, t) > 400 && times(F, t) === 1), ['FAUL!', B, 'DEVAM!'].map((t) => read(F, t)).join(', ') + ' ms'); }
  { const T = ['ÇALIM!', 'RULET!', '4 PAS!', 'AŞIRTMA!', 'GÖKKUŞAĞI!', 'SİPER!'], F = await say(T.map((t, i) => [i * 90, t, 0.5, 0.5]), 1700); check('art arda altı ileti: en çok iki satır, sonuncusu okunur', lines(F) <= 2 && clash(F) === 0 && read(F, T[5]) > 400, `${lines(F)} satır, sonuncusu ${read(F, T[5])} ms`); }
  { const F = await say([[0, B, 0.5, 0.5], [300, B, 0.52, 0.5]], 1400); check('aynı ileti yinelenince tek kalır, baştan başlar', lines(F) === 1 && read(F, B) > 600, `${read(F, B)} ms`); }
  { let ok = true, worst = ''; for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1], [0.5, -0.2], [1.4, 0.5]]) { const F = await say([[0, 'FIRTINA HAZIR!', x, y]], 950); if (!inside(F, W, H) || read(F, 'FIRTINA HAZIR!') < 400) { ok = false; worst += ` ${x},${y}`; } } check('kenarda ve köşede pencereden taşmaz', ok, worst); }
  { const F = await say([[0, LONG, 0.9, 0.5]], 950), w = Math.max(...pics(F).flatMap((f) => f.W.filter(seen).map((q) => q.box[2] - q.box[0]))); check('uzun Türkçe ileti sığar', inside(F, W, H) && read(F, LONG) > 400, `${Math.round(w)} / ${W} piksel`); }
  { const F = await say([[0, B, 0.5, 0.5]], 950), y = F.find((f) => f.say).y, L = pics(F).flatMap((f) => f.W.filter(seen)); check('adamın üstünde durur, onu ve ayağındaki topu kapatmaz', L.every((w) => w.y + w.h / 2 <= y + w.h * 0.15 && w.y > y - w.h * 3)); }
  { // the name is over his head, the word over the name
    const F = await say([[0, B]], 950), f = pics(F).find((q) => q.tag && q.W[0] && q.W[0].slam < 1.01), w = f?.W[0], H0 = w ? w.y + w.h / 2 : 0; check('adını da örtmez', !f || f.tag[2] < w.box[0] || f.tag[0] > w.box[2] || H0 <= f.tag[1] + w.h * 0.3 || w.box[1] < w.h * 0.6, f ? `ad ${Math.round(f.tag[1])}, ileti altı ${Math.round(H0)}` : 'adam resimde değil'); }
  check('sayfada hata yok', !err.length, err.slice(0, 3).join(' | ')); await c.close();
}
await b.close(); console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
