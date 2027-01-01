// node tools/insight.mjs [outDir] - the match analysis in a real browser: whole short matches, opened at half-time and at the end with keyboard, mouse and pad, in all window sizes and both languages, and what Tab does while the ball is rolling. BASE = address of the game. Without a browser: tools/analysis.ts
// Nothing in here helps the match along: a match that was paused by anything but this test itself is not continued, and the focus is never set. If something does not come, it says at once how the game stands, what was pressed last and where the focus is, and the section ends there.
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const out = process.argv[2], BASE = process.env.BASE ?? 'http://localhost:5180/', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] }); let bad = 0, stuck = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'), SIZES = [[1024, 768], [1280, 720], [1366, 768], [1600, 900], [1920, 1080], [2560, 1080], [3440, 1440]];
/** the match is on and can be played */
const KICKED = "(S.phase==='play'||S.phase==='kickoff')";
/** ms: a simulation that has not moved for so long will not move any more, and a page that has not answered for so long is dead */
const STILL = 20000, SILENT = 15000;
/** s: how long the match may stand still by itself, a hard blow holds it for about 0.2, and how much of it is watched after a key */
const HITCH = 0.5, WATCH = 1.5;
/** what the rest of the section needs has not come. It has been counted and explained already */
class Halt extends Error {}
const line = (e) => String(e?.message ?? e).split('\n')[0];
const soon = (work) => { let t; return Promise.race([work, new Promise((_, no) => { t = setTimeout(() => no(new Error(`sayfa ${SILENT / 1000} saniyedir yanıt vermiyor`)), SILENT); })]).finally(() => clearTimeout(t)); };

/** a pad that exists only for the page */
const virtual = () => {
  const P = [null, null, null, null], up = () => ({ pressed: false, touched: false, value: 0 }), frames = (n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }); navigator.getGamepads = () => P.map((p) => p && { ...p, axes: [...p.axes], buttons: p.buttons.map((q) => ({ ...q })), timestamp: performance.now() });
  window.__pads = { plug: async (n) => { P[n] = { id: 'Sanal ' + n, index: n, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, up) }; await frames(3); }, tap: async (n, i) => { P[n].buttons[i] = { pressed: true, touched: true, value: 1 }; await frames(4); P[n].buttons[i] = up(); await frames(3); } };
};
/** Somebody who only looks: which keys were pressed and whether the browser got them, when the window lost the keyboard, when the match was paused, and between start() and read() whether it ran on */
const witness = () => {
  const trail = [], stops = []; let run = null, tabs = [], last = 0, was = false;
  const clock = () => { const S = window.__game?.S; return S ? `${S.period}. devre ${S.minute.toFixed(1)}' ${S.phase}` : 'yükleniyor'; }, note = (text, e) => { trail.push({ text, e, at: performance.now(), clock: clock() }); if (trail.length > 8) trail.shift(); };
  const told = (q) => `${q.text}${q.e && !q.e.defaultPrevented ? ' [tarayıcıya da gitti]' : ''} ${((performance.now() - q.at) / 1000).toFixed(1)} sn önce, ${q.clock}`;
  addEventListener('keydown', (e) => { if (e.code === 'Tab') tabs.push(e); if (!e.repeat) note((e.shiftKey && !e.code.startsWith('Shift') ? 'Shift+' : '') + e.code, e); }, true);
  addEventListener('blur', (e) => { if (e.target !== window) return; note('PENCERE ODAĞI GİTTİ'); if (run) run.away++; }, true); addEventListener('focus', (e) => { if (e.target === window) note('pencere odağı geldi'); }, true);
  /** nothing of the match itself holds it up: no close-up, no scene of the referee, no goal, no wipe */
  const open = (G) => G.started && !G.busy && !G.face && !G.seq && !G.cuts.length && G.still < 0 && /^(play|setpiece|kickoff|dead)$/.test(G.S.phase);
  const tick = (t) => {
    requestAnimationFrame(tick); const G = window.__game, dt = Math.min(0.1, Math.max(0, t - last) / 1000) /* a longer frame counts as much as it does for the game */; last = t; if (!G) return;
    if (G.paused !== was) { was = G.paused; if (was) stops.push(`${clock()}: ${trail.slice(-2).map(told).join(' → ') || 'hiçbir tuşa basılmadan'}`); } if (!run) return;
    const { now } = G.S, on = open(G); if (G.paused) run.paused += dt; run.still = on && now === run.now ? run.still + dt : 0; run.gap = Math.max(run.gap, run.still); if (on) { run.open += dt; run.sim += Math.max(0, now - run.now); } run.now = now;
  }; requestAnimationFrame(tick);
  window.__seen = {
    stops, open: () => open(window.__game), trail: () => trail.map(told), start: () => { tabs = []; run = { now: window.__game.S.now, /** s */ open: 0, sim: 0, still: 0, gap: 0, paused: 0, /** times */ away: 0 }; },
    /** `loose` = presses of Tab that were left to the browser */ read: () => ({ ...run, tabs: tabs.length, loose: tabs.filter((e) => !e.defaultPrevented).length }),
  };
};
/** how the game stands, for somebody who wants to know why it does not go on */
const state = () => {
  const G = window.__game, words = (e) => (e?.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40), trail = window.__seen?.trail() ?? []; if (!G) return [`oyun kurulmadı, sayfada: "${words(document.querySelector('.ld .m') ?? document.body)}"`, `son olaylar: ${trail.join(' | ') || 'yok'}`];
  const S = G.S, e = document.activeElement, pn = document.querySelector('.pn'), app = document.getElementById('app'), scene = [G.busy && 'perde', G.face && 'yakın plan', G.seq && 'gol', G.cuts.length && `${G.cuts.length} sahne`, G.later.length && `${G.later.length} bekleyen iş`].filter(Boolean).join(', ');
  return [
    `oyun: ${!G.started ? 'başlık ekranında' : G.paused ? 'DURAKLATILDI' : 'sürüyor'} · ${S.phase} ${S.phaseT.toFixed(1)} sn · ${S.period}. devre ${S.minute.toFixed(1)}' · ${S.score.join('-')}${S.phase === 'half' ? ` · sırada ${S.next}` : ''}${S.so ? ` · seri ${S.so.kicks.map((k) => k.filter(Boolean).length).join('-')} ${S.so.stage}` : ''}${S.set ? ` · ${S.set.kind}, takım ${S.set.team}, ${S.set.ready ? 'hazır' : 'hazır değil'}` : ''} · simülasyon ${S.now.toFixed(1)} sn`,
    `ekran: ${pn.classList.contains('off') ? 'panel yok' : `panel "${words(pn.querySelector('h3'))}" [${[...pn.querySelectorAll('button')].map(words).join(', ')}]`} · analiz ${G.analysis.on ? 'açık' : 'kapalı'}${G.desk.on ? ' · F8 notu açık' : ''}${G.keys.on ? ' · tuş düzenleyici açık' : ''} · ${scene || 'sahne yok'}${app.scrollLeft || app.scrollTop ? ` · SAYFA KAYMIŞ ${app.scrollLeft}x${app.scrollTop}` : ''}`,
    `odak: ${!e || e === document.body ? 'hiçbir düğmede değil' : `${e.tagName.toLowerCase()} "${words(e)}"`} · pencere ${document.hasFocus() ? 'odakta' : 'ODAKTA DEĞİL'}, ${document.visibilityState} · oynayanlar: ${G.ctl.playing.map((s) => `${s.kb ? 'klavye' : ''}${s.pad >= 0 ? ` kumanda ${s.pad}` : ''}${s.ready ? '' : 'KUMANDASIZ'}`.trim()).join(', ')}`,
    `son olaylar: ${trail.join(' | ') || 'yok'}`, `duraklamalar: ${window.__seen.stops.join(' | ') || 'yok'}`,
  ];
};
/** a fresh visitor, and tools/bot.js as the first player */
const visit = async () => {
  const c = await b.newContext({ locale: 'tr-TR', viewport: { width: 1600, height: 900 } }), p = await c.newPage(), err = []; p.on('pageerror', (e) => err.push(String(e))); p.on('console', (m) => m.type() === 'error' && err.push(m.text())); await p.addInitScript(witness); await p.addInitScript(virtual);
  const g = {
    p, err, /** pauses this test has asked for */ asked: 0, go: async (query) => { await p.goto(BASE + '?yagmur=0&intro=0&' + query); await p.waitForFunction('window.__ready === true', null, { timeout: 60000 }); },
    get: (f) => soon(p.evaluate(`(()=>{const G=__game,S=G.S,A=G.analysis;return ${f}})()`)), until: (f, ms = 20000) => p.waitForFunction(`(()=>{const G=__game,S=G.S,A=G.analysis;return ${f}})()`, null, { timeout: ms }).then(() => true, () => false), key: async (k) => { await p.keyboard.press(k, { delay: 60 }); await p.waitForTimeout(80); }, tap: (n, i) => soon(p.evaluate(([n, i]) => window.__pads.tap(n, i), [n, i])), calm: () => p.waitForTimeout(350),
    /** held down until the keyboard repeats it, then let go. If it is down already it only goes on */ hold: async (k, n = 12) => { for (let i = 0; i < n; i++) { await p.keyboard.down(k); await p.waitForTimeout(35); } await p.keyboard.up(k); await p.waitForTimeout(80); },
    shot: async (n) => { if (out) { await p.waitForTimeout(250); await p.screenshot({ path: `${out}/insight_${n}.png` }); } }, focus: () => p.evaluate("document.activeElement?.textContent ?? ''"), panel: () => p.evaluate("(()=>{const e=document.querySelector('.pn');return !e.classList.contains('off')&&getComputedStyle(e).opacity>.9})()"),
    /** a check the rest of the section stands on */
    must: async (name, ok, info = '') => { check(name, ok, info); if (ok) return; await g.tell(); throw new Halt(name); },
    tell: async () => { for (const l of await soon(p.evaluate(state)).catch((e) => [line(e)])) console.log(`      ${l}`); await g.shot(`takildi_${++stuck}`).catch(() => {}); },
    /** The match goes on until something is so: '' = it is, otherwise why it never will be. Scenes are skipped, the bot plays, a second person only takes his restarts. Panels are nobody's business in here, whoever waits for one has to say so */
    play: async (f, ms = 240000) => {
      let now = -1, moved = Date.now(); for (const t = Date.now(); Date.now() - t < ms; ) {
        const q = await g.get(`(e=>({hit:!!(${f}),paused:G.paused,panel:e.classList.contains('off')?'':e.querySelector('h3')?.textContent||'adsız',now:S.now,skip:S.phase==='goal'||!!G.face||G.cuts.length>0,serve:(S.phase==='setpiece'||S.phase==='kickoff')&&!!S.set&&S.who(S.set.taker)?.seat===1}))(document.querySelector('.pn'))`);
        if (q.hit) return ''; if (q.paused) return 'maç duraklatılmış'; if (q.panel) return `"${q.panel}" paneli bekliyor`; if (q.now !== now) { now = q.now; moved = Date.now(); } else if (Date.now() - moved > STILL) return `simülasyon ${STILL / 1000} saniyedir duruyor`;
        if (q.skip) await p.keyboard.press('Enter'); else if (q.serve) await g.tap(0, 0); await p.waitForTimeout(150);
      } return `${ms / 1000} saniyede olmadı`;
    },
    reach: async (name, f, ms) => { const why = await g.play(f, ms); await g.must(name, !why, why); },
    /** To the last whistle. A level score may go on: extra time, its break, kicks from the mark, and each of them waits behind a panel of its own */
    finish: async () => {
      for (;;) { const why = await g.play("S.phase==='full'||S.phase==='half'"); if (why) await g.must('maç sonu gelir', false, why); if (await g.get("S.phase==='full'")) return; const next = await g.get('S.next'); await g.must(`beraberlik: ${next} paneli gelir`, await g.ready()); await g.calm(); await g.key('Enter'); await g.must(`ENTER sürdürür: ${next}`, await g.until("S.phase!=='half'")); }
    },
    /** something is pressed while the ball is in play, and the match must not notice: no pause, no lost focus, no hitch */
    live: async (name, act) => {
      const before = await g.play('__seen.open()'); if (before) await g.must(name, false, before); await g.get('__seen.start()'); await act(); const on = await g.get('A.on'), from = await g.get('__seen.read().open'), why = await g.play(`__seen.read().open>${from + WATCH}`, 60000), r = await g.get('__seen.read()');
      await g.must(name, !why && !on && r.tabs > 0 && !r.loose && !r.away && !r.paused && r.sim > 0 && r.gap < HITCH, [`${r.open.toFixed(1)} sn oyunda simülasyon ${r.sim.toFixed(1)} sn ilerledi`, `en uzun duraksama ${Math.round(r.gap * 1000)} ms`, r.loose && `${r.loose}/${r.tabs} Tab tarayıcıya gitti`, r.away && 'pencere odağı gitti', on && 'analiz açıldı', why].filter(Boolean).join(', '));
    },
    ready: () => g.until("!!document.querySelector('.ma-go')&&!document.querySelector('.pn').classList.contains('off')"),
    end: async () => { const stops = await soon(p.evaluate("window.__game ? __seen.stops : ['oyun hiç açılmadı']")).catch((e) => [line(e)]); check('maç kendiliğinden hiç duraklamadı', stops.length === g.asked, stops.length === g.asked ? '' : stops.join(' | ')); check('sayfada hata yok', !err.length, [...new Set(err)].slice(0, 3).join(' | ')); await c.close(); },
  }; return g;
};
/** One visit from beginning to end. Whatever happens in it, the next one has its turn and the count at the end is right */
const section = async (title, query, run) => {
  console.log(`\n${title}`); const g = await visit(); try { await g.go(query); await run(g); } catch (e) { if (!(e instanceof Halt)) { check('bölüm sonuna kadar gider', false, line(e)); await g.tell(); } console.log('  … bu bölümün kalan denetimleri yapılamadı'); } await g.end();
};
/** What does not fit into the window, is cut off, or lies over something else; '' = nothing. The page itself says how large everything is */
const untidy = () => {
  const box = document.querySelector('.ma'), W = innerWidth, H = innerHeight, L = [], name = (e) => `${e.className?.baseVal ?? e.className} ${(e.textContent ?? '').slice(0, 24)}`; if (!box) return 'analiz ekranı açık değil'; if (box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1) L.push(`taşma ${box.scrollWidth}x${box.scrollHeight}`);
  for (const e of box.querySelectorAll('header *,.pitch,.legend>span,.info *,.lh *,.plot,.ticks span,.cap *,.note')) { const r = e.getBoundingClientRect(); if (r.width && (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1)) L.push('dışarıda: ' + name(e)); }
  for (const e of box.querySelectorAll('.ttl h2,.name b,.side p,.res b,.said b,dt,dd')) if (e.scrollWidth > e.clientWidth + 2) L.push('kesik: ' + name(e)); const R = (s) => box.querySelector(s).getBoundingClientRect(), over = (a, c) => a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1, pairs = [['.ttl h2', '.vs'], ['.vs', '.shut'], ['.map', '.aside'], ['.main', '.push'], ['.push', '.note'], ['.info dl', '.lh']];
  for (const [a, c] of pairs) if (box.querySelector(a) && over(R(a), R(c))) L.push(`${a} ile ${c} üst üste`); const f = R('.pitch'), rows = box.querySelector('.list').clientHeight / (box.querySelector('.row')?.offsetHeight ?? 1e9); if (f.height < H * 0.38) L.push(`saha küçük ${f.height | 0}`); if (rows < 4 && box.querySelectorAll('.row').length > 4) L.push(`listede ${rows.toFixed(1)} satır`); return L.join(' | ');
};
const same = "[0,1].every(t=>A.book.shots.filter(s=>s.team===t).length===S.stats.shots[t]&&A.book.goals.filter(q=>q.team===t).length===S.score[t]&&document.querySelectorAll('.ma .side')[t].textContent.includes(S.stats.shots[t]+' şut, '+S.stats.on[t]+' isabetli'))&&document.querySelector('.ma .res').textContent.startsWith(S.score.join(' - '))";

await section('1. TEK KİŞİ  klavye ve fare, devre arası ve maç sonu', 'mode=single&rakip=1&sure=45', async (g) => {
  const { p } = g; await g.key('Enter'); await g.must('ENTER maçı başlatır', await g.until(KICKED)); await p.evaluate(BOT); await g.reach('devre arası gelir', "S.phase==='half'"); await g.must('panel gelince düğme de gelir', await g.ready()); await g.calm(); const first = await g.focus(); await g.shot('devre_panel'); check('maçta ekran için sayfada hiçbir şey yok', !(await g.get("document.querySelectorAll('.ma').length")));
  await g.key('Tab'); await g.must('Tab açar, sayılar panelinkiyle aynı', (await g.get('A.on')) && (await g.get(same)), await g.get("S.stats.shots.join('-')+' şut, '+S.score.join('-')")); for (const [w, h] of SIZES) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250); const u = await p.evaluate(untidy); check(`${w}x${h} taşma ve üst üste binme yok`, !u, u); await g.shot(`devre_${w}x${h}`); } await p.setViewportSize({ width: 1600, height: 900 });
  const info = () => p.textContent('.ma .info'), n = await p.locator('.ma .row').count(); if (n > 1) { const a = await info(); await g.key('ArrowDown'); check('oklar gezer', (await info()) !== a); const m = p.locator('.ma .pitch .mark').last(), r = await m.boundingBox(); await p.mouse.move(r.x + r.width / 2, r.y + r.height / 2); check('fare seçer', (await p.locator('.ma .row.on').count()) === 1); await g.shot('fare'); }
  await g.key('Enter'); await g.must('ENTER kapatır, 2. yarı başlamaz, odak eski yerinde', !(await g.get('A.on')) && (await g.get("S.phase==='half'")) && (await g.focus()) === first && !(await g.get("document.querySelectorAll('.ma').length")), first); await g.calm(); await p.waitForTimeout(300); check('panel yeniden görünür', await g.panel()); await p.click('.ma-go'); await g.must('düğme açar', await g.get('A.on')); await p.click('.ma .shut'); check('KAPAT kapatır', !(await g.get('A.on')) && (await g.focus()) === first); await g.calm(); await g.key('Tab'); await g.key('Escape'); check('Esc kapatır', !(await g.get('A.on')) && (await g.get("S.phase==='half'")));
  await g.calm(); await g.key('Enter'); await g.must('sonraki ENTER 2. yarıyı başlatır', await g.until(`S.period===2&&${KICKED}`)); await g.live('maç sürerken Tab açmaz, maç durmadan sürer', () => g.key('Tab')); await g.live('basılı tutulan Tab da maçı durdurmaz', () => g.hold('Tab'));
  await g.finish(); await g.get('__seen.start()'); await g.key('Tab'); const early = await g.get('__seen.read()'); check('düdükle panel arasında Tab bir şey açmaz, odağı kaçırmaz', early.tabs === 1 && !early.loose && !early.away && !(await g.get('A.on'))); await g.must('maç sonu gelir', (await g.ready()) && (await g.get("S.phase==='full'")));
  await g.calm(); await g.key('Tab'); await g.must('maç sonunda da açılır, sayılar aynı', (await g.get('A.on')) && (await g.get(same))); await g.shot('sonuc'); const u = await p.evaluate(untidy); check('taşma yok', !u, u); await g.key('Escape'); await g.calm(); await g.key('Enter'); await g.must('rövanş boş defterle başlar', await g.until(`S.period===1&&${KICKED}&&S.time<8&&A.book.shots.length===S.stats.shots[0]+S.stats.shots[1]`));
});

await section('2. KARŞILIKLI, KUMANDA, İNGİLİZCE', 'mode=versus&rakip=2&sure=30&lang=en', async (g) => {
  const { p } = g; await p.evaluate(() => window.__pads.plug(0)); await p.waitForTimeout(200); await g.tap(0, 0); await g.must('A maçı başlatır', await g.until(`G.started&&${KICKED}`)); await p.evaluate(BOT); await g.reach('devre arası gelir', "S.phase==='half'"); await g.must('panel gelir', await g.ready()); await g.calm(); await g.shot('versus_panel'); check('düğmede Y yazar', /Y$/.test(await p.textContent('.ma-go')), await p.textContent('.ma-go'));
  await g.tap(0, 3); await g.must('Y açar, P1 ve P2 adları görünür', (await g.get('A.on')) && (await p.evaluate("[...document.querySelectorAll('.ma .name .who')].filter(e=>e.offsetWidth).map(e=>e.textContent).join()")) === 'P1,P2'); await g.tap(0, 13); await g.shot('versus_en'); const words = await p.textContent('.ma'); check('İngilizce', /MATCH ANALYSIS/.test(words) && /not real football data/.test(words)); for (const [w, h] of SIZES.slice(0, 3)) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(250); const u = await p.evaluate(untidy); check(`${w}x${h} İngilizce de sığar`, !u, u); }
  await g.tap(0, 0); await g.must('A kapatır, 2. yarı başlamaz', !(await g.get('A.on')) && (await g.get("S.phase==='half'"))); await g.calm(); await g.tap(0, 0); await g.must('sonraki A başlatır', await g.until(`S.period===2&&${KICKED}`)); await g.live('iki kişi oynarken de Tab maçı durdurmaz', () => g.key('Tab'));
  // from the match into the pause panel: what is still down belongs to the match, what is pressed there to the panel
  const at = (n) => g.get(`document.activeElement===document.querySelectorAll('.pn button')[${n}]`); await p.keyboard.down('Tab'); await g.tap(0, 9); await g.must('START duraklatır', await g.get('G.paused')); g.asked++; await g.hold('Tab', 8); check('maçtan basılı kalan Tab panelde gezmez', (await at(0)) && !(await g.get('A.on')));
  await g.key('Tab'); check('panelde basılan Tab sonraki düğmeye geçer', (await at(1)) && !(await g.get('A.on')), await g.get("(e=>e.scrollLeft||e.scrollTop?`dikkat, sayfa ${e.scrollLeft}x${e.scrollTop} kaydı`:'')(document.getElementById('app'))")); await g.tap(0, 9); await g.must('START sürdürür', await g.until('!G.paused')); await g.reach('maç yeniden sürer', '__seen.open()');
  // the way out of the page that is left to the browser. If it really leads out, the match has to wait
  await g.get('__seen.start()'); await g.key('Shift+Tab'); await g.calm(); const r = await g.get('__seen.read()'), stood = await g.get('G.paused'); if (stood && r.away) g.asked++; check('Shift+Tab tarayıcınındır, odak gerçekten giderse maç duraklar', r.tabs === 1 && r.loose === 1 && stood === r.away > 0, `pencere odağı ${r.away ? 'gitti' : 'gitmedi'}, maç ${stood ? 'duraklatıldı' : 'sürüyor'}`); if (stood) { await g.key('Escape'); await g.must('Esc sürdürür', await g.until('!G.paused')); }
});
await b.close(); console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
