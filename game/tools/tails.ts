// node tools/tails.ts - how the sound of the goal videos begins and ends, without a browser: the commentators with their real recordings (length and words), the running order of a goal (highlight.ts) and the whole recorder, sample by sample. A sentence is in a film from beginning to end or not at all. The same in Chrome, to be listened to: tools/tails.mjs
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { Commentator, type Index, type Line, type News } from '../src/audio/commentator.ts';
import type { Kind } from '../src/audio/lines.ts';
import type { Show, Take as Angle } from '../src/game/highlight.ts';
import { open } from '../src/video/capture.ts';
import { POST, PRE, Saver, type Match } from '../src/video/saver.ts';
import { broken, ending, GRACE, shape, TAIL, weave, type Said, type Take } from '../src/video/tails.ts';
import type { Movie } from '../src/video/webm.ts';

// the running order has constructors that say what they keep: node wants that written out before it runs them
registerHooks({ load: (u, c, next) => (u.endsWith('/game/highlight.ts') ? { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(new URL(u), 'utf8'), { mode: 'transform' }) } : next(u, c)) }); const { Show: Order } = await import('../src/game/highlight.ts');

let bad = 0; const check =(name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t), near = (a: number, b: number, d: number) => Math.abs(a - b) <= d, f2 = (x: number) => x.toFixed(2);
type Lang = 'tr' | 'en'; const LANGS: Lang[] = ['tr', 'en'], IX = Object.fromEntries(LANGS.map((l) => [l, JSON.parse(readFileSync(new URL(`../public/assets/${l === 'tr' ? 'voice' : 'voice-en'}.json`, import.meta.url), 'utf8')) as Index])) as Record<Lang, Index>, dice = (n: number) => () => (n = (n * 1664525 + 1013904223) >>> 0) / 4294967296;

// ------------------------------------------------------------------
head('1. KURALLAR');
{
  const s = (from: number, to: number, o: Partial<Said> = {}): Said => ({ from, to, torn: false, cry: false, ...o }), end = (L: Said[], last: number, over = false) => ending(L, 10, last, over);
  check('kimse konuşmuyorsa tam vaktinde', end([], 10) === 10 && end([s(7, 9.8)], 10) === 10 && end([s(10, 12)], 10) === 10); check('süren cümle beklenir, bitince kısa bir nefes', end([s(9, 11)], 10) === null && end([s(9, 11)], 11.2) === null && end([s(9, 11)], 11.4) === 11 + TAIL * 2 && end([s(9, 10.05)], 10.3) === 10.05 + TAIL && end([s(8, 9.95)], 10) === null && end([s(8, 9.95)], 10.2) === 9.95 + TAIL);
  check('sahne biterse, cümle çok uzunsa ya da kesildiyse beklenmez', end([s(9, 11)], 10.5, true) === 10 && end([s(9, 10 + GRACE)], 10) === 10 && end([s(9, 11, { torn: true })], 10) === 10); check('yarım cümleler: baştan, sondan, ortadan', broken([s(-1, 1), s(2, 4), s(5, 6, { torn: true }), s(9, 11), s(12, 13)], 0, 10).length === 3); check('uzun GOOOL sönebilir, yeni başlamışsa yok', !broken([s(7, 11, { cry: true })], 0, 10).length && broken([s(9.5, 12, { cry: true })], 0, 10).length === 1);
  // a tape of ones: what comes out is the shape itself
  const rate = 48000, part = 1920, tape: Take[] = Array.from({ length: 300 }, (_, k) => ({ at: k * part, n: part, i: 0, pcm: new Float32Array(part * 4).map((_, i) => (i < part * 2 ? 1 : 0.5)) })), L = [s(-1, 0.8), s(2, 4), s(9, 11)], w = weave(tape, part, rate, 0, rate * 10, shape(L, 0, 10)), at = (t: number) => w[Math.min(rate * 10 - 1, Math.round(t * rate))]; let jump = 0; for (let i = 1; i < rate * 10; i++) jump = Math.max(jump, Math.abs(w[i] - w[i - 1]));
  check('ses sıfırdan başlar, sıfırda biter, hiç atlamaz', at(0) === 0 && at(10) < 1e-4 && jump < 2e-3, `en büyük adım ${jump.toExponential(1)}`); check('tam cümlenin kendi sesi, yarım cümlenin yerinde onsuz ses', at(0.5) === 0.5 && at(1.1) === 1 && at(3) === 1 && at(8.9) === 1 && at(9.1) === 0.5 && w[rate * 13] === 1);
  const times = Array.from({ length: 60 }, (_, i) => { const t0 = performance.now(); weave(tape, part, rate, (i % 5) * rate * 2, rate * 2, shape(L, 0, 12)); return performance.now() - t0; }).slice(20).sort((x, y) => x - y); check('sesi örmek kareyi bekletmez', times[20] < 4, `karede en çok 2 sn’lik ses, ortanca ${times[20].toFixed(1)} ms, film başına 5-8 kare`);
}

// ------------------------------------------------------------------ a browser made of cardboard. Left: one, and a little more with every second, so each sample knows when it was heard. Right: the number of the sentence, if somebody speaks
class Node { connect(n: unknown) { return n; } disconnect() {} } const G = globalThis as any; let ms = 0;
interface Pic { heard: number; scene: number; again: boolean } let pics: Pic[] = [], shown: Pic = { heard: 0, scene: 0, again: false }, packets: Float32Array[] = [], stuck = false, made = { coder: 0, bare: 0, closed: 0 }; const mail: { at: number; f: () => void }[] = [], id = (n: number) => ({ byteLength: 4, copyTo: (d: Uint8Array) => new DataView(d.buffer).setUint32(0, n) }), num = (d: Uint8Array) => new DataView(d.buffer).getUint32(0);
class Coder { state = 'unconfigured'; encodeQueueSize = 0; o: any; static async isConfigSupported() { return { supported: true }; } constructor(o: any) { this.o = o; made.coder++; } configure() { this.state = 'configured'; } close() { this.state = 'closed'; } send(late: number, q: object) { mail.push({ at: ms + late, f: () => { if (this.state === 'configured') this.o.output(q, {}); } }); } }
class VideoEncoder extends Coder { encode(f: { timestamp: number }, o: { keyFrame: boolean }) { this.send(35, { ...id(pics.push(shown) - 1), timestamp: f.timestamp, type: o.keyFrame ? 'key' : 'delta' }); } }
/** like the real one: 20 ms after 20 ms, whatever the pieces were that went in, and its own count of the time */
class AudioEncoder extends Coder {
  L: number[] = []; R: number[] = []; n = 0; base = NaN; busy = 0;
  encode(d: { timestamp: number; numberOfFrames: number; sampleRate: number; data: Float32Array }) {
    const n = d.numberOfFrames, size = d.sampleRate / 50; if (Number.isNaN(this.base)) this.base = d.timestamp; if (!near(this.base + ((this.n * size + this.L.length) / d.sampleRate) * 1e6, d.timestamp, 2)) check('kodlayıcının saati aksamaz', false, d.timestamp); for (let i = 0; i < n; i++) { this.L.push(d.data[i]); this.R.push(d.data[n + i]); }
    let o = 0; for (; o + size <= this.L.length; o += size) { const p = new Float32Array(size * 2); for (let i = 0; i < size; i++) { p[i] = this.L[o + i]; p[size + i] = this.R[o + i]; } this.busy = Math.max(this.busy, ms) + 0.2; if (!stuck) this.send(this.busy - ms + 25, { ...id(packets.push(p) - 1), timestamp: this.base + this.n * 20000, type: 'key' }); this.n++; } if (o) { this.L = this.L.slice(o); this.R = this.R.slice(o); }
  }
}
class Tag { className = ''; textContent = ''; setAttribute() {} append() {} } const paper = () => { const cv = { width: 0, height: 0, getContext: () => ({ canvas: cv, drawImage() {}, fillRect() {} }) }; return cv; }, canvas = { width: 1600, height: 900 } as HTMLCanvasElement;
Object.assign(G, { document: { createElement: (t: string) => (t === 'canvas' ? paper() : new Tag()) }, isSecureContext: true, VideoEncoder, AudioEncoder, VideoFrame: class { timestamp: number; constructor(_: unknown, o: any) { this.timestamp = o.timestamp; } close() {} }, AudioData: class { constructor(o: any) { Object.assign(this, o, { data: o.data.slice() }); } close() {} } }); performance.now = () => ms; G.setTimeout = () => 0; G.clearTimeout = () => {};

/** a sentence as it was really said, seconds on the clock of the sound system. cut = when he was silenced */
interface Spoken { at: number; end: number; cut: number; kind: string; text: string }
/** audio.ts, as far as a recorder can hear it */
class Booth {
  frame = 0; tap: any = null; taps: any[] = []; Tap: any; code = ''; said: Spoken[] = []; talk: { at: number; end: number; cry: boolean } | null = null; caller: Commentator; level = 1; c: any; out = new Node(); rate: number; private burst: number; lang: Lang;
  constructor(rate: number, burst: number, lang: Lang, seed: number) {
    this.rate = rate; this.burst = burst; this.lang = lang; this.caller = new Commentator(IX[lang], null, dice(seed)); this.caller.sides = ['red', 'white']; const me = this; G.registerProcessor = (_: string, T: any) => { this.Tap = T; }; Object.defineProperty(G, 'currentFrame', { get: () => this.frame, configurable: true });
    G.AudioWorkletProcessor = class { port = { onmessage: null as any, postMessage: (d: any) => { const to = this as any; mail.push({ at: ms + 7, f: () => to.node.port.onmessage?.({ data: d }) }); } }; }; G.URL.createObjectURL = (b: Blob) => { void b.text().then((t) => { this.code = t; }); return 'blob:x'; }; G.URL.revokeObjectURL = () => {};
    G.AudioWorkletNode = class extends Node { p: any; dead = false; port = { onmessage: null as any, postMessage: () => { this.dead = true; } }; constructor(_c: unknown, _n: string, o: any) { super(); this.p = new me.Tap(o); this.p.node = this; this.p.many = o.numberOfInputs; me.tap = this; } };
    this.c = { sampleRate: rate, currentTime: 0, audioWorklet: { addModule: async () => { await null; await null; await new Promise((r) => setImmediate(r)); (0, eval)(this.code); } }, createGain: () => Object.assign(new Node(), { gain: { value: 1, setTargetAtTime() {} } }) };
  }
  live = () => ({ c: this.c as AudioContext, out: this.out as unknown as AudioNode, bare: () => { made.bare++; return { out: new Node() as unknown as AudioNode, close: () => { made.closed++; } }; }, talk: () => (this.level ? this.talk : null) });
  speak(l: Line) { const at = this.c.currentTime, { d, t } = IX[this.lang][l.kind][l.i]; this.hold(); this.talk = { at, end: at + d, cry: l.kind === 'goal_long' }; this.said.push({ at, end: at + d, cut: Infinity, kind: l.kind, text: t }); }
  private hold() { const q = this.said.at(-1), t = this.c.currentTime; if (q && t < q.end) q.cut = Math.min(q.cut, t); this.talk = null; }
  hush() { this.caller.hush(); this.hold(); }
  /** the sound goes on in bursts, whatever the pictures do */
  run() {
    while (this.frame / this.rate < ms / 1000 + 0.001) {
      for (let i = 0; i < this.burst; i += 128) { if (this.tap && !this.tap.dead) { const L = new Float32Array(128), R = new Float32Array(128); for (let k = 0; k < 128; k++) L[k] = 1 + (this.frame + k) / this.rate / 1e4; const t = this.frame / this.rate, q = this.said.findLastIndex((s) => t >= s.at - 1e-9 && t < Math.min(s.end, s.cut)); if (q >= 0 && this.level) for (let k = 0; k < 128; k++) R[k] = L[k] * (q + 1); this.tap.p.process(this.tap.p.many > 1 ? [[L, R], [L, new Float32Array(128)]] : [[L, R]]); } this.frame += 128; } this.c.currentTime = (this.frame - this.burst) / this.rate;
    }
  }
}

/** what is in a film, from the numbers in its samples */
interface Look { pre: number; post: number; secs: number; first: number; last: number; jump: number; off: number; strange: number; whole: string[]; half: string[]; gone: string[]; voice: { s: Spoken; share: number }[]; audio: number }
function look(m: Movie, pre: number, booth: Booth): Look {
  const size = booth.rate / 50, P = m.audio.map((p) => packets[num(p.data)]), level: number[] = [], who: number[] = [], when: number[] = [], step = size === 882 ? 42 : 48; let jump = 0, was = NaN; const gap = m.audio.some((p, i) => i > 0 && !near(p.t - m.audio[i - 1].t, 0.02, 1e-3));
  // the time can only be read where nothing is faded: not at the ends
  P.forEach((p, i) => { for (let k = 0; k < size; k += step) { const l = p[k], r = p[size + k], at = i * 0.02 + k / booth.rate; level.push(l); who.push(l > 1e-3 ? r / l : 0); when.push(at > 0.15 && at < P.length * 0.02 - 0.65 ? (l - 1) * 1e4 : NaN); if (!Number.isNaN(was)) jump = Math.max(jump, Math.abs(l - was)); was = l; } }); if (gap) jump = 99;
  const t0 = m.audio[0]?.t ?? 0, sec = step / booth.rate, plain = when.findIndex((x) => !Number.isNaN(x)), zero = plain < 0 ? NaN : when[plain] - plain * sec - t0; let off = 0; const pic = m.video.map((p) => ({ t: p.t, ...pics[num(p.data)] })); for (const p of pic) { const i = Math.round((p.t - t0) / sec), n = Math.round(0.05 / sec); /* right at a pause before and after lie side by side */ if (Math.abs(when[i + n] - when[i - n] - 0.1) < 0.02) off = Math.max(off, Math.abs(when[i] - p.heard)); }
  // how much of each sentence is in the film, of all that belongs to it. A film with a pause in it has moments that lie further apart, so it is counted and not measured
  const heard = new Map<number, number>(); for (const x of who) if (x > 0.02) { const s = Math.max(1, Math.round(x)); heard.set(s, (heard.get(s) ?? 0) + Math.min(1, x / s) * sec); } const name = (s: Spoken) => s.text, voice =[...heard].map(([n, t]) => ({ s: booth.said[n - 1], share: t / (booth.said[n - 1].end - booth.said[n - 1].at) })), z = zero + m.secs;
  return { pre, post: m.secs - pre, secs: m.secs, first: level[0] ?? 0, last: Math.abs(level.at(-1) ?? 0), jump, off, strange: pic.filter((p) => p.again || p.scene !== pic[0].scene).length, whole: voice.filter((v) => v.share > 0.97).map((v) => name(v.s)), half: voice.filter((v) => v.share <= 0.97 && v.share > 0.01).map((v) => `${name(v.s)} ${Math.round(v.share * 100)}%`), gone: booth.said.filter((s) => s.end > zero && s.at < z && !voice.some((v) => v.s === s && v.share > 0.01)).map(name), voice, audio: (m.audio.at(-1)?.t ?? 0) + 0.02 };
}

interface Opts { lang?: Lang; rate?: number; burst?: number; hz?: number; seed?: number; replay?: boolean; cinema?: boolean; on?: boolean }
/** app.ts, as far as a recorder can see it: the steps of the match, a goal as it is told, pauses, and the frame that is drawn */
class Play {
  S: Match & { tick: number } = { period: 1, phase: 'play', so: null, tick: 0 }; booth: Booth; saver: Saver; paused = false; show: Show | null = null; again = false; private wipe: { at: number; f: () => void } | null = null; private early = false; private acc = 0; private scene = 0; hz: number; private script: { at: number; l: Line }[] | null = null; chat: (() => News) | null = null; t = 0; goals = 0; private o: Opts; private slow = 0; most = 0; rnd: () => number;
  constructor(o: Opts = {}) {
    ms = 0; mail.length = 0; pics = []; packets = []; made = { coder: 0, bare: 0, closed: 0 }; stuck = false; this.o = o; this.hz = o.hz ?? 60; this.rnd = dice(o.seed ?? 1); this.booth = new Booth(o.rate ?? 48000, o.burst ?? 512, o.lang ?? 'tr', o.seed ?? 1); this.saver = new Saver(new Tag() as unknown as HTMLElement, this.booth.live, () => null, o.on === false ? '' : '?video=1', open);
  }
  get clip() { return (this.saver as any).clip as { pre: number; movie: Movie } | null; } get cam() { return (this.saver as any).cam; }
  look() { const c = this.clip; return c && look(c.movie, c.pre, this.booth); }
  /** one frame. What the browser does by itself comes before it */
  async frame() {
    const dt = 1 / this.hz; ms += 1000 / this.hz; this.booth.run(); mail.sort((a, b) => a.at - b.at); while (mail[0]?.at <= ms) mail.shift()!.f(); if (this.wipe && ms >= this.wipe.at) { const { f } = this.wipe; this.wipe = null; f(); }
    if (!this.paused) {
      this.t += dt; this.slow -= dt; if (!this.again) { this.acc += dt * (this.slow > 0 ? 0.3 : 1); while (this.acc >= 1 / 60) { this.acc -= 1 / 60; this.S.tick++; } } if (this.chat && this.S.phase === 'play' && this.rnd() < dt / 1.6) this.booth.caller.say(this.chat());
      if (this.script) while (this.script[0]?.at <= this.t) this.booth.speak(this.script.shift()!.l); const l = this.booth.caller.step(dt); if (l && !this.script) this.booth.speak(l); if (this.show) switch (this.show.step(dt)) { case 'tape': this.cover(() => { if (this.show!.skip) { this.resume(); return; } this.early = this.show!.t < POST; this.show!.roll([{ secs: 3.6, frame: (s: number) => s * 60 } as Angle]); this.again = true; }); break; case 'end': this.cover(() => this.resume()); }
    }
    shown = { heard: this.booth.c.currentTime, scene: this.scene, again: this.again }; this.saver.frame(ms, canvas, this.S, true, this.paused, !!this.show && !this.early); this.early = false; this.most = Math.max(this.most, ((this.cam?.tape ?? []) as Take[]).reduce((n, q) => n + q.pcm.byteLength, 0)); await null; if ((this.saver as any).opening) await new Promise((r) => setImmediate(r));
  }
  private cover(f: () => void) { this.wipe ??= { at: ms + 390, f }; }
  private resume() { this.show = null; this.again = false; this.scene++; this.S.phase = 'kickoff'; }
  async run(secs: number, f?: () => void) { for (let i = 0; i < Math.round(secs * this.hz); i++) { f?.(); await this.frame(); } return this; }
  async until(f: () => boolean, most = 20) { for (let i = 0; i < most * this.hz && !f(); i++) await this.frame(); return f(); }
  /** `script` = [seconds after the goal, line, take]: he says exactly that */
  goal(big = false, script?: [number, string, number][], news?: News) { this.goals++; this.S.phase = 'goal'; this.slow = 1.2; this.show = new Order(big, false, { replay: this.o.replay ?? true, cinema: this.o.cinema ?? true }); this.saver.scored({ home: 'ŞİMŞEK', away: 'TORMENTA', score: [this.goals, 0], min: 30 }); if (script) { this.booth.caller.hush(); this.script = script.map(([s, kind, i]) => ({ at: this.t + s, l: { kind, i } })); } if (news) this.booth.caller.say(news); return this; }
  pause(on: boolean) { this.paused = on; if (on) this.booth.hush(); }
  /** the celebration, the replay and the kick-off, and the match goes on */
  async on() { await this.until(() => !this.show); await this.run(0.6); this.S.phase = 'play'; return this; }
}

// ------------------------------------------------------------------ what was heard: "Gol, gol, gol!", "Harika bir kafa vuruşu!" and "Farkı açtılar!", 0.76, 2.86 and 5.16 s after the goal, and the same three moments in English
const HEARD: [number, string, string][] = [[0.76, 'goal', 'Gol, gol, gol!'], [2.86, 'goal_header', 'Harika bir kafa vuruşu!'], [5.16, 'extends_lead', 'Farkı açtılar!']];
const script = (l: Lang): [number, string, number][] => HEARD.map(([t, kind, text]) => { const i = IX[l][kind].findIndex((e) => l !== 'tr' || e.t === text); if (i < 0) throw new Error(`${l} ${kind}: ${IX[l][kind].map((e) => e.t).join(' | ')}`); return [t, kind, i]; }), words = (l: Lang) => script(l).map(([, k, i]) => IX[l][k][i]);
const say = (k: Look) => `${f2(k.pre)} + ${f2(k.post)} sn, ses ${f2(k.audio)}, içinde: ${k.whole.join(' ') || '-'}${k.gone.length ? `, dışında: ${k.gone.join(' ')}` : ''}${k.half.length ? `, YARIM: ${k.half.join(' ')}` : ''}`, clean = (k: Look | null): k is Look => !!k && !k.half.length && k.first < 0.02 && k.last < 0.02 && k.jump < 0.06 && !k.strange && k.off < 0.06 && near(k.audio, k.secs, 0.08);
for (const l of LANGS) {
  const [a, b, c] = words(l), L = script(l), go = async (o: Opts, big: boolean, f?: (P: Play) => Promise<unknown>) => { const P = new Play({ lang: l, ...o }); await P.run(12); P.goal(big, L); if (f) await f(P); else await P.until(() => !!P.clip); return P; }, is = (k: Look | null, ...w: string[]) => clean(k) && k.whole.join() === w.join(), tell = (k: Look | null) => (k ? say(k) : 'film yok');
  head(`2. DUYULAN VAKA, ${l}: ${HEARD.map(([t], i) => `${f2(t)} sn “${words(l)[i].t}” ${f2(words(l)[i].d)} sn`).join(', ')}`); console.log(`     eski film 4.00. saniyede biterdi: “${b.t}” sözünün ${Math.round(((4 - HEARD[1][0]) / b.d) * 100)}%’i`);
  { const k = (await go({}, false)).look(); check('tekrar 4.3 sn’de: gol sözü tam, sığmayan söz hiç başlamaz', is(k, a.t) && near(k!.post, POST, 0.05) && k!.gone.join() === b.t, tell(k)); }
  { const k = (await go({}, true)).look(); check('büyük gol, sevinç sürüyor: film cümlenin sonunu bekler, üçüncü söz yok', is(k, a.t, b.t) && near(k!.post, HEARD[1][0] + b.d + TAIL * 2, 0.06), tell(k)); }
  for (const [n, o] of [['144 Hz', { hz: 144 }], ['30 Hz', { hz: 30 }], ['44100 Hz ses', { rate: 44100, burst: 1024 }]] as [string, Opts][]) { const k = (await go(o, true)).look(), q = (await go(o, false)).look(); check(`${n}: aynısı`, is(k, a.t, b.t) && is(q, a.t) && near(q!.post, POST, 0.05), `${f2(k?.post ?? 0)} ve ${f2(q?.post ?? 0)} sn, ses ile görüntü en çok ${((k?.off ?? 0) * 1000).toFixed(0)} ms ayrı`); }
  { const k = (await go({ cinema: false }, false)).look(); check('sinema kapalı, tekrar 3.3 sn’de: film orada biter', is(k, a.t) && k!.post > 3.1 && k!.post < 3.35, tell(k)); } { const k = (await go({ replay: false }, false)).look(); check('tekrar kapalı, 4.3 sn’de santra: santra filmde yok', is(k, a.t) && near(k!.post, POST, 0.05), tell(k)); }
  { const k = (await go({}, false, async (P) => { await P.run(1); P.show!.press('Enter'); await P.until(() => !!P.clip); })).look(); check('gol sözü sürerken geçilirse yarım kalmaz', is(k) && k!.post > 1 && k!.post < 1.6 && k!.gone.join() === a.t, tell(k)); }
  { const k = (await go({}, true, async (P) => { await P.run(4.1); P.show!.press('Enter'); await P.until(() => !!P.clip); })).look(); check('söz beklenirken geçilirse film 4 saniyede kalır', is(k, a.t) && near(k!.post, POST, 0.05), tell(k)); }
  { let still = 0; const P = await go({}, true, async (P) => { await P.run(4.2); P.pause(true); const t = P.t; await P.until(() => !!P.clip, 1); still = P.clip && P.t === t ? 1 : 0; }), k = P.look(); check('söz beklenirken duraklatılırsa film o sırada tamamlanır', !!still && is(k, a.t) && near(k!.post, POST, 0.05), tell(k)); }
  { const P = await go({}, true, async (P) => { await P.run(4); P.pause(true); await P.run(1); P.pause(false); await P.on(); }), k = P.look(); check('tam 4. saniyede F8 ya da ESC', is(k, a.t) && near(k!.post, POST, 0.05), tell(k)); }
  { const P = await go({}, false, async (P) => { await P.run(1.3); P.pause(true); await P.run(2); P.pause(false); await P.until(() => !!P.clip); }), k = P.look(); check('gol sözü duraklatmayla kesildiyse filmde yarımı yok, süre tam', clean(k) && !k.whole.includes(a.t) && near(k.post, POST, 0.05), tell(k)); }
  { const P = await go({}, true, async (P) => { await P.run(3.4); P.booth.hush(); await P.until(() => !!P.clip); }), k = P.look(); check('spikerin dili o sırada değişirse ya da M’ye basılırsa', clean(k) && !k.whole.includes(b.t) && near(k.post, POST, 0.05), tell(k)); }
  { const P = await go({}, true, async (P) => { P.booth.level = 0; await P.until(() => !!P.clip); }), k = P.look(); check('spikerin sesi kapalıysa beklenmez', is(k) && near(k!.post, POST, 0.05), tell(k)); }
  { const P = await go({}, false, async (P) => { await P.run(1); P.show!.press('Enter'); await P.until(() => P.S.phase === 'kickoff'); P.S.phase = 'play'; await P.run(0.5); P.goal(false, L.map(([t, ...x]) => [t + 0.6, ...x])); await P.until(() => !!P.clip); }), k = P.look(); check('hemen ardından ikinci gol: yalnız onun filmi, santradan başlar, ilk golün sözünün sonu yok', is(k, a.t) && near(k!.pre, 0.5, 0.1) && P.clip!.movie.title.includes('2-0') && near(k!.post, POST, 0.05), tell(k)); }
  { const P = await go({}, false, async (P) => { await P.run(3); P.show!.press('Enter'); await P.until(() => P.S.phase === 'kickoff'); await P.frame(); P.S.phase = 'full'; await P.run(1); }), k = P.look(); check('geçilen golün ardından maç biterse film yine tamam, sonra kamera kapanır', is(k, a.t) && !P.cam && made.bare === 1 && made.closed === 1, tell(k)); }
  { const P = await go({}, true, async (P) => { await P.run(4.1); P.S = { period: 1, phase: 'kickoff', so: null, tick: 0 }; P.show = null; await P.run(2); }); check('söz beklenirken yeni maç: eski film sunulmaz', !P.clip && !P.saver.button().length); }
  { const P = await go({}, true, async (P) => { await P.run(3.9); stuck = true; await P.until(() => !!P.clip, 4); }); check('ses kodlayıcısı yetişmezse yine de film var', !!P.clip && P.clip.movie.video.length > 300 && P.clip.movie.audio.length > 500, `${P.clip?.movie.audio.length} paket`); }
  void c;
}

head('3. UZUN GOOOL, KAPALI KAYIT, BİR KODLAYICI');
for (const l of LANGS) { const P = new Play({ lang: l }), i = IX[l].goal_long.reduce((m, e, i, L) => (e.d > L[m].d ? i : m), 0), d = IX[l].goal_long[i].d; await P.run(12); P.goal(false, [[POST + 0.4 - d, 'goal_long', i]]); await P.until(() => !!P.clip); const k = P.look(); check(`${l}: ${f2(d)} sn’lik GOOOL filmin sonunda sönerek biter, atılmaz`, !!k && k.voice.length === 1 && k.voice[0].share > 0.6 && k.last < 0.02 && k.jump < 0.06 && near(k.post, POST, 0.05), k ? `${f2(k.post)} sn, ${Math.round(k.voice[0].share * 100)}%` : ''); }
{ const P = new Play({ on: false }); await P.run(8); P.goal(true, script('tr')); await P.run(6); check('kayıt kapalıyken kodlayıcı, ikinci miks, ses kopyası yok', !made.coder && !made.bare && !P.booth.tap && !P.cam); P.show!.press('Enter'); await P.on(); P.saver.set(true); await P.run(9); P.goal(true, script('tr')); await P.until(() => !!P.clip); await P.on(); await P.run(9); P.goal(false, script('tr')); await P.until(() => !!P.clip); check('iki film, yine tek görüntü ve tek ses kodlayıcısı', made.coder === 2 && made.bare === 1 && clean(P.look()), say(P.look()!)); P.saver.set(false); await P.run(0.1); check('kapanınca ikinci miks de gider', made.closed === 1 && P.booth.tap.dead); }

// ------------------------------------------------------------------ whatever he likes to say, whenever he likes to say it
head('4. SPİKER KENDİ BİLDİĞİ GİBİ');
const TALK: [News['as'], Kind[]][] = [['save', ['save', 'save_big']], ['miss', ['near_miss', 'wide_big']], ['post', ['post']], ['restart', ['corner']], ['foul', ['foul_hard']], ['added', ['added_time']], ['build', ['counter', 'in_box']], ['danger', ['chance', 'one_on_one']], ['stop', ['clearance']]], ENDS: Kind[] = ['goal_header', 'what_a_goal', 'goal_finish', 'team_goal'], MEANS: Kind[] = ['extends_lead', 'go_ahead', 'equaliser', 'pull_back'];
for (const l of LANGS) {
  const T = { films: 0, plain: 0, over: 0, old: 0, head: 0, longer: 0, sub: 0, call: 0, calls: 0, more: 0, bad: [] as string[], post: [] as number[], pre: [] as number[], off: 0 }; let most = 0; for (let m = 0; m < 12; m++) {
    const P = new Play({ lang: l, seed: 100 + m * 7, hz: [60, 60, 144, 75][m % 4], rate: m % 5 === 4 ? 44100 : 48000, cinema: m % 6 !== 5 }), R = P.rnd; P.chat = () => { const [as, lines] = TALK[Math.floor(R() * TALK.length)]; return { as, lines, story: {}, about: { shot: {}, open: () => false } }; };
    for (let g = 0; g < 8; g++) {
      await P.run(4 + R() * 9); const big = R() < 0.35, about = { shot: null, open: () => false, gone: () => P.S.phase !== 'goal' }, more = (lines: Kind[]): News => ({ as: 'more', lines, side: 0, about }), at = P.booth.c.currentTime, skip = R() < 0.12 ? 1 + R() * 4 : 0; P.goal(big, undefined, { as: 'goal', lines: big ? ['goal', 'goal_long'] : ['goal'], then: [more([ENDS[Math.floor(R() * 4)]]), more([MEANS[Math.floor(R() * 4)]])] });
      if (skip) await P.run(skip, () => {}).then(() => P.show?.press('Enter')); await P.until(() => !!P.clip, 8); const k = P.look(); if (!k) { T.bad.push(`film yok ${m}.${g}`); await P.on(); continue; } T.films++; T.post.push(k.post); T.pre.push(k.pre); T.off = Math.max(T.off, k.off);
      // what a film that simply ends after four seconds would have cut in two, at its end and at its beginning
      const half = (x: number) => P.booth.said.some((s) => s.at < x - 0.03 && s.end > x + 0.03 && s.cut > x), z = Math.min(at + POST, at + k.post); if (half(z)) T.old++; if (half(at - k.pre)) T.head++; if (k.post > POST + 0.05) T.longer++; if (!big && !skip) { T.plain++; if (k.post > POST + 0.25) T.over++; } const shout = P.booth.said.find((s) => s.at > at && s.kind.startsWith('goal') && s.at < at + 3); if (shout && shout.end < at + k.post - 0.2) { T.calls++; if (k.whole.includes(shout.text)) T.call++; } T.more += k.whole.length;
      const faded = k.half.length === 1 && k.voice.some((v) => v.s.kind === 'goal_long' && v.share <= 0.97); if (!clean(faded ? { ...k, half: [] } : k) || k.post > POST + GRACE + 0.05 || (!skip && P.show?.big === false && k.post > POST + 0.35)) T.bad.push(`${m}.${g} ${say(k)} ${f2(k.first)} ${f2(k.last)} ${f2(k.jump)} ${k.strange} ${f2(k.off)}`); if (faded) T.sub++; await P.on();
    } most = Math.max(most, P.most);
  }
  check(`${l}: ${T.films} film, hiçbirinde yarım cümle, atlama ya da başka sahne yok`, T.films > 85 && !T.bad.length, T.bad.slice(0, 4).join(' · ')); console.log(`     dört saniyede kesilseydi: ${T.old} filmin sonunda, ${T.head} filmin başında yarım cümle olurdu`); check(`${l}: yetişen her gol sözü filmde`, T.call === T.calls && T.calls > 50, `${T.call}/${T.calls}, film başına ${f2(T.more / T.films)} tam söz, sönen GOOOL ${T.sub}`);
  check(`${l}: süreler`, Math.max(...T.post) < POST + GRACE + 0.05 && Math.max(...T.pre) < PRE + 2.1, `golden sonra ${f2(Math.min(...T.post))} - ${f2(Math.max(...T.post))} sn, cümle için uzayan ${T.longer}, ses ile görüntü en çok ${(T.off * 1000).toFixed(0)} ms ayrı`); console.log(`     tekrarı 4.3 sn’de başlayan ${T.plain} golden ${T.over} tanesi 4.25 saniyeyi aşar`); check(`${l}: ham ses belleği sınırlı`, most < 12 * 1048576, `en çok ${(most / 1048576).toFixed(1)} MB`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
