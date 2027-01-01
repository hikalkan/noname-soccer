// node --experimental-transform-types tools/tipsound.ts - a keeper turns the ball away with the fingers of one glove: is that what you hear as well? A few seconds, without a browser
// 1. the engine: every way he meets a ball has its own sound, `out` tells one glove from both, and an event from before that does not know it sounds as it did
// 2. the fingers: shorter, brighter and lighter than both palms, one recording in the very moment of the contact, no body behind it, and nothing at all with M on
// 3. real shots: the event says what his hands have done, and what is drawn with one glove is heard with one
// 4. the way from there to the engine, in the match and in the highlights at its end
// Levels are what the engine asks for. How it sounds takes ears, in the browser
import { readFileSync } from 'node:fs';
import { Rng } from '../src/core/math.ts';
import { drawn, lone } from '../src/game/beaten.ts';
import { F } from '../src/game/field.ts';
import { Tape } from '../src/game/highlight.ts';
import { Reel, type Source } from '../src/game/reel.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Ev, type Save, type SaveKind } from '../src/game/types.ts';

const DT = 1 / 60, hypot = Math.hypot, f2 = (x: number) => x.toFixed(2); let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); }, head = (t: string) => console.log('\n' + t);
Math.random = () => 0.5;      // the small dice of the engine lie in the middle: every number below is the one that stands in audio.ts

// ------------------------------------------------------------------ an audio context made of cardboard
let clock = 1, made: Node[] = [];
class Param { value: number; constructor(v: number) { this.value = v; } setTargetAtTime(v: number) { this.value = v; } setValueAtTime() {} linearRampToValueAtTime() {} exponentialRampToValueAtTime() {} cancelScheduledValues() {} }
class Node {
  made: string; to: Node[] = []; type = ''; gain = new Param(1); pan = new Param(0); frequency = new Param(350); Q = new Param(1); detune = new Param(0); playbackRate = new Param(1); threshold = new Param(0); ratio = new Param(1); attack = new Param(0); release = new Param(0); buffer: any = null; loop = false; from = -1;
  constructor(made: string) { this.made = made; } connect(n: Node) { this.to.push(n); return n; } disconnect() {} start(t = 0) { this.from = t; } stop() {}
  /** how much of it gets to n */ reach(n: Node): number { if (this === n) return 1; let s = 0; for (const x of this.to) s += x.reach(n); return (this.made === 'Gain' ? this.gain.value : 1) * s; }
}
const make = (k: string) => () => { const n = new Node(k); made.push(n); return n; }, ctx = { sampleRate: 48000, state: 'running', destination: new Node('end'), get currentTime() { return clock; }, resume: async () => {}, suspend: async () => {}, ...Object.fromEntries(['Gain', 'StereoPanner', 'BiquadFilter', 'BufferSource', 'Oscillator', 'Convolver', 'DynamicsCompressor', 'WaveShaper'].map((k) => ['create' + k, make(k)])) };
(globalThis as any).setTimeout = () => 0; Object.assign(globalThis, { location: { search: '?voice=off' }, localStorage: { getItem: () => null, setItem: () => {} }, document: { hidden: false, addEventListener: () => {} }, AudioContext: class { constructor() { return ctx; } } });
const { Sound } = await import('../src/audio/audio.ts'), INDEX = JSON.parse(readFileSync(new URL('../public/assets/sound.json', import.meta.url), 'utf8')) as Record<string, { d: number }[]>;
const s = new Sound() as any; s.ir = { sampleRate: 48000 }; s.prep = Promise.resolve(); s.attach(Object.fromEntries(['glove', 'hit', 'pass', 'header'].map((k) => [k, INDEX[k].map((e) => ({ b: { duration: e.d, kind: k }, a: 0, z: e.d, t: '' }))]))); void s.start(); s.startSong('none');

/** one recording: which, how loud, how fast, the highest that gets through, Hz, how long and how long after the contact, s, and what of it gets to the loudspeakers */
interface Heard { take: string; g: number; rate: number; cut: number; long: number; at: number; out: number }
/** what the engine lets off for one contact, a second after everything else; `tones` = how much weight it puts under it */
let tones = 0; const hear = (kind: SaveKind, out?: Save['out'], { caught = false, hot = false, v = 24 } = {}): Heard[] => {
  clock += 1; made = []; s.glove(hot, 0, kind, caught, v, out); tones = made.filter((n) => n.made === 'Oscillator').length;
  return made.filter((n) => n.made === 'BufferSource' && n.buffer?.kind).map((n) => ({ take: n.buffer.kind, g: n.to[0].gain.value, rate: n.playbackRate.value, cut: n.to[0].to[0].frequency.value, long: n.buffer.duration / n.playbackRate.value, at: n.from - clock, out: n.reach(s.master) * s.master.gain.value }));
};
const same = (a: Heard[], b: Heard[]) => a.length > 0 && JSON.stringify(a) === JSON.stringify(b), names = (l: Heard[]) => l.map((x) => x.take).join('+');
/** The four things gloves do, as events without `out` have always asked for them */
const ways = (v = 24) => ({ palms: hear('mid', undefined, { v }), fingers: hear('tip', undefined, { v }), hold: hear('mid', undefined, { v, caught: true }), fist: hear('punch', undefined, { v }) });

// ------------------------------------------------------------------ 1. what he did decides
head('1. NASIL DEĞDİYSE ÖYLE');
{
  const W = ways(), all = Object.values(W), off = (kinds: SaveKind[], out: Save['out'] | undefined, want: Heard[], o = {}) => kinds.filter((k) => !same(hear(k, out, o), want)).join(' '); check('avuç, parmak ucu, tutuş ve yumruk dört ayrı ses', all.every((a, i) => names(a) === 'glove' && all.every((b, j) => i === j || !same(a, b))));
  const one = off(['low', 'mid', 'top', 'high', 'tip'], 'tip', W.fingers), both = off(['low', 'mid', 'top', 'high', 'basket', 'scoop'], 'parry', W.palms), kept = off(['low', 'mid', 'top', 'high', 'basket', 'scoop', 'claim', 'smother', 'tip'], 'catch', W.hold, { caught: true });
  check('tek elle çelinen her yükseklikte parmak ucu', !one, one); check('iki elle çelinen her yükseklikte avuç', !both, both); check('tutulan top hep tutuş', !kept, kept); check('yumruk yumruk kalıyor', same(hear('punch', 'parry'), W.fist));
  check('ayak ve gövde eldiven değil, eskisi gibi', names(hear('leg', 'parry')) === 'pass+hit' && names(hear('block', 'parry')) === 'header+hit' && same(hear('leg', 'parry'), hear('leg')) && same(hear('block', 'parry'), hear('block'))); check('out bilmeyen eski olay: üstten aşırma parmak ucu, gerisi avuç', same(hear('top'), W.palms) && same(hear('low'), W.palms) && same(hear('tip'), W.fingers) && W.palms[0].g > W.fingers[0].g);
}

// ------------------------------------------------------------------ 2. what fingers sound like
head('2. PARMAK UCUNUN TINISI');
{
  const L = [12, 20, 24, 30].map((v) => { const { palms: [p], fingers: [f] } = ways(v); return { v, long: f.long / p.long, cut: f.cut / p.cut, g: f.g / p.g }; }); check('iki avuçtan kısa, parlak ve hafif, yine de duyulur', L.every((x) => x.long > 0.7 && x.long < 0.85 && x.cut > 1.15 && x.cut < 1.7 && x.g > 0.5 && x.g < 0.75), L.map((x) => `${x.v} m/s: süre x${f2(x.long)}, üst sınır x${f2(x.cut)}, seviye x${f2(x.g)}`).join(' | '));
  const tip = hear('mid', 'tip'), light = tones, storm = hear('top', 'tip', { hot: true }), still = tones; hear('mid', 'parry'); check('tek kayıt, tam temas anında, altında ağırlık yok', names(tip) === 'glove' && tip[0].at === 0 && !light && tones > 0); check('FIRTINA şutunda da tokada dönmüyor, iki elde gövdesi duruyor', names(storm) === 'glove' && storm[0].at === 0 && !still && names(hear('top', 'parry', { hot: true })) === 'glove+hit');
  const level = s.level('sfx'); s.setMuted(true); const mute = hear('mid', 'tip')[0].out; s.setMuted(false); s.setLevel('sfx', 0); const none = hear('mid', 'tip')[0].out; s.setLevel('sfx', level); const back = hear('mid', 'tip')[0].out; let threw = ''; try { (new Sound() as any).glove(false, 0, 'mid', false, 24, 'tip'); } catch (e) { threw = String(e); }
  check('M ve saha seviyesi onu da susturuyor, ses hiç açılmamışken de sorun yok', mute === 0 && none === 0 && back > 0 && !threw, threw || `${f2(mute)} / ${f2(none)} / ${f2(back)}`);
}

// ------------------------------------------------------------------ 3. real shots, as in tipflight.ts
head('3. GERÇEK ŞUTLAR');
{
  /** a save as it was told, what his hands had done by then (`did`), and whether one glove alone was drawn (`one`) */
  interface Kept { n: number; kind: SaveKind; out?: Save['out']; did: Save['out']; caught: boolean; one: boolean; v: number }
  const L: Kept[] = [], D = new Rng(47), I = newInput(), count = (f: (q: Kept) => boolean) => L.filter(f).length, some = () => (['mid', 'top'] as const).every((k) => count((q) => q.kind === k && q.did === 'tip') >= 8) && count((q) => q.did === 'parry') >= 8 && count((q) => q.caught) >= 8; let n = 10;
  for (; n < 2000 && !some(); n++) {
    const dist = D.range(8, 24), z0 = D.range(-12, 12), y = D.range(0.3, 2.6), z = D.range(-3.9, 3.9), v = D.range(17, 31), t = (n & 1) as 0 | 1, S = new Sim({ half: 600, difficulty: 0.76, seed: 4000 + n, human: false }, [0.8, 0.8]), g = S.gk(t), by = S.mates(1 - t)[9], d = S.dir[t], b = S.ball, l = hypot(dist, z0), o = Math.min(3.4, 0.9 + l * 0.1);
    for (const p of S.ps) p.off = p !== g && p !== by; S.setPhase('play'); S.set = null; S.now = 1; S.wet = 0; Object.assign(g, { x: d * ((dist / l) * o - F.HX), z: (z0 / l) * o, face: Math.atan2(d * (dist - (dist / l) * o), z0 * (1 - o / l)), react: D.range(0.1, 0.19), vz: 0 }); Object.assign(by, { x: d * (dist + 0.5 - F.HX), z: z0, cool: 2 });
    S.putBall(d * (dist - F.HX), z0); b.last = by; b.lastTeam = by.team; (S as any).launch(-d * F.HX, y, z, hypot(dist, z - z0) / v); S.sinceKick = 0; b.shot = { by, t: 0, on: false, fine: false, dist, pen: false }; S.lastShot = { by, t: S.now }; S.events.length = 0;
    for (let i = 0, clip = ''; i < 120; i++) { const came = hypot(b.vx, b.vy, b.vz); S.step(DT, I); clip = g.save ? drawn(g, g.save, clip) : ''; const e = S.events.find((x): x is Extract<Ev, { e: 'save' }> => x.e === 'save'); S.events.length = 0; if (!e) continue; L.push({ n, kind: e.kind, out: e.out, did: g.save!.out, caught: e.caught, one: lone(clip), v: came }); break; }
  }
  const want = (q: Kept) => { const W = ways(q.v); return q.kind === 'leg' || q.kind === 'block' ? hear(q.kind, undefined, { v: q.v }) : q.caught ? W.hold : q.kind === 'punch' ? W.fist : q.did === 'tip' || q.kind === 'tip' ? W.fingers : W.palms; }, list = (l: Kept[]) => l.slice(0, 4).map((q) => `n=${q.n} ${q.kind}:${q.did}`).join(', '), tips = L.filter((q) => q.did === 'tip' && (q.kind === 'mid' || q.kind === 'top')), turned = count((q) => q.one && q.did !== 'tip');
  check('orta ve yüksek tek el, iki el ve tutuş, yeterince', some(), `${n - 10} şut, ${L.length} kurtarış: ${tips.length} tek el, ${count((q) => q.did === 'parry')} çelme, ${count((q) => q.caught)} tutuş; tek elle başlayıp son anda dönen ${turned}`);
  const lies = L.filter((q) => q.out !== q.did || q.caught !== (q.did === 'catch')), wrong = L.filter((q) => !same(hear(q.kind, q.out, { caught: q.caught, v: q.v }), want(q))), apart = tips.filter((q) => !q.one || !same(hear(q.kind, q.out, { v: q.v }), ways(q.v).fingers)); check('olay, ellerin yaptığını olduğu gibi söylüyor', !lies.length, list(lies)); check('her kurtarış kendi sesiyle', !wrong.length, list(wrong)); check('tek eldivenle çizilen, tek eldivenle duyuluyor', !apart.length, list(apart));
}

// ------------------------------------------------------------------ 4. from the event to the engine
head('4. MAÇTA VE ÖZETTE');
{
  const BLANK: Source = { take: (from, n) => ({ from, n, rec: new Float32Array(0), ball: new Float32Array(0) }) };
  /** a penalty he keeps out, in the match or as the last one of a shoot-out: what the highlights know of that save */
  const kept = (out: Save['out'] | undefined, so: boolean) => {
    const T = new Tape(), R = new Reel(), ps = Array.from({ length: 22 }, (_, id) => ({ id, team: id > 10 ? 1 : 0, idx: id % 11, x: 0, z: 0, save: null as any })), by = ps[9], gk = ps[11], b: any = { x: F.HX - 11, y: 1, z: 0, vx: 0, vy: 0, vz: 0, owner: null, shot: null }, S: any = { ps, dir: [1, -1], ball: b, events: [], score: [0, 0], minute: 30, period: 1, lastMinute: false, so: so ? { end: 1 } : null, set: null, phase: 'play', lastShot: { by }, goalX: (t: number) => (t ? -F.HX : F.HX), gk: (t: number) => ps[t * 11] };
    const tick = (n: number, e?: unknown) => { for (let i = 0; i < n; i++) { b.x += b.vx * DT; if (!i && e) S.events.push(e); R.step(S, T, BLANK); S.events.length = 0; T.push(b, ps); } }; tick(60); b.shot = { by, pen: true, fine: false }; b.vx = 24; tick(20, { e: 'kick', kind: 'shot', p: by, power: 0.8, hot: false, v: 24 });
    gk.save = { kind: 'mid', side: 1, x: b.x, y: 1, z: 0, x0: b.x, z0: -3, shot: true, out: out ?? 'parry', done: true }; b.vx = -5; tick(18, { e: 'save', gk, by, caught: false, hot: false, kind: 'mid', ...(out && { out }) }); tick(40, so ? { e: 'so', team: 0, by, gk, ok: false, how: 'save', why: '', fine: false, last: true } : undefined); return R.pool[0]?.save;
  };
  const W = ways(), told = [false, true].map((so) => (['tip', 'parry', undefined] as const).map((out) => { const q = kept(out, so); return !!q && q.out === out && same(hear(q.kind, q.out), out === 'tip' ? W.fingers : W.palms); })); check('özet kurtarışı bir daha aynı sesle çalıyor, seri penaltıda da, eski kayıtta da', told.flat().every(Boolean), told.map((l) => l.map(Number).join('')).join(' / '));
  // only a browser can run app.ts
  const app = readFileSync(new URL('../src/app.ts', import.meta.url), 'utf8'); check('oyunda da öyle bağlı: aynı karede, olayın kendi bilgisiyle', app.includes('snd.glove(e.hot, pan, e.kind, e.caught, came(), e.out);') && app.includes('snd.glove(!!k?.hot, pan, c.save.kind, c.save.caught, c.v, c.save.out);') && app.split('snd.glove(').length === 3);
}
console.log(`\n${bad ? bad + ' HATA' : 'hepsi doğru'}`); process.exitCode = bad ? 1 : 0;
