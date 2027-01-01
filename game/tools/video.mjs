// node tools/video.mjs [outDir] - the last goal as a video file in a real Chrome with real encoders: off and on, a struck shot, picture and sound in step, goals one after the other, pauses, a long match, full time, pads, muted, no support. BASE = address of the game, ONLY=1,4 = some parts. outDir gets every film, a sheet of pictures of each, screenshots and videolar.json
//   A part is made of blocks. Each has a page of its own; what has to be there before the next step makes sense is asked for with need(), pause(), resume() and play(), and if it is not, the block ends at once and says what the match, the panel and the focus were up to
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { texts } from '../src/video/words.ts';
import { read } from './webm.mjs';
const out = process.argv[2], only = process.env.ONLY?.split(','), BASE = process.env.BASE ?? 'http://localhost:5180/', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] }), T = texts('tr'), films = []; let bad = 0; if (out) mkdirSync(out, { recursive: true });
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, near = (a, b, d) => Math.abs(a - b) <= d, f2 = (x) => (x ?? NaN).toFixed(2), brief = (e) => String(e?.message ?? e).split('\n')[0];

/** pads that exist only for the page, as in tools/localpad.mjs, and a count of everything that could cost something or look at more than the game */
const virtual = () => {
  const P = [null, null, null, null], up = () => ({ pressed: false, touched: false, value: 0 }), frames = (n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }); navigator.getGamepads = () => P.map((p) => p && { ...p, axes: [...p.axes], buttons: p.buttons.map((q) => ({ ...q })), timestamp: performance.now() });
  window.__pads = { plug: async (n) => { P[n] = { id: 'Sanal ' + n, index: n, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, up), vibrationActuator: { playEffect: async () => 'complete', reset: async () => 'complete' } }; await frames(3); }, tap: async (n, i) => { P[n].buttons[i] = { pressed: true, touched: true, value: 1 }; await frames(4); P[n].buttons[i] = up(); await frames(3); } };
  const n = (window.__made = { VideoEncoder: 0, AudioEncoder: 0, VideoFrame: 0, AudioWorkletNode: 0, MediaRecorder: 0, asked: 0 }); for (const k of Object.keys(n)) if (window[k]) window[k] = class extends window[k] { constructor(...a) { super(...a); n[k]++; } };
  for (const [o, k] of [[navigator.mediaDevices, 'getUserMedia'], [navigator.mediaDevices, 'getDisplayMedia'], [HTMLCanvasElement.prototype, 'captureStream']]) if (o?.[k]) o[k] = () => { n.asked++; throw new Error(k); };
};

// ------------------------------------------------------------------ what is going on
/** read in the page: the match, the panel and its focus, the recorder */
const look = () => {
  const G = window.__game, S = G.S, V = G.video, q = G.seq, pn = document.querySelector('.pn'), open = !pn.classList.contains('off'), buttons = open ? [...pn.querySelectorAll('button')] : [];
  return {
    phase: S.phase, at: S.time, period: S.period, score: S.score.join('-'), started: G.started, paused: G.paused, desk: G.desk.on, busy: G.busy, face: !!G.face, told: !q ? '' : G.rp ? `tekrar ${G.rp}. açı` : `sevinç ${q.t.toFixed(1)} sn`,
    /** somebody at the keyboard has to take it */ restart: (S.phase === 'setpiece' || S.phase === 'kickoff') && !!S.set && !!S.who(S.set.taker),
    /** what only grows while something moves */ clock: G.time, tick: S.tick, reel: V.t, /** seconds of film since everybody was put in his place */ scene: V.t - V.since,
    film: V.clip ? 'hazır' : V.goal ? 'tamamlanıyor' : V.missed ? 'kaçtı' : 'yok', on: V.on, menu: open ? pn.querySelector('h3').textContent : '', buttons: buttons.map((e) => e.textContent), focus: buttons.find((e) => e === document.activeElement)?.textContent ?? '',
  };
};
/** why the match cannot get on by itself. '' = it runs */
const halted = (q) => (!q.started ? 'başlamamış' : q.desk ? 'not ekranı açık' : q.paused ? 'duraklatılmış' : q.phase === 'half' ? 'devre arası' : q.phase === 'full' ? 'bitmiş' : q.menu ? 'panel açık' : '');
/** all of it in one line. `from` = how it was when the waiting began */
const describe = (q, from) => [
  `durum: ${[q.phase, q.told, halted(q)].filter(Boolean).join(', ')}, ${q.at.toFixed(1)}. sn, ${q.period}. devre, ${q.score}`,
  from && `ilerleme: oyun saati +${(q.clock - from.clock).toFixed(1)} sn, adım +${q.tick - from.tick}, film +${(q.reel - from.reel).toFixed(1)} sn`,
  `kayıt: ${q.on ? 'açık' : 'kapalı'}, son film ${q.film}`, `menü: ${q.menu ? `${q.menu} [${q.buttons.join(' | ')}]` : 'kapalı'}`, `seçim: ${q.focus || 'yok'}`,
].filter(Boolean).join(' · ');
/** what the next step needs is not there */
class Stuck extends Error {}

/** the panel of hud.ts is on the screen */
const OPEN = "!document.querySelector('.pn').classList.contains('off')";
/** the keeper is out of the way and the ball is rolling: it crosses the line a moment later */
const ROLLING = "(()=>{const S=__game.S,d=S.dir[0],x=S.goalX(0),b=S.ball,k=S.gk(1);k.x=x-d*2;k.z=9;b.owner=null;b.shot=null;b.last=S.ps[9];b.x=x-d*7;b.y=.6;b.z=0;b.vx=d*24;b.vy=1;b.vz=0})()";

/** What the flash is measured against. Boots, net and heart knock as hard as a post, so loudness does not tell whose knock it is. The take of the post itself gets a note on top, at a pitch that is nearly empty in a match.
 *  Two more with pitches of their own, `away` seconds before and behind it, are out of step on purpose: they show that the measuring does find a sound that is early or late. `secs` = length of a note */
const NOTE = { secs: 0.05, away: 0.2, hz: { early: 7800, post: 9200, late: 10600 } };
/** seconds before the goal in which its shot has begun: a shot before that one, which did not go in, is longer ago */
const SHOT = 4.5;
/** Read in the page: the early note now, then flash, post and its note together, then the late one. onPlay is called in the same breath as the take starts, so note and knock begin on the same sample, and without a knock there is no note.
 *  __beat = when each was started on the clock of the sound */
const beat = ({ secs, away, hz }) => {
  const G = window.__game, s = G.snd, c = s.c, at = (window.__beat = {}), note = (name, t) => { const n = Math.round(secs * c.sampleRate), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), o = c.createBufferSource(); for (let i = 0; i < n; i++) d[i] = 0.3 * Math.sin((2 * Math.PI * hz[name] * i) / c.sampleRate) * Math.min(1, i / 200, (n - i) / 200); o.buffer = b; o.connect(s.sfx); o.start(t); at[name] = t; };
  note('early', c.currentTime); setTimeout(() => { const was = s.onPlay; s.onPlay = (kind, _, t) => { if (kind === 'post') { note('post', t); note('late', t + away); } }; G.flash = 1; G.flashC.set('#ffffff'); s.post(0); s.onPlay = was; }, away * 1000);
};

/** the page of the block that is running */
let page = null;
/** a fresh visitor opens the game. `before` runs in the page before the game does */
const open = async (query, before) => {
  const c = await b.newContext({ locale: 'tr-TR', viewport: { width: 1600, height: 900 }, acceptDownloads: true }), p = await c.newPage(), err = [], away = [], home = new URL(BASE).origin; let loads = 0; p.on('download', () => loads++); p.on('pageerror', (e) => err.push(String(e))); p.on('console', (m) => (m.type() === 'error' || /gol videosu/.test(m.text())) && err.push(m.text())); p.on('request', (r) => { if (!r.url().startsWith(home) && !/^(blob|data):/.test(r.url())) away.push(r.url()); }); await p.addInitScript(virtual); if (before) await p.addInitScript(before);
  const inGame = (f) => `(()=>{const G=__game,S=G.S,V=G.video;return ${f}})()`, waitFor = (f, ms) => p.waitForFunction(inGame(f), null, { timeout: ms }).then((h) => h.jsonValue(), (e) => { if (e.name === 'TimeoutError') return false; throw e; });
  const g = (page = {
    p, get loads() { return loads; }, get: (f) => p.evaluate(inGame(f)), look: () => p.evaluate(look), wait: (ms) => p.waitForTimeout(ms), key: (k) => p.keyboard.press(k, { delay: 60 }), pad: (f, ...a) => p.evaluate(([f, a]) => window.__pads[f](...a), [f, a]), shot: async (n) => { if (out) await p.screenshot({ path: join(out, `ekran_${n}.png`) }); },
    panel: () => p.evaluate("(()=>{const e=document.querySelector('.pn');return e.classList.contains('off')?'':e.querySelector('h3').textContent+' ['+[...e.querySelectorAll('button')].map(b=>(b===document.activeElement?'>':'')+b.textContent).join(' | ')+']'})()"), chip: () => p.evaluate("(()=>{const e=document.querySelector('.gv');return e.classList.contains('off')?'':[...e.children].slice(1).map(x=>x.textContent).filter(Boolean).join(' · ')})()"), line: () => p.evaluate("document.querySelector('.pn:not(.off) .gv-line')?.textContent??''"),

    // ---- waiting: until() answers a question, need() is a condition for everything after it
    stuck: async (what, from) => new Stuck(`${what} · ${describe(await g.look(), from)}`),
    until: async (f, ms = 20000) => !!(await waitFor(`!!(${f})`, ms)),
    /** A match that stands still brings nothing any more: then there is no waiting. `still` = it is meant to stand */
    need: async (f, what, ms = 20000, still = false) => { const from = await g.look(); if ((await waitFor(`(${f})?'ok':${still ? 'false' : "(!G.started||G.paused||G.desk.on)&&'halted'"}`, ms)) !== 'ok') throw await g.stuck(what, from); },
    clip: (ms = 9000) => g.need('!!V.clip', 'golün filmi tamamlanmadı', ms),

    // ---- the pause. ESC and START close it from any button, ENTER presses the one that has the focus
    pause: async (press = () => g.key('Escape')) => { const from = await g.look(); if (halted(from)) throw await g.stuck('duraklatılacak maç yok'); await press(); if (!(await g.until(`G.paused&&${OPEN}`, 3000))) throw await g.stuck('maç duraklamadı', from); },
    resume: async (press = () => g.key('Escape')) => { const from = await g.look(); if (!from.paused || !from.menu) throw await g.stuck('sürdürülecek duraklatma yok'); await press(); if (!(await g.until(`!G.paused&&!(${OPEN})`, 3000))) throw await g.stuck('maç sürmedi', from); },
    /** with the arrows to a button */ walk: async (name) => { for (let i = 0; i < 12; i++) { if ((await g.look()).focus.startsWith(name)) return; await g.key('ArrowRight'); } throw await g.stuck(`okla ${name} düğmesine gelinemedi`); },
    /** does ENTER on DEVAM go on with the match? */ enter: async () => { if ((await g.look()).focus !== 'DEVAM') return false; await g.key('Enter'); return g.until(`!G.paused&&!(${OPEN})`, 3000); },

    // ---- playing
    /** from the title into open play */ begin: async () => { await g.key('Enter'); await g.play(); },
    /** open play, whatever it takes: kick-offs and restarts are played with S. A goal is told to its end. `ms` = as long as one and the same phase may last */
    play: async (ms = 40000) => {
      const from = await g.look(); for (let phase = '', since = 0; ; ) {
        const q = await g.look(), now = Date.now(); if (halted(q)) throw await g.stuck('oyun kendiliğinden açılamaz', from); if (q.phase === 'play' && !q.busy && !q.face) return;
        if (q.phase !== phase) { phase = q.phase; since = now; } else if (now - since > ms) throw await g.stuck(`${ms / 1000} saniyede oyun açılmadı`, from); if (q.restart) await g.key('KeyS'); await g.wait(120);
      }
    },
    /** so many seconds of the film's own time: nothing but play, or whatever comes. Whoever scores meanwhile is told to its end */
    roll: async (secs) => {
      await g.need('V.cam&&!V.cam.held&&V.t>=0', 'kayıt başlamadı', 15000); const from = await g.look();
      for (const t = Date.now(); Date.now() - t < 120000; ) { await g.play(); if ((await g.look()).scene >= Math.max(0, from.scene) + secs) return; await g.wait(150); } throw await g.stuck(`${secs} saniyelik oyun toplanmadı`, from);
    },
    /** A goal, as soon as `ready` says so. Somebody may still get a foot in, then once more. Returns how many seconds of film the scene had just before */
    tapIn: async (ready = () => g.play()) => {
      const from = await g.look(); for (let i = 0; i < 3; i++) { await ready(); const { scene } = await g.look(), n = await g.get('S.score[0]'); await p.evaluate(ROLLING); if (await g.until(`S.phase==='goal'&&S.score[0]>${n}`, 6000)) return scene; console.log(`    top ağa gitmedi, yeniden · ${describe(await g.look())}`); } throw await g.stuck('gol olmadı', from);
    },
    /** what the button gives, stored under a name of its own, if it has one. Unless it is pressed in another way, the panel has to be open */
    take: async (name, press = () => p.locator('.pn button', { hasText: T.button }).click({ timeout: 5000 })) => {
      if (!(await g.get('!!V.clip'))) throw await g.stuck('indirilecek film yok'); const pre = await g.get('V.clip.pre'), line = await g.line(), [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), press()]).catch(async (e) => { throw await g.stuck(`indirme başlamadı, ${brief(e)}`); }), file = await d.path(); if (out && name) copyFileSync(file, join(out, `${name}.webm`)); return { file: d.suggestedFilename(), pre, line, data: readFileSync(file) };
    },
    end: async () => { check('sayfada hata yok, dışarıya istek yok, ekran, mikrofon, kamera istenmez', !err.length && !away.length && !(await p.evaluate('__made.asked+__made.MediaRecorder')), [...err, ...away].slice(0, 3).join(' | ')); await c.close(); },
    /** the block has ended before its time: what there is to know. `said` = how the match stood is known already */
    report: async (name, said) => { if (!said) console.log(`    ${await g.look().then(describe, (e) => `sayfa cevap vermiyor, ${brief(e)}`)}`); if (err.length || away.length) console.log(`    sayfadan: ${[...err, ...away].slice(0, 3).join(' | ')}`); await g.shot(name).catch(() => {}); },
  });
  await p.goto(BASE + '?seed=3&yagmur=0&intro=0&' + query); await p.waitForFunction('window.__ready === true', null, { timeout: 60000 }); return g;
};

/** Plays the file in Chrome and takes it apart: the video element as a visitor would use it, every single picture through the decoder, the whole sound. `note` = the notes of beat() are in it, look for them in the shot */
let bench = null;
const inspect = async (name, { data, pre, line, file }, note) => {
  const m = read(new Uint8Array(data)); if (!bench) { bench = await (await b.newContext({ viewport: { width: 1000, height: 700 } })).newPage(); await bench.goto(BASE + 'assets/sound.json'); } const blocks = m.blocks.filter((q) => q.track === 1).map((q) => [q.data.byteOffset - m.blocks[0].data.byteOffset, q.data.length, q.ms, q.key]), base = m.blocks[0]?.data.byteOffset ?? 0, late = (m.blocks.find((q) => q.track === 2)?.ms ?? 0) / 1000; /* the sound begins with the first whole packet */
  const r = await bench.evaluate(async ({ b64, blocks, base, codec, pre, note }) => {
    const raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), url = URL.createObjectURL(new Blob([raw], { type: 'video/webm' })), v = document.createElement('video'), sheet = document.createElement('canvas'), s = sheet.getContext('2d'), tiny = new OffscreenCanvas(64, 36), t = tiny.getContext('2d', { willReadFrequently: true }), luma = () => { const d = t.getImageData(0, 0, 64, 36).data, L = new Float32Array(64 * 36); for (let i = 0; i < L.length; i++) L[i] = d[i * 4] * 0.2126 + d[i * 4 + 1] * 0.7152 + d[i * 4 + 2] * 0.0722; return L; }, mean = (L) => L.reduce((a, b) => a + b, 0) / L.length;
    // ---- waiting for the element. Nothing waits for ever, and what does not come says how the element stood
    const o = {}, state = () => `${v.currentTime.toFixed(3)}. saniyede ${v.paused ? 'duruyor' : 'oynuyor'}${v.seeking ? ', sarıyor' : ''}, readyState ${v.readyState}, networkState ${v.networkState}, sayfa ${document.visibilityState}${v.error ? `, ${v.error.message}` : ''}`;
    const within = (what, p, ms) => { let timer; return Promise.race([p, new Promise((_, no) => { timer = setTimeout(() => no(new Error(`${what} gelmedi · ${state()}`)), ms); })]).finally(() => clearTimeout(timer)); }, on = (e) => within(e, new Promise((ok) => v.addEventListener(e, ok, { once: true })), 8000);
    /** The next picture Chrome puts on the screen: its time in the film, and how many there have been with it. Has to be asked for BEFORE the step that brings it: afterwards it may be there already, and the answer is the one behind it */
    const next = () => new Promise((ok) => v.requestVideoFrameCallback((_, i) => ok({ at: i.mediaTime, n: i.presentedFrames })));
    /** that picture, or n = 0 and in o.lost why there is none */
    const picture = (what, shown) => within(`${what} görüntü`, shown, 3000).catch((e) => { o.lost ??= e.message; return { at: -1, n: 0 }; });
    /** A jump with its picture. It is waited for every time, so that none is left over for the next question */
    const jump = async (at) => { const t0 = performance.now(), shown = next(); v.currentTime = at; await on('seeked'); const ms = performance.now() - t0; return { ms, ...(await picture(`${at.toFixed(2)}. saniyeye sarınca`, shown)) }; };
    try {
      // ---- as it is opened: the first picture without playing, the length, jumps forward and back
      v.muted = true; v.preload = 'auto'; const opened = next(); v.src = url; await on('loadeddata'); o.at0 = v.currentTime; o.open = await picture('açılınca', opened); o.secs = v.duration; o.size = [v.videoWidth, v.videoHeight]; t.drawImage(v, 0, 0, 64, 36); o.first = mean(luma()); o.seekable = v.seekable.length ? v.seekable.end(0) : 0; sheet.width = 1920; sheet.height = 1080; o.jumps = [];
      const marks = [0, pre - 3, pre - 1, pre - 0.4, pre, pre + 0.4, pre + 1.2, pre + 2.5, v.duration - 0.1].map((x) => Math.max(0, Math.min(v.duration - 0.05, x))), order = [4, 0, 8, 2, 6, 1, 7, 3, 5]; for (const i of order) { const at = marks[i], ms = Math.abs(v.currentTime - at) > 1e-3 ? (await jump(at)).ms : 0; o.jumps.push([v.currentTime - at, ms]); s.drawImage(v, (i % 3) * 640, Math.floor(i / 3) * 360, 640, 360); s.font = '700 26px sans-serif'; s.fillStyle = '#ffd257'; s.fillText(`${at.toFixed(2)} s`, (i % 3) * 640 + 14, Math.floor(i / 3) * 360 + 34); } o.sheet = sheet.toDataURL('image/jpeg', 0.86).split(',')[1];
      // ---- back to the beginning, and on from there: the first picture stands already, what playing brings is the one behind it
      o.back = await jump(0); const moved = next(); await within('play', v.play(), 8000); o.played = await picture('oynatınca', moved); await new Promise((r) => setTimeout(r, 1500)); o.ran = v.currentTime; v.pause();
    } catch (e) { o.fault = e.message; }
    // ---- every picture: does it decode, does it move, how bright is it
    const seen = []; let last = null, wrong = ''; const dec = new VideoDecoder({ error: (e) => { wrong = e.message; }, output: (f) => { t.drawImage(f, 0, 0, 64, 36); const L = luma(); let d = 0; if (last) for (let i = 0; i < L.length; i++) d += Math.abs(L[i] - last[i]); seen.push([f.timestamp / 1e6, mean(L), last ? d / L.length : 99]); last = L; f.close(); } }); dec.configure({ codec });
    for (const [at, n, ms, key] of blocks) { if (wrong) break; dec.decode(new EncodedVideoChunk({ type: key ? 'key' : 'delta', timestamp: ms * 1000, data: raw.subarray(base + at, base + at + n) })); while (dec.decodeQueueSize > 8) await new Promise((r) => setTimeout(r, 2)); } if (!wrong) await dec.flush().catch((e) => { wrong = e.message; }); o.wrong = wrong; o.seen = seen;
    /** Where a note begins: from every millisecond on, how much of this pitch is in the next `secs`. That is most where they cover the whole note, however loud anything else is. `level` = its loudness there, `rest` = the most of this pitch anywhere else in the shot */
    const find = (L, R, hz) => {
      const ms = 48, a = Math.round(note.from * 48000), len = Math.min(L.length, Math.round(note.to * 48000)) - a, n = Math.round(note.secs * 48000), re = new Float64Array(len + 1), im = new Float64Array(len + 1), fit = [];
      for (let i = 0; i < len; i++) { const w = (2 * Math.PI * hz * i) / 48000, x = (L[a + i] + R[a + i]) / 2; re[i + 1] = re[i] + x * Math.cos(w); im[i + 1] = im[i] + x * Math.sin(w); } for (let i = 0; i + n <= len; i += ms) fit.push((2 * Math.hypot(re[i + n] - re[i], im[i + n] - im[i])) / n);
      const level = Math.max(0, ...fit), best = fit.indexOf(level); return { at: (a + best * ms) / 48000, level, rest: Math.max(0, ...fit.filter((_, i) => Math.abs(i - best) * ms > 2 * n)) };
    };
    // ---- the sound: loudest sample of every 5 ms, and the notes
    try { const a = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(raw.buffer.slice(0)), L = a.getChannelData(0), R = a.getChannelData(1), k = 240, env = []; let sum = 0, side = 0; for (let i = 0; i + k <= L.length; i += k) { let q = 0; for (let j = i; j < i + k; j++) { q = Math.max(q, Math.abs(L[j]), Math.abs(R[j])); sum += L[j] ** 2; side += (L[j] - R[j]) ** 2; } env.push(+q.toFixed(4)); } o.sound = { secs: a.duration, rms: Math.sqrt(sum / L.length), side: Math.sqrt(side / L.length), env, notes: note && Object.fromEntries(Object.entries(note.hz).map(([k, hz]) => [k, find(L, R, hz)])) }; } catch (e) { o.sound = { secs: 0, rms: 0, side: 0, env: [], fault: e.message }; }
    URL.revokeObjectURL(url); return o;
  }, { b64: Buffer.from(data).toString('base64'), blocks, base, codec: m.tracks[0]?.codec === 'V_VP8' ? 'vp8' : 'vp09.00.31.08', pre, note: note && { ...note, from: Math.max(0, pre - SHOT - late), to: pre - late } });
  if (out && r.sheet) writeFileSync(join(out, `${name}.jpg`), Buffer.from(r.sheet, 'base64')); const S = r.seen, gaps = S.slice(1).map((q, i) => q[0] - S[i][0]); let still = 0, run = 0; for (const [i, [, , d]] of S.entries()) { run = i && d < 0.05 ? run + gaps[i - 1] : 0; still = Math.max(still, run); }
  const o = { ...r, m, late, pre, post: r.secs - pre, frames: S.length, gap: Math.max(0, ...gaps), still, rate: S.length / r.secs, mb: data.length / 1048576 }; films.push({ name, file: `${name}.webm`, secs: r.secs, pre, post: o.post, size: r.size, codec: m.tracks[0]?.codec, frames: S.length, fps: +o.rate.toFixed(1), longestGapMs: Math.round(o.gap * 1000), mb: +o.mb.toFixed(2), soundRms: +r.sound.rms.toFixed(4) });
  // The file counts in whole milliseconds: less than half of one off is that very picture and no other. The first one is at 0, when the file is opened and when it is wound back.
  // Playing goes on within 0.05 s, or later only if the file itself has that picture later: `nth` = how many Chrome has shown since the first one
  const HALF = 5e-4, isFirst = (q) => q.n > 0 && near(q.at, 0, HALF), sec = (q) => (q?.n ? q.at.toFixed(3) : 'yok'), nth = r.played?.n ? r.played.n - r.back.n : 1, due = (blocks[nth]?.[2] ?? NaN) / 1000;
  check(`${name}: dosya sağlam, Chrome’da ilk kareden açılır`, !m.fault && !r.fault && !r.wrong && r.at0 === 0 && r.first > 8 && blocks[0]?.[2] === 0 && isFirst(r.open) && isFirst(r.back) && r.played.at > 0 && r.played.at <= Math.max(0.05, due + HALF) && r.ran > 0.8, [m.fault || r.fault || r.wrong || `${f2(r.secs)} sn, ${r.size.join('x')}, ${m.tracks[0].codec}, ${o.mb.toFixed(1)} MB, ilk kare açılınca ${sec(r.open)} sn (Chrome’un gösterdiği ${r.open.n}. kare), başa sarınca ${sec(r.back)} sn, dosyada ${((blocks[0]?.[2] ?? NaN) / 1000).toFixed(3)} sn, oynatınca ondan sonraki ${nth}. kare ${sec(r.played)} sn, dosyada ${due.toFixed(3)} sn, ${f2(r.ran)}. saniyeye kadar oynadı, parlaklık ${r.first.toFixed(0)}`, r.lost].filter(Boolean).join(' · '));
  check(`${name}: süresi yazılı, ileri geri sarılır`, Number.isFinite(r.secs) && near(r.secs, m.secs, 0.06) && near(r.seekable, r.secs, 0.1) && r.jumps?.length === 9 && r.jumps.every(([d]) => Math.abs(d) < 0.05), `en yavaş sarma ${Math.max(0, ...(r.jumps ?? []).map(([, t]) => t)).toFixed(0)} ms`); check(`${name}: her kare çözülür, görüntü akar`, S.length === blocks.length && o.rate > 20 && o.gap < 0.25 && S.filter((q) => q[2] > 0.05).length > S.length * 0.85, `${S.length} kare, saniyede ${o.rate.toFixed(1)}, en uzun aralık ${(o.gap * 1000).toFixed(0)} ms`); check(`${name}: ses görüntü kadar uzun`, near(r.sound.secs, r.secs, 0.12), `${f2(r.sound.secs)} sn ${r.sound.fault ?? ''}`);
  if (line) { const [, score, min] = file.match(/_(\d+-\d+)_(\d+)dk\.webm$/) ?? []; check(`${name}: panel satırı bu dosyanın golünü, dakikasını ve saniyesini söyler`, line.includes(` ${score} `) && line.includes(`, ${min}. dakika · ${Math.round(m.secs)} sn, `), line); } return o;
};
/** frame times over some seconds, and what the saver itself takes of each */
const pace = (g, secs) => g.p.evaluate(async (secs) => { const V = __game.video, f = V.frame, dt = []; let own = 0, n = 0; V.frame = function (...a) { const t = performance.now(); f.apply(V, a); own += performance.now() - t; n++; }; await new Promise((done) => { let last = performance.now(); const t0 = last, step = () => { const t = performance.now(); dt.push(t - last); last = t; if (t - t0 < secs * 1000) requestAnimationFrame(step); else done(); }; requestAnimationFrame(step); }); delete V.frame; dt.sort((a, b) => a - b); return { mean: dt.reduce((a, b) => a + b, 0) / dt.length, p95: dt[Math.floor(dt.length * 0.95)], own: own / n }; }, secs), say = (q) => `ortalama ${q.mean.toFixed(1)} ms, %95 ${q.p95.toFixed(1)} ms, kendi işi ${q.own.toFixed(3)} ms`;

/** a whole short match, from the title to the one after it */
const whole = (name, query) => async () => {
  const g = await open(query + '&video=1'); await g.begin(); await g.roll(3); await g.tapIn(); await g.clip(); await g.play(); const from = await g.look(), over = "S.phase==='full'";
  for (const t = Date.now(); !(await g.get(over)); await g.wait(200)) {
    const q = await g.look(); if (q.paused || q.desk || Date.now() - t > 150000) throw await g.stuck(`${name}: maç bitmedi`, from); await g.p.evaluate('void(__game.S.score[1]=Math.min(__game.S.score[1],__game.S.score[0]-1))'); /* no extra time */
    if (q.phase === 'half') { if (!(await g.panel()).includes('2. YARIYA')) continue; if ((await g.get('!!V.clip')) !== (await g.panel()).includes(T.button)) check(`${name}: devre arasında düğme`, false, await g.panel()); await g.key('Enter'); await g.need("S.phase!=='half'", `${name}: 2. yarı başlamadı`, 5000); }
    else if (q.restart) await g.key('KeyS'); else if (await g.get("S.phase==='goal'&&!!V.clip")) await g.key('Enter');
  }
  check(`${name}: maç biter`, await g.get(over), from.score); await g.need(OPEN, `${name}: sonuç ekranı gelmedi`, 30000, true); await g.shot(`mac_sonu_${name}`); check(`${name}: son golün düğmesi sonuçta, odak yine ilk düğmede, kamera kapalı`, (await g.panel()).includes(T.button) && /\[>/.test(await g.panel()) && !(await g.get('!!V.cam')), await g.panel()); const v = await inspect(`5_${name}`, await g.take(`5_${name}`)); check(`${name}: film o maçın son golü`, v.m.title.includes(await g.get("V.clip.info.score.join('-')")), v.m.title);
  const n = g.loads; await g.p.locator('.pn button').first().click({ timeout: 5000 }); check(`${name}: sonraki maç başlar, eski film gider`, (await g.until("S.phase==='kickoff'||S.phase==='play'", 9000)) && !(await g.get('!!V.clip')) && g.loads === n); await g.end();
};

/** title, then the blocks */
const PART = {
  1: ['KAPALI, SONRA F7  gerçek tuşla şut, görüntü ve ses aynı anda', async () => {
    const g = await open('rakip=1&sure=600'), { p } = g; await g.key('F7'); check('ana menüde F7 bir şey açmaz', !(await g.get('V.on')) && !(await g.chip())); await g.begin(); const idle = await pace(g, 6), made = () => p.evaluate('__made.VideoEncoder+__made.AudioEncoder+__made.VideoFrame+__made.AudioWorkletNode'); await g.tapIn(); await g.wait(4600); check('kapalıyken gol olur, hiçbir şey kurulmaz', (await g.get('S.score[0]')) > 0 && !(await made()) && idle.own < 0.02, say(idle)); await g.pause(); check('panelde düğme yok, satır F7’yi söyler', !(await g.panel()).includes(T.button) && (await g.line()) === T.line.off, await g.line()); await g.shot('duraklat_kapali'); check('ENTER seçili DEVAM’ı çalıştırır', await g.enter()); await g.play();
    await p.evaluate("addEventListener('keydown',(e)=>{if(e.code==='F7')window.__kept=e.defaultPrevented})"); await g.key('F7'); check('F7 açar, saklar, söyler, tarayıcının F7’si açılmaz', (await g.get('V.on')) && (await g.chip()) === T.on.join(' · ') && (await p.evaluate("localStorage.getItem('sd.video')")) === '1' && (await p.evaluate('window.__kept')) === true, await g.chip()); await g.shot('acildi'); check('kamera kurulur, menü müziği yok', (await g.until('!!V.cam', 8000)) && (await g.get("G.snd.song==='none'&&G.snd.music.gain.value<5e-4"))); check('mesaj geçince küçük kayıt işareti', await g.p.waitForFunction((t) => { const e = document.querySelector('.gv'); return e.classList.contains('small') && e.textContent === t; }, T.rec, { timeout: 40000 }).then(() => true, () => false), await g.chip()); await g.play(); await g.shot('kayit_isareti'); const busy = await pace(g, 8); check('kayıt kare süresini bozmaz', busy.mean < idle.mean * 1.25 + 1 && busy.own < 2, `açık: ${say(busy)}`); films.push({ name: 'kare süresi', off: idle, on: busy });
    // a flash on the screen and a knock on the post in the same moment (beat), with the stands and the commentator silent: how far apart are they in the file?
    await g.roll(8); await p.evaluate("__game.snd.setLevel('crowd',0);__game.snd.setLevel('voice',0)"); await g.wait(1200); await g.play(); const goals = await g.get('G.goals.length'), from = await g.look();
    for (let i = 0; i < 6 && (await g.get('G.goals.length')) === goals; i++) { await g.play(); await p.evaluate("(()=>{const S=__game.S,p=S.ps.find(q=>q.team===0&&q.idx===9),d=S.dir[0],b=S.ball,k=S.gk(1);S.set=null;S.resetTo(p);p.x=S.goalX(0)-d*15;p.z=0;p.face=d>0?Math.PI/2:-Math.PI/2;b.x=p.x+d*.6;b.z=0;b.y=.125;b.vx=b.vy=b.vz=0;b.shot=null;b.owner=null;S.gain(p);S.ctrl=p;for(const q of S.ps)if(q!==p&&q.idx&&!q.off&&Math.abs(q.z)<9)q.z=(q.z<0?-1:1)*(10+q.idx);k.z=8;k.lock=2.5;k.state='down';k.clip='stumble';k.t=0;__game.A.sync(true)})()"); await p.evaluate(beat, NOTE); await g.wait(260); await p.keyboard.down('ArrowRight'); await p.keyboard.down('KeyD'); await g.wait(330); await p.keyboard.up('KeyD'); await p.keyboard.up('ArrowRight'); await g.until(`G.goals.length>${goals}`, 3500); }
    const struck = (await g.get('G.goals.length')) > goals; check('D ile çekilen şut gol olur', struck); if (!struck) throw await g.stuck('altı şutta gol yok', from); check('eski film yok, yenisi sevinçten sonra', !(await g.get('!!V.clip')) && (await g.until('!!V.clip', 9000))); await g.shot('gol_hazir'); check('hazır der, kendiliğinden inmez', (await g.chip()).startsWith(T.ready[0]) && !g.loads, await g.chip()); await g.pause(); await g.shot('duraklat_hazir'); check('panel: düğme ve satır o golün', (await g.panel()).includes(`${T.button} · ${await g.get("S.score.join('-')")}`) && /^Son gol: .+ sn, .+ MB$/.test(await g.line()), await g.line()); const c = await g.take('1_sut'), v = await inspect('1_sut', c, NOTE); check('ad', /^noname-soccer_gol_[a-z0-9-]+_\d+-\d+_\d+dk\.webm$/.test(c.file), c.file); check('gol öncesi 7-9, sonrası 4 saniye', v.pre >= 6.9 && v.pre <= 9.2 && near(v.post, 4, 0.25), `${f2(v.pre)} + ${f2(v.post)}`);
    {
      // each is looked for by itself, the note never near the flash. One that is not there, or does not stand out, is NaN, and no check is true of that
      const top = v.seen.filter((q) => q[0] > v.pre - SHOT && q[0] < v.pre - 0.3).reduce((a, b) => (b[2] > 0.05 && b[1] > a[1] ? b : a), [0, 0]), N = v.sound.notes ?? {}, off = (k) => { const q = N[k]; return q && q.level > 0.05 && q.level > q.rest * 3 ? (v.late + q.at - top[0]) * 1000 : NaN; }, d = off('post'), say = (k) => `${off(k).toFixed(0)} ms (nota ${f2(N[k]?.level)}, başka yerde en çok ${f2(N[k]?.rest)})`;
      films.at(-1).syncMs = Math.round(d); check('görüntüdeki parlama ile direk sesi aynı anda', top[1] > 150 && Math.abs(d) < 70, `parlama ${f2(top[0])} sn, parlaklık ${top[1].toFixed(0)}, direğin farkı ${say('post')}`);
      const at = await p.evaluate('window.__beat'), real = (k) => (at[k] - at.post) * 1000; check('aynı ölçüm bilerek erken ve geç çalınan sesi kaymış bulur', ['early', 'late'].every((k) => Math.abs(off(k)) >= 70 && near(off(k) - d, real(k), 30)), `erken ${say('early')}, geç ${say('late')}, direğe göre ${real('early').toFixed(0)} ve ${real('late').toFixed(0)} ms çalındı`);
    }
    await g.end();
  }],
  2: ['ART ARDA GOLLER, SESLİ, SESSİZ, YENİDEN BAŞLAT', async () => {
    const g = await open('rakip=2&sure=600&video=1'), { p } = g; check('?video=1 açık başlatır, saklamaz', (await g.get('V.on')) && (await p.evaluate("localStorage.getItem('sd.video')")) === null); await g.begin(); await g.roll(10); await g.tapIn(); await g.clip(); await g.pause(); const a = await g.take('2_birinci'), n = g.loads;
    // the focus stays where it was pressed: ENTER means that button again, ESC means the match
    check('indirince panel açık kalır, seçim indirme düğmesinde', (await g.get('G.paused')) && (await g.panel()).includes('>' + T.button) && (await g.chip()) === T.saved.join(' · '), await g.panel()); const again = await g.take('', () => g.key('Enter')); check('ENTER seçili düğmeyi çalıştırır: aynı film bir kez daha iner, maç bekler', g.loads === n + 1 && again.file === a.file && Buffer.compare(again.data, a.data) === 0 && (await g.get('G.paused')), `${g.loads} indirme, ${again.file}`);
    const one = await inspect('2_birinci', a); check('tribün ve saha sesi filmde, iki kanal', one.sound.rms > 0.008 && one.sound.side > 0.001 && one.sound.env.slice(0, 200).some((x) => x > 0.01), `rms ${one.sound.rms.toFixed(3)}`); await g.resume(); check('ESC maçı sürdürür, bir şey indirmez', g.loads === n + 1, `${g.loads} indirme`);
    await g.need('G.rp>0', 'tekrar başlamadı', 12000); const t = await g.get('V.t'); await g.wait(400); check('tekrar oynarken çekmez', await g.get(`G.rp>0&&!G.paused&&V.cam.held&&V.t===${t}`), describe(await g.look())); await g.shot('tekrar'); await g.play(); await g.wait(2500);
    const now = await g.tapIn(), scene = await g.get('V.goal?V.goal.at-V.goal.since:NaN'); check('ikinci golle birincisi hemen kalkar', !(await g.get('!!V.clip'))); await g.pause(); check('gol yeni atılmışken duraklatınca söyler', (await g.line()) === T.line.making && !(await g.panel()).includes(T.button), await g.line()); await g.wait(2500); check('beklerken DEVAM seçili, ENTER sürdürür', await g.enter()); await g.clip(); await g.pause();
    const c = await g.take('2_ikinci'), two = await inspect('2_ikinci', c); check('ikinci film santrada başlar, ilk golün tekrarı yok', two.pre < 9.1 && two.pre <= scene + 0.05 && (now > 7 || near(two.pre, now, 2.5)) && a.file !== c.file && Buffer.compare(a.data, c.data) !== 0, `${f2(two.pre)} sn, sahne ${f2(scene)} sn, ${c.file}`); check('iki buçuk saniyelik duraklatma filmde yok', near(two.post, 4, 0.25) && two.still < 0.6, `sonrası ${f2(two.post)} sn, en uzun duran görüntü ${f2(two.still)} sn`);
    await g.walk('DEVAM'); check('indirdikten sonra okla DEVAM’a gelinir, ENTER sürdürür, bir şey inmez', (await g.enter()) && g.loads === n + 2, `${g.loads} indirme`); await g.play(); await g.end();
  }, async () => {
    const g = await open('rakip=2&sure=600&video=1'), { p } = g; await g.begin(); await g.key('KeyM'); await g.play(); await g.roll(10); await g.tapIn(); await g.clip(); await g.pause(); const q = await inspect('2_sessiz', await g.take('2_sessiz')); check('M ile kapatılan ses filmde de yok', Math.max(...q.sound.env.slice(4)) < 0.002, Math.max(...q.sound.env)); await g.resume(); await g.key('KeyM');
    await g.play(); await g.roll(8); await g.tapIn(); await g.wait(700); await g.key('Enter'); await g.clip(6000); await g.pause(); const s = await inspect('2_gecilen', await g.take('2_gecilen')); check('sevinç geçilince film santradan önce biter', s.post > 0.5 && s.post < 2.6, f2(s.post)); await p.locator('.pn button', { hasText: 'YENİDEN BAŞLA' }).click({ timeout: 5000 }); await g.need("S.phase==='kickoff'&&!S.score[0]&&!G.busy", 'yeni maç başlamadı'); await g.play(); await g.pause(); check('yeni maçta eski gol sunulmaz', !(await g.panel()).includes(T.button) && (await g.line()) === T.line.wait, await g.line()); await g.end();
  }],
  3: ['GEÇ AÇILAN KAYIT, F8 VE KUMANDA', async () => {
    const g = await open('rakip=3&sure=600'), { p } = g; await g.pad('plug', 0); await g.begin(); await g.wait(4000); await g.tapIn(); await g.need('G.rp>0', 'tekrar başlamadı', 12000); await g.key('F7'); check('tekrar sürerken açınca öncesi yok der', (await g.chip()) === T.late.join(' · '), await g.chip()); await g.shot('gec_acildi'); await g.pause(); check('o gol için düğme yok', !(await g.panel()).includes(T.button) && (await g.line()) === T.line.missed, await g.line()); await g.key('F7'); check('duraklatmada F7 kapatır, satır yenilenir', (await g.line()) === T.line.off && !(await g.get('V.on')) && (await g.panel()).startsWith('DURAKLATILDI [>DEVAM')); await g.key('F7'); check('F7 seçimi bozmaz, ENTER sürdürür', await g.enter()); await g.play();
    await g.roll(3); await g.key('F8'); check('F8 notu açılır', await g.until('G.desk.on', 3000)); await g.key('F7'); await p.keyboard.type('GİZLİ NOT', { delay: 30 }); await g.wait(1800); check('not açıkken F7 kaydı değiştirmez', (await g.get('V.on')) && (await p.inputValue('.mk-in', { timeout: 3000 })) === 'GİZLİ NOT' && (await g.get('V.cam.held'))); await g.key('Enter'); await g.need('!G.desk.on&&!G.paused', 'not kapanmadı', 20000, true); await g.play(); await g.roll(3); await g.tapIn(); await g.clip();
    await g.pause(() => g.pad('tap', 0, 9)); await g.wait(200); for (let i = 0; i < 2; i++) await g.pad('tap', 0, 14); check('kumandayla düğmeye gelinir', (await g.panel()).includes('>' + T.button), await g.panel()); for (const [width, height] of [[1024, 768], [1280, 720], [600, 900], [1600, 900]]) { await p.setViewportSize({ width, height }); await g.wait(150); const wrong = await p.evaluate("(()=>{const q=document.querySelector('.pn .bx').getBoundingClientRect(),in_=(r,o)=>r.left>=o.left-1&&r.right<=o.right+1&&r.top>=o.top-1&&r.bottom<=o.bottom+1;return [...document.querySelectorAll('.pn button,.pn .gv-line')].filter(b=>!in_(b.getBoundingClientRect(),q)).map(b=>b.textContent).concat(in_(q,{left:0,top:0,right:innerWidth,bottom:innerHeight})?[]:['panel']).join()})()"); check(`panel sığar: ${width}x${height}`, !wrong, wrong); }
    const c = await g.take('3_kumanda', () => g.pad('tap', 0, 0)); check('A ile indirildi, panel açık kaldı, odak yerinde', (await g.get('G.paused')) && (await g.panel()).includes('>' + T.button) && (await g.chip()) === T.saved.join(' · '), await g.chip()); await g.shot('indirildi'); const v = await inspect('3_kumanda', c); check('F8 süresi filmde yok, görüntü donmaz', v.still < 0.6, `en uzun duran görüntü ${f2(v.still)} sn`);
    await g.key('F8'); const noted = await g.until('G.desk.on', 3000); await g.key('Escape'); check('indirdikten sonra F8 notundan aynı panele dönülür, film yerinde', noted && (await g.until(`!G.desk.on&&G.paused&&${OPEN}`, 5000)) && (await g.panel()).includes(T.button) && (await g.line()) === c.line, `${await g.panel()} ${await g.line()}`); await g.pad('tap', 0, 9); check('START sürdürür', await g.until('!G.paused')); await g.play(); await g.key('F7'); check('F7 kapatır, kamera gider', !(await g.get('!!V.cam')) && (await p.evaluate("localStorage.getItem('sd.video')")) === '0'); await g.end();
  }],
  4: ['UZUN MAÇ  bellek ve ortadaki gol', async () => {
    const g = await open('rakip=1&sure=600&video=1&auto'); await g.need('!!V.cam', 'kayıt başlamadı', 20000); const size = [], heap = []; for (let i = 0; i < 30; i++) { await g.wait(2500); size.push(await g.get('V.reel.bytes')); heap.push(await g.p.evaluate('performance.memory?.usedJSHeapSize??0')); } const mb = (x) => (x / 1048576).toFixed(1); check('75 saniyede bellek sınırlı kalır', Math.max(...size) < 24 * 1048576 && size.at(-1) > 0.3 * 1048576, `en çok ${mb(Math.max(...size))} MB, son ${mb(size.at(-1))} MB`); check('tek kodlayıcı çifti', (await g.p.evaluate('[__made.VideoEncoder,__made.AudioEncoder,__made.AudioWorkletNode].join()')) === '1,1,1'); films.push({ name: 'uzun maç belleği', reelMB: size.map((x) => +mb(x)), heapMB: heap.map((x) => +mb(x)) });
    await g.tapIn(() => g.need("S.phase==='play'&&V.t-V.since>8", 'sekiz saniyelik oyun toplanmadı', 60000)); await g.clip(); const v = await inspect('4_uzun', await g.take('4_uzun', () => g.p.evaluate('__game.video.button()[0][2]()'))); check('film kısa ve 0’dan başlar', v.secs < 13.6 && v.secs > 10.5 && v.m.blocks[0].ms === 0 && v.pre >= 6.9, `${f2(v.secs)} sn`); await g.end();
  }],
  5: ['MAÇ SONU  kupa ve hızlı maç', whole('kupa', 'mode=cup&sure=20'), whole('hizli', 'mode=single&rakip=4&sure=20')],
  6: ['DESTEK YOKSA', async () => {
    const g = await open('rakip=1&sure=600&lang=en', () => { delete window.VideoEncoder; }), E = texts('en'); await g.begin(); await g.key('F7'); await g.wait(1500); check('kısaca söyler', (await g.chip()) === E.none.join(' · ') && !(await g.get('V.on')), await g.chip()); await g.shot('destek_yok'); const from = await g.look(); await g.tapIn(); const to = await g.look(); check('maç sürer, gol olur', to.score !== from.score && to.tick > from.tick, to.score); await g.pause(); check('panelde düğme yok', !(await g.panel()).includes(E.button) && (await g.line()) === E.line.off); await g.end();
  }],
};

/** ms: nothing takes longer than this, not even a page that does not answer any more */
const LONG = 6 * 60000, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** One block. Whatever happens in it, it ends, says why, and leaves no page behind that would slow the next one down */
const block = async (name, run) => {
  let timer; page = null; const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`${LONG / 60000} dakikada bitmedi`)), LONG); });
  await Promise.race([run(), late]).catch(async (e) => { check(`${name}. blok sonuna kadar çalıştı`, false, brief(e)); await Promise.race([page?.report(`takildi_${name}`, e instanceof Stuck), sleep(10000)]); bench = null; });
  clearTimeout(timer); for (const c of b.contexts()) if (c !== bench?.context()) await c.close().catch(() => {});
};
for (const [n, [title, ...blocks]] of Object.entries(PART)) { if (only && !only.includes(n)) continue; console.log(`\n${n}. ${title}`); for (const [i, run] of blocks.entries()) await block(`${n}.${i + 1}`, run); }
if (out) writeFileSync(join(out, 'videolar.json'), JSON.stringify(films, null, 2)); console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); await b.close(); process.exitCode = bad ? 1 : 0;
