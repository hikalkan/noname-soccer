// node --experimental-transform-types tools/postsound.ts - post and bar: a hard knock of metal, no whistle and no bell. The real engine on an audio context made of cardboard, a second, without a browser
// What the nodes do to a recording is worked out from their settings, for the pitches that art/cache/qa/direkler.log has found in sound.bin (TAKES). How it sounds takes ears, in the browser
import { readFileSync } from 'node:fs';

const dB = (x: number) => 20 * Math.log10(Math.max(x, 1e-9)), f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2); let bad = 0; const check = (name: string, ok: boolean, got = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got && '-> ' + got); };
Math.random = () => 0.5;      // the small dice of the engine lie in the middle
/** of every recording: the strongest of its blow, dB, and the strongest of its ring at 73 to 140 ms, Hz and dB. From the log: to be measured again when sound.bin is made anew */
const TAKES = [{ blow: -17.9, ring: [[3857, -22.8], [3059, -23.6], [3150, -26.5]] }, { blow: -9.3, ring: [[1201, -19.4], [2427, -26.8], [1330, -31.2]] }, { blow: -17, ring: [[991, -26.5], [1917, -35.2], [1443, -36.3]] }];

// ------------------------------------------------------------------ an audio context made of cardboard
let clock = 1, made: Node[] = [];
class Param {
  base: number; list: { t: number; v: number; k: number }[] = []; constructor(v: number) { this.base = v; } get value() { return this.at(clock); } set value(v: number) { this.base = v; }
  at(t: number) { let x = this.base, on: { t: number; v: number; k: number } | null = null; const to = (u: number) => { if (on) x = on.k ? on.v + (x - on.v) * Math.exp(-(u - on.t) / on.k) : on.v; }; for (const e of this.list) { if (e.t > t) break; to(e.t); on = e; } to(t); return x; }
  setTargetAtTime(v: number, t: number, k: number) { this.list = [...this.list, { t, v, k }].sort((a, b) => a.t - b.t); } setValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } linearRampToValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } exponentialRampToValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } cancelScheduledValues(t: number) { this.list = this.list.filter((e) => e.t < t); }
}
class Node {
  made: string; to: Node[] = []; type = ''; gain = new Param(1); pan = new Param(0); frequency = new Param(350); Q = new Param(1); detune = new Param(0); playbackRate = new Param(1); threshold = new Param(0); ratio = new Param(1); attack = new Param(0); release = new Param(0); buffer: any = null; loop = false; from = -1;
  constructor(made: string) { this.made = made; } connect(n: Node) { this.to.push(n); return n; } disconnect() {} start(t = 0) { this.from = t; } stop() {}
  /** how much of a tone of f Hz it lets through at second t, filters as the specification of Web Audio has them */
  lets(f: number, t: number) {
    if (this.made === 'Gain') return this.gain.at(t); if (this.made !== 'BiquadFilter') return 1; const w = (2 * Math.PI * this.frequency.at(t)) / 48000, u = (2 * Math.PI * f) / 48000, c = Math.cos(w), q = this.Q.at(t); let b: number[], a: number[];
    if (this.type === 'lowpass') { const k = Math.sin(w) / (2 * 10 ** (q / 20)); b = [(1 - c) / 2, 1 - c, (1 - c) / 2]; a = [1 + k, -2 * c, 1 - k]; } else if (this.type === 'peaking') { const A = 10 ** (this.gain.at(t) / 40), k = Math.sin(w) / (2 * q); b = [1 + k * A, -2 * c, 1 - k * A]; a = [1 + k / A, -2 * c, 1 - k / A]; } else throw new Error('filter ' + this.type);
    const size = (p: number[]) => Math.hypot(p[0] + p[1] * Math.cos(u) + p[2] * Math.cos(2 * u), p[1] * Math.sin(u) + p[2] * Math.sin(2 * u)); return size(b) / size(a);
  }
}
const make = (k: string) => () => { const n = new Node(k); made.push(n); return n; }, ctx = { sampleRate: 48000, state: 'running', destination: new Node('end'), get currentTime() { return clock; }, resume: async () => {}, suspend: async () => {}, ...Object.fromEntries(['Gain', 'StereoPanner', 'BiquadFilter', 'BufferSource', 'Oscillator', 'Convolver', 'DynamicsCompressor', 'WaveShaper'].map((k) => ['create' + k, make(k)])) };
(globalThis as any).setTimeout = () => 0; Object.assign(globalThis, { location: { search: '?voice=off' }, localStorage: { getItem: () => null, setItem: () => {} }, document: { hidden: false, addEventListener: () => {} }, AudioContext: class { constructor() { return ctx; } } });
const { Sound } = await import('../src/audio/audio.ts'), INDEX = JSON.parse(readFileSync(new URL('../public/assets/sound.json', import.meta.url), 'utf8')) as Record<string, { d: number }[]>;
const engine = (recorded: boolean) => { const s = new Sound() as any; s.ir = { sampleRate: 48000 }; s.prep = Promise.resolve(); if (recorded) s.attach({ post: INDEX.post.map((e) => ({ b: { duration: e.d, kind: 'post' }, a: 0, z: e.d, t: '' })) }); void s.start(); s.startSong('none'); return s; };
/** all a source goes through up to the level of the pitch */
const path = (s: any, src: Node) => { const way: Node[] = []; for (let n = src.to[0]; n !== s.sfx; n = n.to[0]) way.push(n); return way; };

/** one contact: which recording, how fast and how loud; `lets(f, u)` = what the mix makes of a tone of f Hz at second u, both as they are in the recording; the loudness of leather and weight on top of it; what gets to the loudspeakers */
const s = engine(true), hit = (v: number, bar = false) => {
  clock += 3; made = []; let take = -1; s.onPlay = (_: string, i: number) => { take = i; }; s.post(0, v, bar); const now = clock, src = made.find((n) => n.buffer?.kind === 'post')!, rate = src.playbackRate.value, way = path(s, src), lets = (f: number, u: number) => way.reduce((g, n) => g * n.lets(f * rate, now + u / rate), 1), tops = made.filter((n) => n.made === 'Oscillator' || (n.made === 'BufferSource' && n !== src)).map((n) => Math.max(...path(s, n)[n.made === 'Oscillator' ? 0 : 1].gain.list.map((e) => e.v)));
  return { take, late: src.from - now, rate, g: src.to[0].gain.value, lets, top: tops.reduce((a, x) => a + x, 0), out: lets(130, 0) * s.sfx.gain.at(now) * s.master.gain.at(now), /** the same again? */ print: [rate, ...[130, 991, 1207, 3060].flatMap((f) => [0, 0.05, 0.107, 0.2].map((u) => lets(f, u).toFixed(6)))].join() };
};

for (const [name, bar] of [['direk', false], ['üst direk', true]] as const) {
  console.log(`\n${name.toUpperCase()}`); const h = hit(34, bar), soft = hit(9, bar), off = (f: number, u: number) => dB(h.lets(f, u) / h.lets(f, 0)), knock = [130, 450, 991, 1207, 3060].flatMap((f) => [0.01, 0.02, 0.03].map((u) => off(f, u)));
  check('ilk vuruş hemen ve olduğu gibi', h.late === 0 && knock.every((x) => Math.abs(x) < 0.5), `en çok ${f1(Math.max(...knock.map(Math.abs)))} dB`);
  const high = [1207, 3060, 3859].map((f) => [off(f, 0.05), off(f, 0.107)]); check('ötenler vuruşun hemen arkasında iniyor', high.every(([a, b]) => a < -8 && b < -14), high.map((l) => l.map(f1).join(' > ')).join(' | ') + ' dB'); check('ötmeyen metal kalıyor', off(991, 0.107) > -6, `${f1(off(991, 0.107))} dB`);
  const rings = TAKES.map(({ blow, ring }) => Math.max(...ring.map(([f, a]) => a + off(f, 0.107))) - blow); check('ölçülen kayıtlarda çınlama vuruşun altında, düdük gibi ötenlerde çok altında', rings[0] < -18 && rings[1] < -18 && rings[2] < -6 && rings[2] > -16, rings.map(f1).join(' / ') + ' dB'); check('kayıttaki sonraki sekmeler duyulmuyor', [130, 450, 991, 3060].every((f) => off(f, 0.22) < -30 && off(f, 0.4) < -60), `0.22 s: ${f1(off(991, 0.22))} dB`);
  check('sert top daha gür, derisi ve ağırlığı da', h.g > soft.g * 1.8 && h.top > soft.top * 1.8, `${f2(soft.g)} > ${f2(h.g)}, üstüne ${f2(soft.top)} > ${f2(h.top)}`); const all = Array.from({ length: 9 }, () => hit(34, bar)); check('hangi kayıt gelirse gelsin aynı yol', new Set(all.map((x) => x.take)).size === INDEX.post.length && new Set(all.map((x) => x.print)).size === 1, all.map((x) => x.take).join(' '));
}

console.log('\nİKİSİ VE GERİSİ');
{
  const [p, b] = [hit(30), hit(30, true)], left = (h: typeof p) => dB(h.lets(991, 0.14) / h.lets(991, 0)); check('üst direk biraz daha kalın ve uzun, aynı gürlükte', b.rate < p.rate * 0.94 && b.rate > p.rate * 0.84 && left(b) > left(p) + 3 && p.g === b.g, `x${f2(p.rate)} / x${f2(b.rate)}, 0.14 s: ${f1(left(p))} / ${f1(left(b))} dB`);
  s.setMuted(true); const mute = hit(34).out; s.setMuted(false); s.setLevel('sfx', 0); const none = hit(34).out; s.setLevel('sfx', 1); const back = hit(34).out; check('M ve saha seviyesi geçerli', mute < 1e-6 && none < 1e-6 && back > 0.5, `${f2(mute)} / ${f2(none)} / ${f2(back)}`);
  const spare = engine(false); clock += 3; made = []; spare.post(0, 34); const tones = made.filter((n) => n.made === 'Oscillator' && n.frequency.at(clock) > 200), at = (u: number) => tones.map((n) => path(spare, n).reduce((g, x) => g * x.lets(n.frequency.at(clock), clock + u), 1)); check('kayıt yoksa yedeği de çan gibi çalmıyor', tones.length > 0 && Math.max(...at(0.01)) > 0.1 && Math.max(...at(0.3)) < 0.002, `${f2(Math.max(...at(0.01)))} > ${at(0.3).reduce((a, x) => Math.max(a, x), 0).toFixed(4)}`);
}
console.log(`\n${bad ? bad + ' HATA' : 'hepsi doğru'}`); process.exitCode = bad ? 1 : 0;
