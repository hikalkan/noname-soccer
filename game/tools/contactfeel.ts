// node --experimental-transform-types tools/contactfeel.ts [matches] - two men meet: can you hear and see what it was, and does the turf answer at the right moment? Without a browser. How it sounds and looks takes ears and eyes
// 1. a nudge, a shoulder and a crash are read apart, and who gives way
// 2. the ear: three different steps, no tone that comes back with every blow, no groan behind every one of them
// 3. the turf: bits fly the way the boot is pushed, the harder the more, by weather and quality, never many beside the ball, never more than the budget
// 4. the moment: not before the boot is down, and a fall when the body is there, once. The same two a step later are still the same blow
// 5. app.ts and the pad
// 6. two real men on their own: shoulders and boots, as many as it takes to tell them apart, whatever the matches bring
// 7. whole matches with real bodies: every fall is told once, boots that slip are on the grass, and the match does not know about any of it
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { Rng } from '../src/core/math.ts';
import { felt } from '../src/core/rumble.ts';
import { read } from '../src/game/ai.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, newRub, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';
import { Contacts, FEEL, impact, meeting, type Contact, type Drawn, type Meet, type Tell } from '../src/render/contact.ts';
import { Fx } from '../src/render/fx.ts';
import type { Quality } from '../src/render/post.ts';

const T0 = Date.now(), DT = 1 / 60, GAMES = +(process.argv[2] ?? 2), W: any = globalThis, hyp = Math.hypot, dice = new Rng(5); Math.random = () => dice.next();
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); }, head = (t: string) => console.log('\n' + t);
const mean = (l: number[]) => l.reduce((a, x) => a + x, 0) / (l.length || 1), mid = (l: number[]) => [...l].sort((a, b) => a - b)[l.length >> 1] ?? 0, dB = (a: number, b: number) => 20 * Math.log10(a / b), f2 = (x: number) => x.toFixed(2);

// ------------------------------------------------------------------ 1. what it was
head('1. NE OLDU');
/** a man on paper: only what is asked for here */
const man = (id: number, o: Partial<Pl> = {}, blow = 0) => ({ id, team: id < 11 ? 0 : 1, idx: id % 11, x: 0, z: 0, vx: 0, vz: 0, face: 0, state: 'move', t: 0, clip: '', blow: null, ...o, rub: { ...newRub(), jx: blow } }) as Pl;
const low = { x: 1, z: 0, s: 0.5, low: true }, told = (e: 'tackle' | 'clash', p: Pl, on: Pl, s: number, hard = false) => meeting({ e, p, on, s, hard } as any);
{
  const barge = (o: Partial<Pl> = {}, b = 0) => man(5, { state: 'charge', clip: 'barge', vz: 7, ...o }, b), poke = () => man(5, { state: 'charge', clip: 'poke', vz: 5 }), he = (o: Partial<Pl> = {}, b = 0) => man(16, { x: 1, vz: 7, ...o }, b), up = { state: 'kick' } as const;
  const L: [string, Contact, Meet][] = [
    ['ayak sıyırır', told('tackle', poke(), he(), 0.22), 'nudge'], ['ayak bacağı alır', told('tackle', poke(), he({ state: 'down', clip: 'trip', blow: low }), 0.4), 'legs'], ['denk omuz', told('tackle', barge({}, 0.3), he({}, 0.4), 0.28), 'shoulder'], ['güçlü omuz', told('tackle', barge(), he({}, 0.9), 0.7), 'shoulder'],
    ['deviren omuz', told('tackle', barge(), he({ state: 'down', clip: 'fallside', blow: { ...low, low: false } }, 1), 0.7, true), 'crash'], ['tam sürat çarpışma', told('clash', man(5, { vz: 8 }), he({ vz: -8 }), 0.5), 'crash'], ['kayma', told('tackle', man(5, { state: 'slide', clip: 'slide', vz: 6 }), he({ state: 'down', clip: 'tumble', blow: low }), 0.9, true), 'legs'],
    ['havada kafa kafaya', told('clash', man(5, up), he(up), 0.6), 'body'], ['düdükten sonra itiş', told('clash', man(5, { state: 'emote' }), he({ state: 'emote' }), 0.2), 'body'],
  ];
  check('dokunuş, omuz, çarpışma, bacak ve hava ayrı okunur', L.every(([, c, m]) => c.meet === m && c.k >= 0 && c.k <= 1 && Math.abs(hyp(c.x, c.z) - 1) < 1e-9), L.map(([n, c, m]) => `${n}: ${c.meet}${c.meet === m ? '' : ` (${m} olmalı)`} ${f2(c.k)}`).join(' | '));
  const wall = told('tackle', barge({}, 0.7), he({}, 0.25), 0.24), won = told('tackle', barge({}, 0.1), he({}, 0.8), 0.5); check('duvara çarpan omuzda savrulan, omuz atandır; ötekinde rakip', wall.out.id === 5 && wall.x < -0.99 && won.out.id === 16 && won.x > 0.99);
  check('kamera hafif temasta neredeyse kıpırdamaz, hiçbirinde eskisinden çok sallanmaz', FEEL.nudge.shake[1] <= 0.05 && FEEL.shoulder.shake[1] < 0.2 && FEEL.shoulder.shake[1] < FEEL.crash.shake[0] && Math.max(...Object.values(FEEL).flatMap((x) => x.shake)) <= 0.42);
}

// ------------------------------------------------------------------ 2. the ear, on an audio context made of cardboard
head('2. SES');
let clock = 0; class Param { value: number; first = NaN; constructor(v: number) { this.value = v; } setValueAtTime(v: number) { if (Number.isNaN(this.first)) this.first = v; } linearRampToValueAtTime() {} exponentialRampToValueAtTime() {} setTargetAtTime() {} cancelScheduledValues() {} }
class Part { made: string; type = ''; buffer: unknown = null; loop = false; from = -1; gain = new Param(1); pan = new Param(0); frequency = new Param(350); Q = new Param(1); detune = new Param(0); playbackRate = new Param(1); threshold = new Param(0); ratio = new Param(1); attack = new Param(0); release = new Param(0); constructor(made: string) { this.made = made; } connect(n: Part) { return n; } disconnect() {} start(t = 0) { this.from = t; } stop() {} }
let parts: Part[] = []; const ctx = { sampleRate: 48000, state: 'running', destination: new Part('end'), get currentTime() { return clock; }, resume: async () => {}, suspend: async () => {}, ...Object.fromEntries(['Gain', 'StereoPanner', 'BiquadFilter', 'BufferSource', 'Oscillator', 'Convolver', 'DynamicsCompressor', 'WaveShaper'].map((k) => ['create' + k, () => { const n = new Part(k); parts.push(n); return n; }])) };
W.setTimeout = () => 0; Object.assign(W, { location: { search: '?voice=off' }, localStorage: { getItem: () => null, setItem: () => {} }, document: { hidden: false, addEventListener: () => {}, createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }, AudioContext: class { constructor() { return ctx; } } });
const { blow, MEET, Sound } = await import('../src/audio/audio.ts');
interface Heard { kind: string; i: number; t: number; g: number; r: number }
const engine = (recorded = true) => {
  const s = new Sound() as any, log: Heard[] = []; s.ir = { sampleRate: 48000 }; s.prep = Promise.resolve(); if (recorded) s.attach(Object.fromEntries(([['hit', 9], ['grunt', 8], ['fall', 2], ['slide', 3], ['touch', 8]] as const).map(([k, n]) => [k, Array.from({ length: n }, () => ({ b: { duration: 0.3 }, a: 0, z: 9, t: '' }))])));
  void s.start(); s.startSong('none'); s.onPlay = (kind: string, i: number, t: number, _d: number, g: number, r: number) => log.push({ kind, i, t, g, r }); /** what `f` lets off, ten seconds after everything else */ const alone = (f: () => void) => { clock += 10; log.length = 0; parts = []; f(); return [...log]; }; return { s, log, alone, level: (f: () => void) => mean(Array.from({ length: 80 }, () => alone(f)[0]?.g ?? 0)) };
};
{
  const { s, log, alone, level } = engine(), nudge = level(() => s.thud(0.15, 0, 'nudge')), even = level(() => s.thud(0.2, 0, 'shoulder')), firm = level(() => s.thud(0.8, 0, 'shoulder')), crash = level(() => s.thud(0.8, 0, 'crash'));
  check('dokunuş, denk omuz, güçlü omuz ve çarpışma dört ayrı basamak', dB(even, nudge) > 7 && dB(firm, even) > 2 && crash > firm && dB(crash, even) > 4, `${f2(nudge)} < ${f2(even)} < ${f2(firm)} < ${f2(crash)}`);
  const [n, o, c] = [blow(MEET.nudge, 0.3), blow(MEET.shoulder, 0.3), blow(MEET.crash, 0.8)]; check('rengi de ayrı: dokunuş ince ve ağırlıksız, çarpışma derin ve sahadan döner', n.rate > o.rate * 1.15 && o.rate > c.rate * 1.15 && !n.thump && c.thump > o.thump * 2 && c.echo > o.echo * 2.5 && n.echo < o.echo);
  let tones = 0; const deep: number[] = []; for (let i = 0; i < 24; i++) { alone(() => s.thud(0.6, 0, (['shoulder', 'crash', 'body', 'legs', 'fall', 'nudge'] as const)[i % 6])); tones += parts.filter((p) => p.made === 'Oscillator').length; if (i % 6 === 1) for (const p of parts) if (p.type === 'lowpass' && !Number.isNaN(p.frequency.first)) deep.push(p.frequency.first); }
  check('hiçbir gövde temasında perdeli ton yok, ağırlığın rengi her seferinde başka', !tones && deep.length === 4 && new Set(deep).size === deep.length, deep.map((x) => Math.round(x) + ' Hz').join(', '));
  // the four contacts of a minute somebody has really played: 49.834, 50.239, 51.392 and 54.059 s
  const TIMES = [0, 0.405, 1.558, 4.225], row = (who: number[], k: number[]) => { clock += 20; log.length = 0; const t = clock; TIMES.forEach((at, i) => { clock = t + at; s.thud(k[i], 0, 'shoulder'); s.grunt(k[i], 0, who[i]); }); return { hits: log.filter((h) => h.kind === 'hit'), sighs: log.filter((h) => h.kind === 'grunt').map((h) => h.t - t) }; };
  const same = row([5, 5, 5, 5], [0.6, 0.6, 0.6, 0.6]), others = row([5, 16, 7, 18], [0.6, 0.6, 0.6, 0.6]), worse = row([5, 16, 7, 18], [0.5, 0.95, 0.6, 0.6]);
  check('art arda dört omuzda dört aynı homurtu yok, ama daha sertinin sesi çıkar', same.hits.length === 4 && same.sighs.length === 1 && others.sighs.length === 2 && worse.sighs.length === 3, `aynı oyuncu ${same.sighs.length}, başka oyuncular ${others.sighs.length}, ikincisi çok sertse ${worse.sighs.length}`);
  check('aynı darbe kaydı peş peşe çalmaz', [same, others, worse].every((r) => r.hits.every((h, i) => !i || h.i !== r.hits[i - 1].i))); check('homurtu darbenin üstünde değil, hemen ardında', [...same.sighs, ...others.sighs].every((t) => { const d = Math.min(...TIMES.map((at) => (t >= at ? t - at : 9))); return d > 0.04 && d < 0.13; }));
  const voice = (who: number) => mean(Array.from({ length: 40 }, () => alone(() => s.grunt(0.7, 0, who))[0]?.r ?? 0)); check('herkesin kendi sesi var', Math.abs(voice(1) - voice(8)) > 0.05, `${f2(voice(1))} / ${f2(voice(8))}`);
  const tint = (wet: boolean) => mean(Array.from({ length: 40 }, () => { alone(() => s.scuff(0.6, 0, wet)); return parts.find((p) => p.made === 'BiquadFilter')!.frequency.value; })), scuff = level(() => s.scuff(0.6, 0, true)); check('krampon kayması duyulur, darbenin altında kalır, ıslakta tıslar', alone(() => s.scuff(0.6, 0, true)).map((h) => h.kind).join() === 'slide' && scuff > 0.05 && scuff < even * 0.7 && tint(true) > tint(false) * 1.4, `${f2(scuff)}, ${Math.round(tint(false))} / ${Math.round(tint(true))} Hz`);
}
{ const { s } = engine(false), all = [...(Object.keys(MEET) as (keyof typeof MEET)[]).map((k) => () => s.thud(0.8, 0, k)), () => s.scuff(0.8, 0, true), () => s.scuff(0.8, 0, false), () => s.grunt(0.8, 0, 3)]; check('kayıtlar yokken hepsinin yedeği var', all.every((f) => { clock += 10; parts = []; f(); return parts.some((p) => (p.made === 'Oscillator' || p.made === 'BufferSource') && p.from >= clock); })); }

// ------------------------------------------------------------------ 3. the turf
head('3. ÇİM');
interface Bit { by: string; x: number; z: number; vx: number; vy: number; vz: number; light: number; a: number; size: number; life: number }
class Lab {
  fx: Fx; bits: Bit[] = []; marks: { long: number; w: number; tear: number; press: number }[] = []; t = 1; cam = new THREE.PerspectiveCamera();
  constructor(q: Quality = 'high', sky: 0 | 1 | 2 = 0, ball = [30, 30]) {
    const f = (this.fx = new Fx(new THREE.Scene(), q)); f.setRain(sky === 1 ? 1 : 0); f.setSnow(sky === 2 ? 1 : 0); (f as any).wake.near.uBall.value.set(ball[0], 0.12, ball[1]); f.mark = (x0, z0, x1, z1, w, tear, press) => this.marks.push({ long: hyp(x1 - x0, z1 - z0), w, tear, press }); this.pass(0);
    for (const by of ['smoke', 'spark', 'clod'] as const) { const s = f[by], emit = s.emit.bind(s); s.emit = (...e) => { const c = e[6]; this.bits.push({ by, x: e[0], z: e[2], vx: e[3], vy: e[4], vz: e[5], light: 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b, a: e[7], size: Math.max(e[8], e[9]), life: e[10] }); emit(...e); }; }
  }
  pass(sec: number) { this.fx.update(sec, (this.t += sec), this.cam); }
  /** what flies in n separate moments */ of(f: (fx: Fx) => void, n = 12) { this.bits.length = this.marks.length = 0; for (let i = 0; i < n; i++) { this.pass(4); f(this.fx); } return { solid: this.bits.filter((b) => b.by !== 'smoke'), haze: this.bits.filter((b) => b.by === 'smoke'), marks: [...this.marks] }; }
}
{
  const dry = new Lab(), wet = new Lab('high', 1), snow = new Lab('high', 2), speed = (l: Bit[]) => mean(l.map((b) => hyp(b.vx, b.vz)));
  const way = ([lab, x, z]: [Lab, number, number]) => lab.of((f) => f.slip(0, 0, x, z, 0.8)).solid.every((b) => { const on = b.vx * x + b.vz * z, side = Math.abs(b.vz * x - b.vx * z); return on > 1 && side < on * 0.6; }); check('parçalar itişin yönünde, dar bir yelpazede uçar', ([[dry, 1, 0], [dry, 0, -1], [wet, -1, 0], [snow, 0.6, 0.8]] as [Lab, number, number][]).every(way));
  const K = [0.1, 0.4, 0.8, 1], steps = K.map((k) => dry.of((f) => f.slip(0, 0, 1, 0, k)).solid); check('sertleştikçe çoğalır ve hızlanır', steps.every((l, i) => !i || (l.length > steps[i - 1].length && speed(l) > speed(steps[i - 1]))), steps.map((l, i) => `${K[i]}: ${l.length / 12} parça ${speed(l).toFixed(1)} m/s`).join(', '));
  const big = [dry, wet, snow].map((l) => ({ slip: l.of((f) => f.slip(0, 0, 1, 0, 1)), fall: l.of((f) => f.lands(0, 0, 6, 0, 1)) })), all = big.flatMap((b) => [...b.slip.solid, ...b.fall.solid]); check('küçük, alçak ve kısa: patlama yok', all.every((b) => b.size < 0.05 && b.life <= 0.6 && b.vy ** 2 / 19.6 < 0.35), `en iri ${(200 * Math.max(...all.map((b) => b.size))).toFixed(0)} cm, en yüksek ${(100 * Math.max(...all.map((b) => b.vy ** 2 / 19.6))).toFixed(0)} cm, en uzun ${f2(Math.max(...all.map((b) => b.life)))} s`);
  const share = (l: Bit[], f: (b: Bit) => boolean) => l.filter(f).length / l.length, [d, w, s] = big.map((b) => [...b.slip.solid, ...b.fall.solid]); check('ıslakta su, kuruda ot ve toprak, arada ışık yakalayan bir parça, karda kar', share(w, (b) => b.by === 'spark') > 0.5 && !share(d, (b) => b.by === 'spark') && share(d, (b) => b.light > 0.5) > 0.12 && share(d, (b) => b.light > 0.5) < 0.45 && !share(s, (b) => b.by === 'spark') && share(s, (b) => b.light > 0.5) > 0.6, `ıslakta su %${Math.round(100 * share(w, (b) => b.by === 'spark'))}, kuruda parlayan %${Math.round(100 * share(d, (b) => b.light > 0.5))}, karda kar %${Math.round(100 * share(s, (b) => b.light > 0.5))}`);
  check('düşen gövdenin iki yanından çıkar, çoğu gittiği yöne', big.every((b) => share(b.fall.solid, (q) => q.vz > 0) > 0.3 && share(b.fall.solid, (q) => q.vz < 0) > 0.3 && share(b.fall.solid, (q) => q.vx > 0) > 0.6)); check('pus incedir', big.flatMap((b) => [...b.slip.haze, ...b.fall.haze]).every((b) => b.a <= 0.2 && b.size < 0.8));
  const poor = new Lab('low').of((f) => { f.slip(0, 0, 1, 0, 1); }).solid.length, full = dry.of((f) => f.slip(0, 0, 1, 0, 1)).solid.length; check('düşük kalitede yarısından az, yine de görünür', poor > 0 && poor < full * 0.5, `${poor / 12} / ${full / 12}`);
  const by = new Lab('high', 1, [0.3, 0]).of((f) => { f.slip(0, 0, 1, 0, 1); f.lands(0, 0, 5, 0, 1); }), far = wet.of((f) => { f.slip(0, 0, 1, 0, 1); f.lands(0, 0, 5, 0, 1); }); check('topun yanında seyrek, önünde pus yok', by.solid.length < far.solid.length * 0.42 && !by.haze.length && far.haze.length > 0, `${by.solid.length / 12} / ${far.solid.length / 12} parça`);
  const crowd = dry.of((f) => { for (let i = 0; i < 12; i++) { f.slip(i, 0, 1, 0, 1); f.lands(i, 2, 5, 0, 1); } }, 1).solid.length; dry.pass(4); dry.bits.length = 0; for (let i = 0; i < 60; i++) { dry.fx.slip(0, 0, 1, 0, 1); dry.fx.slip(3, 0, 1, 0, 1); dry.pass(DT); } check('kaç kişi boğuşursa boğuşsun bütçe aşılmaz', crowd <= 44 && dry.bits.filter((b) => b.by !== 'smoke').length <= 80, `aynı anda ${crowd}, bir saniyede ${dry.bits.filter((b) => b.by !== 'smoke').length}`);
  const one = dry.of((f) => f.slip(0, 0, 1, 0, 0.9), 1).marks, none = dry.of((f) => f.slip(0, 0, 1, 0, 0.9, false), 1).marks, bed = dry.of((f) => f.lands(0, 0, 6, 0, 0.9), 1).marks; check('sert kaymada tek kısa çizik, hafifinde hiç; düşen çimi söker değil yatırır', one.length === 1 && one[0].long < 0.45 && one[0].w <= 0.05 && !none.length && bed.length === 1 && bed[0].press > 0.7 && bed[0].tear < 0.1);
  wet.fx.slip(0, 0, 1, 0, 1); wet.fx.clearAir(); check('tekrar başlarken havada hiçbiri kalmaz', (['smoke', 'spark', 'clod'] as const).every((k) => { const p = (wet.fx[k] as any).a.p0.array as Float32Array; for (let i = 3; i < p.length; i += 4) if (p[i] > -999) return false; return true; }));
}

// ------------------------------------------------------------------ 4. the moment
head('4. DOĞRU AN');
{
  /** bodies on paper: which boots are planted, by number of the man */
  const stand = (feet: Record<number, [boolean, boolean]>): Drawn => ({ planted: (id, i) => feet[id]?.[i] ?? false, boot: (id, i) => ({ x: id + i * 0.1, y: feet[id]?.[i] ? 0.09 : 0.4, z: 0 }), hips: (id) => ({ x: id, z: 5 }) }), S = (ps: Pl[], now: number) => ({ now, phase: 'play' as const, ps, ball: { x: 0, z: 0 } }), slips = (l: Tell[]) => l.flatMap((t) => (t.what === 'slip' ? [t] : []));
  const p = man(5, { x: 0, vz: 7, state: 'charge', clip: 'barge' }), q = man(16, { x: 1, vz: 7 }, 0.9), c = told('tackle', p, q, 0.7), run = (lands: number) => { const C = new Contacts(), out: { t: number; id: number; k: number; dx: number; x: number; marks: boolean }[] = []; C.add(c, 10); for (let i = 0; i < 40; i++) for (const t of slips(C.step(S([p, q], 10 + i * DT), stand({ 5: [false, true], 16: [i >= lands, false] })))) out.push({ t: i, id: t.p.id, k: t.k, dx: t.dx, x: t.x, marks: t.marks }); return out; }, L = run(9);
  // both face up the pitch, he is thrown to his own left: that foot is boot 0; the other one pushes off his right, which is away from him
  check('iten hemen, dış ayağından; savrulan, o yandaki ayağı basınca kayar', L.length === 2 && L[0].id === 5 && L[0].t === 0 && L[0].dx < -0.99 && Math.abs(L[0].x - 5.1) < 1e-9 && L[1].id === 16 && L[1].t === 9 && L[1].dx > 0.99 && L[1].x === 16, L.map((l) => `${l.id}: ${(l.t * DT * 1000).toFixed(0)} ms, ${f2(l.k)}`).join(' | ')); check('savrulan daha çok kayar, izi yalnız o bırakır', L[1].k > L[0].k * 1.8 && L[1].marks && !L[0].marks); check('ayağı zamanında basmazsa hiçbir şey uydurulmaz', run(99).length === 1);
  const load = (e: Contact) => { const C = new Contacts(); C.add(e, 10); return Math.max(0, ...slips(C.step(S([p, q], 10), stand({ 5: [true, true], 16: [true, true] }))).map((t) => t.k)); }, poke = man(5, { state: 'charge', clip: 'poke', vz: 5 }), ladder = [load(told('tackle', poke, q, 0.22)), load(told('tackle', man(5, { vz: 7 }, 0), man(16, { x: 1, vz: 7 }, 0.4), 0.28)), load(c), load({ ...c, meet: 'crash', k: 0.9 })]; check('dokunuş < denk omuz < güçlü omuz < çarpışma', ladder.every((k, i) => !i || k > ladder[i - 1] * 1.2) && ladder[0] < 0.2, ladder.map(f2).join(' < '));
  const fall = (clip: string, hz = 60) => { const C = new Contacts(), v = man(16, { state: 'down', clip, vx: 5, blow: { x: 1, z: 0, s: 0.6, low: false } }), at: number[] = []; for (let i = 0; i < hz * 1.5; i++) { v.t = i / hz; for (const t of C.step(S([v], 20 + i / hz), stand({}))) if (t.what === 'lands') at.push(v.t); } return at; }, FALLS = ['fall', 'fall_M', 'fallside', 'fallside_M', 'fallback', 'tumble_M'];
  check('düşüş gövde yere değince bir kez anlatılır, her kare hızında', [30, 60, 144].every((hz) => FALLS.every((f) => { const l = fall(f, hz); return l.length === 1 && l[0] >= impact(f) - 1e-9 && l[0] < impact(f) + 1.01 / hz; })), FALLS.map((f) => `${f} ${f2(fall(f)[0])} s`).join(', ')); check('sendeleyen ve takılan düşmüş sayılmaz', !['stumble', 'stumble_side_M', 'trip', 'pain', 'rise'].some((f) => fall(f).length));
  { const C = new Contacts(); C.add(c, 10); C.clear(); check('yeni sahnede bekleyen temas kalmaz', !C.step(S([p, q], 10), stand({ 5: [true, true], 16: [true, true] })).length); }
  { // the same two again a step later: one blow. A hard one holds the picture, so for the ear that step can be a tenth of a second away (`held`)
    const then = (first: Contact, next: Contact, wait: number) => { const C = new Contacts(); return C.add(first, 10) && C.add(next, 10 + wait); }, soft: Contact = { ...c, k: 0.13 }, crash: Contact = { ...c, meet: 'crash', k: 0.9 }, back: Contact = { ...c, out: c.by, by: c.out, k: 0.6 }, other: Contact = { ...c, out: man(17, { x: 1, vz: 7 }) };
    check('aynı ikilinin birkaç adım içindeki ikinci darbesi aynı vuruştur, bu kez öteki savrulsa da', [DT, 4 * DT].every((t) => !then(c, c, t) && !then(c, back, t)) && then(c, c, 0.1)); check('başka ikili de, belirgin daha serti de yine anlatılır', then(c, other, DT) && then(soft, { ...c, k: 0.9 }, DT) && then(soft, crash, DT));
    { const C = new Contacts(); let n = 0; for (let i = 0; i < 12; i++) n += +C.add(c, 10 + i * DT); C.clear(); check('süren itişme yutulmaz, yeni sahne eskisini hatırlamaz', n === 3 && C.add(c, 10 + 12 * DT), `0.2 saniyede ${n}`); }
    { const C = new Contacts(), turf = [0, 1].map((i) => { C.add(c, 10 + i * DT); return slips(C.step(S([p, q], 10 + i * DT), stand({ 5: [true, true], 16: [true, true] }))).length; }); check('tekrarı çimi bir daha sökmez', turf.join() === '2,0', turf.join(' / ')); }
    const luck = dice.s, { s, log } = engine(), knocks = (first: Contact, next: Contact, held: number) => { const C = new Contacts(); clock += 20; log.length = 0; [first, next].forEach((e, i) => { if (C.add(e, 10 + i * DT)) s.thud(e.k, 0, e.meet); clock += held; }); return log.filter((h) => h.kind === 'hit').length; }, N = [knocks(c, c, DT), knocks(crash, crash, 0.13), knocks(crash, { ...crash, out: other.out }, 0.13), knocks(soft, crash, DT)]; dice.s = luck; // the bodies in the matches below have the habits they have always had
    check('aynı vuruş tek tok, görüntü dururken de; başka ikili ve sert ikinci darbe duyulur', N.join() === '1,1,2,2', N.join(' / '));
  }
  // two who lean on each other: told with a step, and then for a while no more
  { const C = new Contacts(), a = man(5, { vz: 6 }), b = man(16, { x: 0.8, vz: 6 }); Object.assign(a.rub, { foe: b, x: 1, press: 0.9, edge: -0.6, hold: 0.6 }); Object.assign(b.rub, { foe: a, x: -1, press: 0.9, edge: 0.6, lean: 1 }); const l: { id: number; t: number; k: number }[] = []; for (let i = 0; i < 240; i++) { const L = i % 40 < 10, R = i % 40 >= 20 && i % 40 < 30; for (const t of slips(C.step(S([a, b], 30 + i * DT), stand({ 5: [L, R], 16: [L, R] })))) l.push({ id: t.p.id, t: i * DT, k: t.k }); }
    const gives = l.filter((x) => x.id === 5), holds = l.filter((x) => x.id === 16); check('yaslanan ikilide pes eden çok, duran az kaydırır; saniyede birden sık değil', gives.length >= 2 && gives.length <= 5 && holds.length <= 5 && holds.length >= 2 && Math.min(...gives.map((x) => x.k)) > Math.max(...holds.map((x) => x.k)) * 1.5, `4 saniyede ${gives.length} ve ${holds.length}, güç ${f2(mean(gives.map((x) => x.k)))} / ${f2(mean(holds.map((x) => x.k)))}`); }
}

// ------------------------------------------------------------------ 5. the game around it
head('5. OYUNA BAĞLANTI');
{
  const app = readFileSync(new URL('../src/app.ts', import.meta.url), 'utf8').split(/\r?\n/), line = (s: string) => app.find((l) => l.trimStart().startsWith(s)) ?? '', world = readFileSync(new URL('../src/render/world.ts', import.meta.url), 'utf8');
  check('omuz ve çarpışma tek okumadan geçer, eski genel çim fışkırması yok', ["case 'tackle':", "case 'clash':"].every((k) => line(k).includes('this.meet(meeting(e), pan)') && !/divot|snd\.(thud|grunt)|D\.shake/.test(line(k)))); check('çim çizimden sonra, tekrar ve duraklama dışında yanıtlar', /A\.contacts\(\); if \(dt > 0 && running && !this\.rp && !this\.film && this\.still < 0\) this\.turf\(\);/.test(line('A.contacts();')));
  check('aynı vuruşun tekrarı sesten, sarsıntıdan ve duraklamadan önce elenir', line('private meet(').includes('{ if (!this.bodies.add(c, this.S.now)) return false; const') && ["case 'tackle':", "case 'clash':"].every((k) => line(k).includes('if (this.meet(meeting(e), pan) && ')));
  check('yeni maçta, temizlikte, golde ve santrada bekleyen temas silinir', line('clean() {').includes('this.bodies.clear()') && line('private resume(').includes('this.bodies.clear()') && app[app.findIndex((l) => l.startsWith('  goal(e: Goal) {')) + 1].includes('this.bodies.clear()') && app.slice(app.findIndex((l) => l.startsWith('  fresh(')), app.findIndex((l) => l.startsWith('  size('))).join().includes('this.bodies.clear()')); check('izler sahanın kendi haritasına yazılır', /this\.fx\.mark = .*this\.pitch\.marks\.stamp\(/.test(world));
  const G: any = { people: { had: () => null }, who: (p: Pl) => ({ seat: p.team }) }, k = (s: number, hard = false) => felt({ e: 'tackle', p: man(5), on: man(16), s, hard } as any, G).map((x) => x[2]), [a, b, c, d] = [k(0.22), k(0.36), k(0.6), k(0.8, true)]; check('elde de hafif, omuz ve çarpışma ayrı', [0, 1].every((i) => a[i] < b[i] && b[i] < c[i] && c[i] < d[i]) && a[1] < 0.5 && d[1] === 1, [a, b, c, d].map((x) => x.map(f2).join('/')).join(' < '));
}

// ------------------------------------------------------------------ 6. two real men, nobody else on the pitch
head('6. İKİ GERÇEK ADAM');
interface Duel { c: Contact; /** he is on the grass, he has kept his feet */ lies: boolean; up: boolean }
/** One runs with the ball, the other one goes in once: with his shoulder from beside him, half a step of run-up as in tools/clash.ts, or with his boot from in front, `far` m ahead. The match decides what comes of it, and it is read as app.ts reads it. Empty = he has got nobody */
function duel({ boot = false, seed = 1, ph = 0.3, side = 1, far = 0, poise = 1 }): Duel[] {
  const s = new Sim({ half: 600, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), a = s.ps[7], b = s.ps[18], K = s.clinch, charge = K.charge.bind(K), guide = K.guide.bind(K), tackle = s.tackle.bind(s), v = boot ? 4 : 8, at = boot ? 0 : 6; let n = 0;
  s.phase = 'play'; s.set = null; s.dir = [1, -1]; for (const p of s.ps) { s.resetPl(p); p.off = p !== a && p !== b; } for (const p of [a, b]) Object.assign(p, { power: 1, speed: 1, skill: 0.8, x: -20, z: 0, vx: v, vz: 0, face: Math.PI / 2, think: 9, ph });
  if (boot) Object.assign(b, { x: -20 + far, z: -0.5 * side, vx: 0, face: Math.atan2(0.6 - far, 0.5 * side) }); else b.z = -1.35 * side; s.ctrl = a; s.putBall(a.x + 0.6, a.z); s.gain(a); if (!boot) a.ownT = 1; s.sinceKick = 2; read(s);
  K.charge = () => false; s.tackle = s.slide = () => {}; s.skill = () => false; s.startKick = () => {}; /* nobody does anything else */ K.guide = (dt) => { for (const p of [a, b]) { p.wx = boot && p === b ? 0 : 1; p.wz = 0; p.run = v > 4; p.shuffle = false; } if (n < 6) a.rub.poise = poise; guide(dt); };
  for (; n < 26 /* his boot is still out, his shoulder has landed or never will */; n++) { if (n === at) { if (boot) tackle(b, false); else charge(b, a); } s.events.length = 0; s.step(DT, newInput()); for (const e of s.events) if (e.e === 'tackle' && e.p === b) return [{ c: meeting(e), lies: a.state === 'down' && /^(fall|tumble)/.test(a.clip), up: a.state !== 'down' }]; }
  return [];
}
const alone: Record<string, number> = {};
{
  let seed = 100; const all = (o: Parameters<typeof duel>[0]) => [0.02, 0.14, 0.27, 0.39, 0.52, 0.64, 0.77, 0.89].flatMap((ph) => [1, -1].flatMap((side) => duel({ ...o, ph, side, seed: seed++ }))), shoulders = [1, 0.3].flatMap((poise) => all({ poise })), boots = [0.9, 1.05, 1.2].flatMap((far) => all({ boot: true, far }));
  const count = (l: Duel[]) => { const n: Record<string, number> = {}; for (const { c } of l) { n[c.meet] = (n[c.meet] ?? 0) + 1; alone[c.meet] = (alone[c.meet] ?? 0) + 1; } return Object.entries(n).map(([k, x]) => `${k} ${x}`).join(', ') || 'yok'; }; console.log(`     32 omuz denemesi: ${count(shoulders)} | 48 ayak denemesi: ${count(boots)}`);
  check('gerçek omuz omuzdur, onu yere seren çarpışma', shoulders.length > 0 && shoulders.every((x) => x.c.meet === (x.lies ? 'crash' : 'shoulder'))); check('ayakta kalana değen gerçek ayak dokunuştur', boots.some((x) => x.up) && boots.every((x) => !x.up || x.c.meet === 'nudge'));
}

// ------------------------------------------------------------------ 7. whole matches: the real Actors with real bones, only the shaders and the canvas are left out
head(`7. ${GAMES} MAÇ, GERÇEK GÖVDELERLE`);
const PACK = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(readFileSync(new URL(`../public/assets/${n}.json`, import.meta.url), 'utf8'))]));
W.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(PACK[look.keeper ? 'keeper' : 'player'].bones), u: { uSway: { value: new THREE.Vector3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors } = await import('../src/game/actors.ts'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };
const print = (s: Sim) => { let h = 2166136261; for (const x of [...s.ps.flatMap((p) => [p.x, p.z, p.face, p.t]), s.ball.x, s.ball.y, s.ball.z, s.ball.vx, s.rng.s]) h = Math.imul(h ^ (Math.round(x * 1e6) | 0), 16777619) >>> 0; return h; };
const seen = { min: 0, meets: {} as Record<string, number>, slips: [] as number[], falls: 0, lands: 0, hips: [] as number[], groans: 0, was: 0, marks: 0, busy: 0 };
function match(seed: number, watched: boolean) {
  const s = new Sim({ half: 60, difficulty: 0.76, seed, human: false }, [0.8, 0.8]), I = newInput(), A: any = watched ? new Actors(s, TEAM, TEAM) : null, C = new Contacts(), cam = new THREE.PerspectiveCamera(24, 16 / 9, 0.1, 300), at = new THREE.Vector3(), { s: snd, log } = engine(), blows = new Set<object>(), lab = new Lab('high', (seed % 2) as 0 | 1); cam.position.set(0, 12, 34); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  const joint = (id: number, j: string) => A.joint(A.a[id], A.a[id].view.rig.idx[j], at), D: Drawn = { planted: (id, i) => A.a[id].ft[i].lock, boot: (id, i) => joint(id, i ? 'footR' : 'footL'), hips: (id) => joint(id, 'hips') }; s.wet = seed % 2; s.setPhase('kickoff'); A?.sync(true); clock += 60;
  for (let i = 0; i < 60 * 600 && s.phase !== 'full' && !s.so; i++) {
    A?.prev(); s.step(DT, I); clock += DT; if (watched) for (const e of s.events) if (e.e === 'tackle' || e.e === 'clash') { const c = meeting(e), n = log.length; seen.meets[c.meet] = (seen.meets[c.meet] ?? 0) + 1; seen.was += +(e.s > (e.e === 'clash' ? 0.28 : 0.36)); if (C.add(c, s.now) && c.k >= FEEL[c.meet].groans) snd.grunt(c.meet === 'crash' ? 0.5 + c.k * 0.5 : c.k, 0, c.out.id); seen.groans += log.length - n; }
    s.events.length = 0; const cut = s.phase === 'half' || (s.phase === 'goal' && s.phaseT > 0.6); if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); if (!watched) continue; if (cut) { A.sync(true); C.clear(); }
    A.update(DT, 1, cam, i * DT, 900); (lab.fx as any).wake.near.uBall.value.copy(A.ball); lab.pass(DT); lab.bits.length = 0; seen.min += DT / 60; for (const p of s.ps) if (p.state === 'down' && p.blow && /^(fall|tumble)/.test(p.clip) && p.t >= impact(p.clip) && !blows.has(p.blow)) { blows.add(p.blow); seen.falls++; }
    for (const t of C.step(s, D)) if (t.what === 'slip') { seen.slips.push(Math.min(...[0, 1].map((n) => { const f = D.boot(t.p.id, n); return hyp(f.x - t.x, f.z - t.z) < 1e-6 ? f.y : 9; }))); seen.marks += +t.marks; lab.fx.slip(t.x, t.z, t.dx, t.dz, t.k, t.marks); } else { seen.lands++; if (!t.p.clip.startsWith('tumble')) seen.hips.push(joint(t.p.id, 'hips').y); lab.fx.lands(t.x, t.z, t.vx, t.vz, t.k); }
    if (lab.bits.length) seen.busy++;
  }
  return print(s);
}
{
  const ends = Array.from({ length: GAMES }, (_, g) => [match(8100 + g, true), match(8100 + g, false)]), per = (n: number) => (n / seen.min).toFixed(1); console.log(`     ${seen.min.toFixed(1)} dakika: ${Object.entries(seen.meets).map(([k, n]) => `${k} ${n}`).join(', ')}; dakikada ${per(seen.slips.length)} kayan ayak, ${per(seen.marks)} çizik, ${per(seen.lands)} düşüş, ${per(seen.busy)} efektli kare`);
  check('maç resimden ve sesten habersiz', ends.every(([a, b]) => a === b)); { const n = (k: Meet) => (alone[k] ?? 0) + (seen.meets[k] ?? 0); check('gerçek temaslarda dokunuş da omuz da var', n('nudge') > 0 && n('shoulder') > 0, `ikililer ve maçlar: dokunuş ${n('nudge')}, omuz ${n('shoulder')}`); } check('her düşüş bir kez anlatılır, fazlası yok', seen.lands === seen.falls && seen.falls > 0, `${seen.lands} / ${seen.falls}`); check('o anda gövdesi yerde', seen.hips.every((y) => y < 0.6), `kalça ortanca ${f2(mid(seen.hips))} m, en yüksek ${f2(Math.max(0, ...seen.hips))} m`);
  check('kayan ayak çimde', seen.slips.length > 0 && seen.slips.every((y) => y < 0.3) && mid(seen.slips) < 0.2, `bilek ortanca ${f2(mid(seen.slips))} m, en yüksek ${f2(Math.max(0, ...seen.slips))} m`); check('homurtu eskisinden sık değil', seen.groans <= seen.was, `eskiden ${seen.was}, şimdi ${seen.groans}`); check('her temasta çizik yok', seen.marks < Object.values(seen.meets).reduce((a, x) => a + x, 0), `${seen.marks} çizik`);
}
console.log(`\n${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
