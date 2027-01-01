// node --experimental-transform-types tools/bootmix.ts [matches] - does a boot sound like what it does to the ball? Laid off softly, played hard, shot; against the mix before (WAS), without a browser
// 1. whole matches in the rain, somebody plays S, S, W and shoots, everything through the buttons: how fast these balls really are, what the engine makes of each, and that none is lost or late
// 2. the engine's own nodes, worked out sample by sample: length, bands, peak, the answer of the stands
// 3. a chain of short passes: how much one differs from the next
// The Opus takes cannot be decoded here. In 2 and 3 a made-up thud of the same length stands in for each, the same one before and after: what is measured is what the mix does to it, not how the recording sounds. That takes ears, in the browser
import { hypot, lerp, Rng, smooth } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type KickPlan } from '../src/game/types.ts';

const T0 = Date.now(), DT = 1 / 60, RATE = 48000, GAMES = +(process.argv[2] ?? 8), W: any = globalThis, dice = new Rng(5); Math.random = () => dice.next();
let bad = 0; const check = (name: string, ok: boolean, got = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got && '-> ' + got); }, head = (t: string) => console.log('\n' + t);
const mean = (l: number[]) => l.reduce((s, x) => s + x, 0) / (l.length || 1), at = (l: number[], u: number) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * u))] ?? 0, dB = (x: number) => 20 * Math.log10(x || 1e-9), f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2);

// ------------------------------------------------------------------ as much of Web Audio as a contact needs
let clock = 0;
class Tape { ch: Float32Array[]; sampleRate: number; length: number; constructor(o: { numberOfChannels: number; length: number; sampleRate: number }) { this.sampleRate = o.sampleRate; this.length = o.length; this.ch = Array.from({ length: o.numberOfChannels }, () => new Float32Array(o.length)); } get duration() { return this.length / this.sampleRate; } get numberOfChannels() { return this.ch.length; } getChannelData(i: number) { return this.ch[i]; } }
type Move = { how: 'set' | 'line' | 'curve' | 'towards'; v: number; t: number; k: number };
class Param {
  value: number; moves: Move[] = []; constructor(v: number) { this.value = v; }
  private add(how: Move['how'], v: number, t: number, k = 0) { this.moves.push({ how, v, t, k }); this.moves.sort((a, b) => a.t - b.t); }
  setValueAtTime(v: number, t: number) { this.add('set', v, t); } linearRampToValueAtTime(v: number, t: number) { this.add('line', v, t); } exponentialRampToValueAtTime(v: number, t: number) { this.add('curve', v, t); } setTargetAtTime(v: number, t: number, k: number) { this.add('towards', v, t, k); } cancelScheduledValues(t: number) { this.moves = this.moves.filter((m) => m.t < t); }
  at(t: number) {
    let v = this.value, from = 0, led: Move | null = null; const now = (u: number) => (led ? led.v + (v - led.v) * Math.exp(-(u - led.t) / led.k) : v);
    for (const m of this.moves) { if (m.t > t) { if (m.how === 'line') return lerp(v, m.v, (t - from) / (m.t - from)); if (m.how === 'curve') return v * (m.v / v) ** ((t - from) / (m.t - from)); break; } if (m.how === 'towards') { v = now(m.t); led = m; } else { v = m.v; led = null; } from = m.t; }
    return now(t);
  }
}
class Node {
  made: string; from: Node[] = []; type = ''; gain = new Param(1); pan = new Param(0); frequency = new Param(350); Q = new Param(1); detune = new Param(0); playbackRate = new Param(1); threshold = new Param(0); ratio = new Param(1); attack = new Param(0); release = new Param(0); buffer: Tape | null = null; curve: unknown = null; loop = false; normalize = true; channelCount = 2; channelCountMode = 'max'; on = 1e9; off = 1e9; skip = 0;
  constructor(made: string) { this.made = made; } connect(n: Node) { n.from.push(this); return n; } disconnect() {} start(t = 0, skip = 0) { this.on = t; this.skip = skip; } stop(t = 0) { this.off = t; }
}
const ctx = { sampleRate: RATE, state: 'running', destination: new Node('end'), get currentTime() { return clock; }, resume: async () => {}, suspend: async () => {}, ...Object.fromEntries(['Gain', 'StereoPanner', 'BiquadFilter', 'BufferSource', 'Oscillator', 'Convolver', 'DynamicsCompressor', 'WaveShaper'].map((k) => ['create' + k, () => new Node(k)])) };
W.setTimeout = () => 0; Object.assign(W, { location: { search: '?voice=off' }, localStorage: { getItem: () => null, setItem: () => {} }, document: { hidden: false, addEventListener: () => {} }, AudioBuffer: Tape, AudioContext: class { constructor() { return ctx; } } });
const { blow, Sound, strike } = await import('../src/audio/audio.ts'); type Blow = ReturnType<typeof blow>;

/** a filter as the specification of Web Audio has it: b0 b1 b2 a1 a2 */
function shape(n: Node, t: number) {
  const w = 2 * Math.PI * Math.min(0.499, n.frequency.at(t) / RATE), c = Math.cos(w), s = Math.sin(w), q = n.Q.at(t); let b: number[], a: number[];
  if (n.type === 'lowshelf') { const A = 10 ** (n.gain.at(t) / 40), k = s * Math.SQRT2 * Math.sqrt(A); b = [A * (A + 1 - (A - 1) * c + k), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - k)]; a = [A + 1 + (A - 1) * c + k, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - k]; }
  else if (n.type === 'bandpass') { const k = s / (2 * q); b = [k, 0, -k]; a = [1 + k, -2 * c, 1 - k]; }
  else if (n.type === 'lowpass') { const k = s / (2 * 10 ** (q / 20)); b = [(1 - c) / 2, 1 - c, (1 - c) / 2]; a = [1 + k, -2 * c, 1 - k]; }
  else throw new Error('filter ' + n.type); return [b[0] / a[0], b[1] / a[0], b[2] / a[0], a[1] / a[0], a[2] / a[0]];
}
/** what comes out of a node from second t0 on. The long echo of the ground is left out: it is the same as before */
function render(n: Node, t0: number, len: number, seen = new Map<Node, Float32Array[]>()): Float32Array[] {
  const known = seen.get(n); if (known) return known; const ins = n.from.map((x) => render(x, t0, len, seen)).filter((x) => x.length), count = n.channelCountMode === 'explicit' ? n.channelCount : Math.max(0, ...ins.map((x) => x.length)), sum = Array.from({ length: count }, (_, c) => { const o = new Float32Array(len); for (const x of ins) { const y = x[c] ?? x[0]; for (let i = 0; i < len; i++) o[i] += y[i]; } return o; }), when = (i: number) => t0 + i / RATE; let out = sum;
  if (n.made === 'Gain') { if (n.gain.moves.length) for (let i = 0; i < len; i++) { if (!out.some((x) => x[i])) continue; const g = n.gain.at(when(i)); for (const x of out) x[i] *= g; } else for (const x of out) for (let i = 0; i < len; i++) x[i] *= n.gain.value; }
  else if (n.made === 'StereoPanner') { if (n.pan.value) throw new Error('only from the middle'); out = sum.length === 1 ? [0, 1].map(() => sum[0].map((x) => x * Math.SQRT1_2)) : sum; }
  else if (n.made === 'BiquadFilter') out = sum.map((x) => { const y = new Float32Array(len); let k = shape(n, t0), x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < len; i++) { if (i % 32 === 0 && n.frequency.moves.length) k = shape(n, when(i)); const v = k[0] * x[i] + k[1] * x1 + k[2] * x2 - k[3] * y1 - k[4] * y2; x2 = x1; x1 = x[i]; y2 = y1; y[i] = y1 = v; } return y; });
  else if (n.made === 'BufferSource') { const b = n.buffer; out = !b || n.on > when(len) ? [] : b.ch.map((d) => { const o = new Float32Array(len), r = n.playbackRate.value; for (let i = Math.max(0, Math.ceil((n.on - t0) * RATE)); i < len && when(i) < n.off; i++) { let u = (n.skip + (when(i) - n.on) * r) * RATE; if (n.loop) u %= d.length - 1; else if (u >= d.length - 1) break; const j = Math.floor(u); o[i] = lerp(d[j], d[j + 1], u - j); } return o; }); }
  else if (n.made === 'Oscillator') { const o = new Float32Array(len); let ph = 0; for (let i = Math.max(0, Math.ceil((n.on - t0) * RATE)); i < len && when(i) < n.off; i++) { o[i] = Math.sin(2 * Math.PI * ph); ph += n.frequency.at(when(i)) / RATE; } if (n.type !== 'sine') throw new Error('wave ' + n.type); out = [o]; }
  else if (n.made === 'Convolver') out = n.normalize || !sum.length ? [] : n.buffer!.ch.map((h, c) => { const x = sum[c] ?? sum[0], o = new Float32Array(len); for (let j = 0; j < h.length && j < len; j++) if (h[j]) for (let i = j; i < len; i++) o[i] += h[j] * x[i - j]; return o; });
  seen.set(n, out); return out;
}

// ------------------------------------------------------------------ the engine, and a thud in place of every recording
/** like a boot on a ball: a few low tones that die away, a little noise in front. No take like the other */
const thud = (sec: number, low: number, long: number, hiss: number) => { const b = new Tape({ numberOfChannels: 1, length: Math.floor(sec * RATE), sampleRate: RATE }), d = b.ch[0], own = dice.range(0.94, 1.06); let top = 0; for (let i = 0; i < d.length; i++) { const t = i / RATE, tone = (f: number, g: number, k: number) => g * Math.sin(2 * Math.PI * low * f * own * t) * Math.exp(-t / (long * k)); d[i] = (tone(1, 0.8, 1) + tone(1.63, 0.45, 0.7) + tone(2.8, 0.22, 0.45) + hiss * dice.range(-1, 1) * Math.exp(-t / 0.006)) * Math.min(1, t / 0.001, (sec - t) / 0.01); top = Math.max(top, Math.abs(d[i])); } d.forEach((x, i) => (d[i] = x / top * 0.9)); return b; };
const s = new Sound() as any, log: { kind: string; t: number; g: number }[] = []; s.basics(RATE); s.prep = Promise.resolve();
s.attach(Object.fromEntries(([['touch', 8, 0.067, 170, 0.012, 0.2], ['pass', 8, 0.132, 118, 0.028, 0.25], ['long', 5, 0.342, 100, 0.04, 0.3], ['shot', 4, 0.501, 92, 0.05, 0.4], ['header', 4, 0.121, 150, 0.02, 0.1], ['storm', 3, 0.702, 60, 0.1, 0.3], ['bounce', 7, 0.202, 120, 0.03, 0.1], ['hit', 9, 0.322, 90, 0.05, 0.1]] as const).map(([k, n, sec, low, long, hiss]) => [k, Array.from({ length: n }, () => ({ b: thud(sec, low, long, hiss), a: 0, z: sec, t: '' }))])));
void s.start(); s.startSong('none'); s.onPlay = (kind: string, _i: number, t: number, _d: number, g: number) => log.push({ kind, t, g });

type How = Pick<KickPlan, 'part' | 'heel'> | null | undefined;
/** The mix before, for comparison only: its contacts and what the inside of the boot made of them */
const WAS = (kind: string, v: number, how?: How): Blow => {
  const pass = kind === 'pass' || kind === 'through', b = pass ? blow(['pass', [0.36, 0.7], [1.03, 0.97], [4200, 9000], [0.04, 0.1], [0.1, 0.4], [0, 0.15]], smooth(6, 26, v)) : blow(['shot', [0.6, 1.1], [1.05, 0.95], [5000, 16000], [0.1, 0.26], [0.3, 1], [0.25, 1]], smooth(18, 42, v));
  if (how?.heel) return { ...b, g: b.g * 0.72, rate: b.rate * 1.15, cut: b.cut * 0.55, slap: b.slap * 0.2, thump: 0 }; if (how?.part === 'outside') return { ...b, g: b.g * 0.9, rate: b.rate * 1.1, slap: b.slap * 1.3, thump: b.thump * 0.35 };
  return how?.part === 'inside' ? { ...b, g: b.g * 0.95, rate: b.rate * 0.95, cut: b.cut * 0.7, slap: b.slap * 0.45, thump: b.thump * 0.6 } : b;
};

// ------------------------------------------------------------------ 1. whole matches
head(`1. ${GAMES} MAÇ, YAĞMUR, S > S > W VE ŞUT  (yalnız tuşlarla)`);
interface Hit { v: number; kind: string; how: How; mine: boolean; g: number }
const hits: Hit[] = []; let lost = 0, late = 0, chains = 0, gaps = 0, more = 0, most = 0;
{
  const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; }, gap = s.gap.bind(s); s.gap = (...a: number[]) => { gaps++; gap(...a); }; const trim = () => { for (const n of [s.sfx, s.rev, s.bowl]) n.from.length = 0; s.give.gain.moves.length = 0; };
  for (let g = 0; g < GAMES; g++) {
    const S = new Sim({ half: 110, difficulty: 0.62, seed: 7100 + g, human: true }, [0.8, 0.8]), I = newInput(), R = new Rng(40 + g); S.wet = 1; S.setPhase('kickoff'); let key: BtnName | '' = '', left = 0, wait = 20, turn = 0, pace = 0; const row: string[] = [];
    for (let i = 0; i < 60 * 400 && S.phase !== 'full'; i++) {
      const p = S.ctrl, b = S.ball, own = b.owner === p || (S.set?.taker === p && S.set.ready), gx = S.goalX(0); wait--; if (--left < 0) key = '';
      if (!key && wait < 0 && own) { if (hypot(gx - p.x, p.z) < 24) { key = 'shoot'; left = R.int(10, 34); } else { key = (['pass', 'pass', 'through'] as const)[turn++ % 3]; left = key === 'pass' && R.chance(0.7) ? R.int(3, 8) : R.int(8, 33); } wait = left + R.int(10, 40); }
      const x = own ? gx - p.x : b.x - p.x, z = own ? -p.z * 0.3 : b.z - p.z, l = hypot(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = !own; for (const k of BTNS) hold(I, k, key === k);
      S.step(DT, I); clock += DT;
      for (const e of S.events.splice(0)) {      // the contacts next to a kick as events() in app.ts tells them
        if (e.e === 'touch') s.touch(0, Math.min(1, e.v / 26)); else if (e.e === 'trap') s.touch(0, Math.min(1, Math.max(0.3, pace * 0.045))); else if (e.e === 'bounce') s.bounce(e.v, 0); else if (e.e === 'tackle') s.thud(e.hard ? 0.7 + e.s * 0.3 : 0.15 + e.s, 0, 'legs'); if (e.e !== 'kick') continue;
        const n = log.length, how = e.p.kick; gaps = 0; s.kick(0.5, e.hot, 0, e.kind, e.v, how); const h = log[n]; if (!h) lost++; else if (h.t !== clock) late++; most = Math.max(most, s.room.loud(clock)); if (!e.p.team) { row.push(e.kind); if (row.slice(-3).join() === 'pass,pass,through') chains++; }
        if (!h || !['pass', 'through', 'shot'].includes(e.kind)) continue; if (gaps && WAS(e.kind, e.v!, how).g <= 0.85) more++; hits.push({ v: e.v!, kind: e.kind, how: how && { part: how.part, heel: how.heel }, mine: !e.p.team, g: h.g });
      }
      trim(); pace = S.ball.owner ? 0 : hypot(S.ball.vx, S.ball.vy, S.ball.vz); if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    }
  }
}
const isPass = (h: Hit) => h.kind !== 'shot', GROUPS: [string, Hit[]][] = [['kısa pas, 14 m/s altı', hits.filter((h) => isPass(h) && h.v < 14)], ['orta pas', hits.filter((h) => isPass(h) && h.v >= 14 && h.v < 20)], ['sert pas ve ara pası, 20 üstü', hits.filter((h) => isPass(h) && h.v >= 20)], ['orta şut, 28 altı', hits.filter((h) => !isPass(h) && h.v < 28)], ['dolu şut, 32 üstü', hits.filter((h) => !isPass(h) && h.v >= 32)]];
for (const [name, l] of GROUPS) { const was = l.map((h) => WAS(h.kind, h.v, h.how)), now = l.map((h) => strike(h.kind, h.v, h.how)), row = (q: Blow[], k: 'g' | 'slap' | 'thump') => f2(at(q.map((b) => b[k]), 0.5)); console.log(`     ${name.padEnd(30)} ${String(l.length).padStart(4)} vuruş, ${f1(at(l.map((h) => h.v), 0.5))} m/s   seviye ${row(was, 'g')} > ${row(now, 'g')}   deri ${row(was, 'slap')} > ${row(now, 'slap')}   gövde ${row(was, 'thump')} > ${row(now, 'thump')}   kuruluk ${f2(at(now.map((b) => b.boot?.dry ?? 0), 0.5))}`); }
check('S > S > W zincirleri gerçekten oynandı, her öbekte vuruş var', chains >= 20 && GROUPS.every(([, l]) => l.length > 4), `${chains} zincir`); check('her vuruşun sesi var, topun ayaktan çıktığı adımda', !lost && !late, `${lost} eksik, ${late} geç, ${log.length} ses`); check('tribün pas ve şutta eskisinden sık geri çekilmiyor, yığılma yok', !more && most <= 1.45, `${more} fazla, en çok ${f2(most)}`);
check('şutun kayıt seviyesi değişmedi', hits.every((h) => isPass(h) || strike(h.kind, h.v, h.how).g === WAS(h.kind, h.v, h.how).g));
const span = (f: (h: Hit) => Blow) => { const l = hits.filter((h) => isPass(h) && h.mine).map((h) => f(h).g); return dB(at(l, 0.9) / at(l, 0.1)); }, spans = [span((h) => WAS(h.kind, h.v, h.how)), span((h) => strike(h.kind, h.v, h.how))]; check('oyuncunun pasları artık aynı düzeyde değil', spans[1] > spans[0] + 1, `%10 ile %90 arası ${f1(spans[0])} > ${f1(spans[1])} dB, kaydın kısılması hariç`);

// ------------------------------------------------------------------ 2. sample by sample
head('2. TINI  (aynı yapay gövde, önce > şimdi)');
const LEN = 1 << 14, BANDS = [40, 80, 125, 180, 250, 350, 500, 700, 1000, 1400, 2000, 2800, 4000, 5600, 8000];
/** power of a stretch of sound between two frequencies, for every pair of `edge` */
function bands(x: Float32Array[], edge: number[], from = 0, to = LEN) {
  const out = edge.slice(1).map(() => 0); for (const c of x) {
    const re = new Float64Array(LEN), im = new Float64Array(LEN); for (let i = from; i < to; i++) re[i] = c[i] * Math.min(1, (to - i) / 240);
    for (let i = 1, j = 0; i < LEN; i++) { let b = LEN >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) [re[i], re[j]] = [re[j], re[i]]; }
    for (let n = 2; n <= LEN; n <<= 1) for (let k = 0; k < n / 2; k++) { const a = (-2 * Math.PI * k) / n, wr = Math.cos(a), wi = Math.sin(a); for (let i = k; i < LEN; i += n) { const j = i + n / 2, r = re[j] * wr - im[j] * wi, m = re[j] * wi + im[j] * wr; re[j] = re[i] - r; im[j] = im[i] - m; re[i] += r; im[i] += m; } }
    for (let i = 1; i < LEN / 2; i++) { const f = (i * RATE) / LEN, b = edge.findIndex((e, n) => f >= e && f < edge[n + 1]); if (b >= 0) out[b] += re[i] ** 2 + im[i] ** 2; }
  }
  return out;
}
/** one contact alone, as it leaves for the loudspeakers: straight, and what the stands send back */
const play = (b: Blow) => { clock += 1; for (const n of [s.sfx, s.bowl]) n.from.length = 0; s.contact(b, 0); const seen = new Map<Node, Float32Array[]>(); return { x: render(s.sfx, clock, LEN, seen), back: () => render(s.echo, clock, LEN, seen) }; };
const energy = (x: Float32Array[]) => x.reduce((q, c) => q + c.reduce((a, v) => a + v * v, 0), 0), peak = (x: Float32Array[]) => Math.max(...x.map((c) => c.reduce((a, v) => Math.max(a, Math.abs(v)), 0)));
/** ms until all but 5 % of it is over */
const over = (x: Float32Array[]) => { const all = energy(x) * 0.95; let a = 0; for (let i = 0; i < LEN; i++) { for (const c of x) a += c[i] ** 2; if (a >= all) return (i / RATE) * 1000; } return 0; };
/** dB by which the compressor at the end (threshold -12 dB, 3:1, 4 ms, 200 ms) would turn everything down for it, the stands as well. Without its soft knee */
const press = (x: Float32Array[]) => { const [up, down] = [0.004, 0.2].map((k) => 1 - Math.exp(-1 / (k * RATE))); let e = 0, top = 0; for (let i = 0; i < LEN; i++) { const v = Math.max(...x.map((c) => Math.abs(c[i]))) * 1.05; e += (v - e) * (v > e ? up : down); top = Math.max(top, e); } return Math.max(0, dB(top) + 12) * (2 / 3); };
/** the means of 24 of a kind: how long, power of the first 50 ms in three bands, highest sample, share of the stands (of the first three), power of all */
const measure = (b: Blow) => {
  const l = Array.from({ length: 24 }, (_, i) => { const { x, back } = play(b), [low, , body, , edge] = bands(x, [30, 125, 250, 1000, 2000, 6000], 0, Math.floor(0.05 * RATE)), all = energy(x); return { long: over(x), low, body, edge, peak: peak(x), press: press(x), back: i < 3 ? energy(back()) / all : 0, all }; }), m = (k: keyof (typeof l)[0]) => mean(l.map((q) => q[k]));
  return { long: m('long'), low: m('low'), body: m('body'), edge: m('edge'), peak: m('peak'), press: m('press'), back: m('back') * 8, all: m('all') };
};
const CASES: [string, string, number, How][] = [['kısa pas 12.5 m/s', 'pass', 12.5, { part: 'inside' }], ['sert pas 23 m/s', 'pass', 23, { part: 'inside' }], ['uzun ara pası 23 m/s', 'through', 23, { part: 'inside' }], ['orta şut 24 m/s, iç', 'shot', 24, { part: 'inside' }], ['dolu şut 35 m/s, üst', 'shot', 35, { part: 'laces' }]];
const M = CASES.map(([name, kind, v, how]) => { const was = measure(WAS(kind, v, how)), now = measure(strike(kind, v, how)), p = (k: 'low' | 'body' | 'edge' | 'all') => 10 * Math.log10(now[k] / was[k]), sign = (x: number) => (x >= 0 ? '+' : '') + f1(x); console.log(`     ${name.padEnd(22)} süre ${f1(was.long)} > ${f1(now.long)} ms   125 Hz altı ${sign(p('low'))} dB   250-1000 ${sign(p('body'))}   2-6 kHz ${sign(p('edge'))}   toplam ${sign(p('all'))}   tepe ${f2(was.peak)} > ${f2(now.peak)}, kompresör ${f1(was.press)} > ${f1(now.press)} dB   stat yansıması ${now.back ? f1(10 * Math.log10(now.back)) + ' dB' : 'yok'}`); return { was, now, low: p('low'), body: p('body'), edge: p('edge'), all: p('all') }; }), [soft, hard, through, half, full] = M;
check('kısa pas kuru, kısa ve hafif: gövdesi çekilmiş, yansıması yok', soft.now.long < soft.was.long * 0.8 && soft.low < -5 && soft.now.back < 0.003); check('sert pas, ara pası ve dolu şut daha net başlıyor, küçük hoparlörün çaldığı gövdeyle', [hard, through, full].every((m) => m.edge > 2 && m.body > 0.5), [hard, through, full].map((m) => `${f1(m.edge)} / ${f1(m.body)}`).join(', ') + ' dB'); check('ağırlık bastan gelmiyor', M.every((m) => m.low < 1), M.map((m) => f1(m.low)).join(', ') + ' dB'); check('toplam ve en yüksek tepe yükselmiyor, tribün eskisi kadar bastırılıyor', M.every((m) => m.all < 1 && m.now.press < m.was.press + 0.5) && full.now.peak < full.was.peak * 1.03 && [soft, hard, through, half].every((m) => m.now.peak < full.was.peak * 0.75), M.map((m) => `${f1(m.now.press - m.was.press)}`).join(', ') + ' dB fark');
check('stat yansıması kısa ve arkada: yalnız sert vuruşta', [hard, through, full].every((m) => m.now.back > 10 ** -2.8 && m.now.back < 10 ** -1.2)); { type Heard = ReturnType<typeof measure>; const step = (a: Heard, b: Heard) => 10 * Math.log10(b.all / a.all); check('kısa pas ile orta şut, orta şut ile dolu şut arası açık', step(soft.now, half.now) > step(soft.was, half.was) + 1 && step(half.now, full.now) > 2, `kısa pas > orta şut ${f1(step(soft.was, half.was))} > ${f1(step(soft.now, half.now))} dB, orta > dolu ${f1(step(half.now, full.now))} dB`); }

// ------------------------------------------------------------------ 3. a chain
head('3. ART ARDA 40 KISA PAS');
{
  /** mean difference of the bands, dB, each sound at its own loudness: only the colour counts */
  const chain = (b: Blow) => { const l = Array.from({ length: 40 }, () => { const q = bands(play(b).x, BANDS), all = q.reduce((a, x) => a + x, 0); return q.map((x) => 10 * Math.log10(x / all)); }); return l.slice(1).map((q, i) => mean(q.map((x, k) => Math.abs(x - l[i][k])))); };
  const [was, now] = [chain(WAS('pass', 12.5, { part: 'inside' })), chain(strike('pass', 12.5, { part: 'inside' }))]; check('her pas bir öncekinden daha farklı tınlıyor', mean(now) > mean(was) * 1.2 && at(now, 0.1) > at(was, 0.1), `ortalama ${f2(mean(was))} > ${f2(mean(now))} dB, en benzer onda bir ${f2(at(was, 0.1))} > ${f2(at(now, 0.1))} dB`);
}
console.log(`\n${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
