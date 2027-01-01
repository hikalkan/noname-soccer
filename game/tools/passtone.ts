// node --experimental-transform-types tools/passtone.ts [blocks of 8 matches] - does one pass sound like the next? Loudness of passes and dribbling over many seeds, against the mix before, without a browser
// 1. whole matches through the buttons, played as in bootmix.ts: its own seeds first, then others. Every block of 8 has to hold by itself, so that no single seed decides
// 2. two passes in a row: how far they are apart
// 3. what the boot, a first touch and a ball that is gone already make of the same pace, and that a shot is what it was
// All levels are what the engine asks for, before the small dice of every take. How it sounds takes ears, in the browser
import { hypot, lerp, Rng, smooth } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type KickKind, type KickPlan } from '../src/game/types.ts';

const T0 = Date.now(), DT = 1 / 60, BLOCKS = +(process.argv[2] ?? 5), EACH = 8, W: any = globalThis, dice = new Rng(5); Math.random = () => dice.next();
let bad = 0; const check = (name: string, ok: boolean, got = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got && '-> ' + got); }, head = (t: string) => console.log('\n' + t);
const mean = (l: number[]) => l.reduce((s, x) => s + x, 0) / (l.length || 1), at = (l: number[], u: number) => [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(l.length * u))] ?? 0, dB = (x: number) => 20 * Math.log10(x || 1e-9), f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2), span = (l: number[]) => dB(at(l, 0.9) / at(l, 0.1));

// ------------------------------------------------------------------ the engine on an audio context made of cardboard
let clock = 0; const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
const node = () => ({ gain: param(), pan: param(), frequency: param(), Q: param(), playbackRate: param(), threshold: param(), ratio: param(), attack: param(), release: param(), connect: (n: unknown) => n, disconnect() {}, start() {}, stop() {} });
const ctx = { sampleRate: 48000, state: 'running', destination: node(), get currentTime() { return clock; }, resume: async () => {}, suspend: async () => {}, ...Object.fromEntries(['Gain', 'StereoPanner', 'BiquadFilter', 'BufferSource', 'Oscillator', 'Convolver', 'DynamicsCompressor', 'WaveShaper'].map((k) => ['create' + k, node])) };
W.setTimeout = () => 0; Object.assign(W, { location: { search: '?voice=off' }, localStorage: { getItem: () => null, setItem: () => {} }, document: { hidden: false, addEventListener: () => {} }, AudioContext: class { constructor() { return ctx; } } });
const { blow, Sound, strike } = await import('../src/audio/audio.ts'), blowOf = (c: Parameters<typeof blow>[0]) => (k: number) => blow(c, k);
const s = new Sound() as any, log: { kind: string; g: number }[] = []; s.ir = { sampleRate: 48000 }; s.prep = Promise.resolve(); s.attach(Object.fromEntries(['touch', 'pass', 'long', 'shot', 'header', 'storm', 'bounce', 'hit'].map((k) => [k, Array.from({ length: 8 }, () => ({ b: { duration: 0.2 }, a: 0, z: 9, t: '' }))])));
void s.start(); s.startSong('none'); s.onPlay = (kind: string, _i: number, _t: number, _d: number, g: number) => log.push({ kind, g });

type How = Pick<KickPlan, 'part' | 'heel' | 'first' | 'cx'>;
/** The mix before this one, and the one before that, which bootmix.ts measures against. For comparison only: how loud they had a pass, and a ball on the run */
const SHARE = (how: How) => (how.heel ? 0.72 : { inside: 0.95, laces: 1, outside: 0.9 }[how.part ?? 'laces']);
const WAS = (kind: string, v: number, how: How) => (kind === 'through' ? lerp(0.36, 0.72, smooth(9, 24, v)) : lerp(0.34, 0.72, smooth(9, 25, v))) * SHARE(how), FIRST = (v: number, how: How) => lerp(0.36, 0.7, smooth(6, 26, v)) * SHARE(how), RAN = (v: number) => lerp(0.1, 0.46, Math.min(1, v / 26));

// ------------------------------------------------------------------ 1. whole matches
interface Pass { t: number; v: number; kind: string; how: How; mine: boolean; block: number }
const passes: Pass[] = [], runs: { v: number; g: number }[] = []; let lost = 0, most = 0;
{
  const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
  for (let g = 0; g < BLOCKS * EACH; g++) {
    const block = Math.floor(g / EACH), n = g % EACH + block * 1000, S = new Sim({ half: 110, difficulty: 0.62, seed: 7100 + n, human: true }, [0.8, 0.8]), I = newInput(), R = new Rng(40 + n); S.wet = 1; S.setPhase('kickoff'); let key: BtnName | '' = '', left = 0, wait = 20, turn = 0, pace = 0; clock += 10;
    for (let i = 0; i < 60 * 400 && S.phase !== 'full'; i++) {
      const p = S.ctrl, b = S.ball, own = b.owner === p || (S.set?.taker === p && S.set.ready), gx = S.goalX(0); wait--; if (--left < 0) key = '';
      if (!key && wait < 0 && own) { if (hypot(gx - p.x, p.z) < 24) { key = 'shoot'; left = R.int(10, 34); } else { key = (['pass', 'pass', 'through'] as const)[turn++ % 3]; left = key === 'pass' && R.chance(0.7) ? R.int(3, 8) : R.int(8, 33); } wait = left + R.int(10, 40); }
      const x = own ? gx - p.x : b.x - p.x, z = own ? -p.z * 0.3 : b.z - p.z, l = hypot(x, z) || 1; I.mx = x / l; I.mz = z / l; I.sprint = !own; for (const k of BTNS) hold(I, k, key === k);
      S.step(DT, I); clock += DT;
      for (const e of S.events.splice(0)) {      // as events() in app.ts tells them
        const from = log.length; if (e.e === 'touch') { s.touch(0, Math.min(1, e.v / 26)); if (b.owner === e.p && log[from]) runs.push({ v: e.v, g: log[from].g }); } else if (e.e === 'trap') s.touch(0, Math.min(1, Math.max(0.3, pace * 0.045))); else if (e.e === 'bounce') s.bounce(e.v, 0); else if (e.e === 'tackle') s.thud(e.hard ? 0.7 + e.s * 0.3 : 0.15 + e.s, 0, 'legs'); if (e.e !== 'kick') continue;
        const how = e.p.kick!; s.kick(0.5, e.hot, 0, e.kind, e.v, how); if (!log[from]) lost++; most = Math.max(most, s.room.loud(clock)); if (e.kind === 'pass' || e.kind === 'through') passes.push({ t: clock, v: e.v!, kind: e.kind, how: { part: how.part, heel: how.heel, first: how.first, cx: how.cx }, mine: !e.p.team, block });
      }
      pace = S.ball.owner ? 0 : hypot(S.ball.vx, S.ball.vy, S.ball.vz); if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    }
  }
}
const was = (p: Pass) => WAS(p.kind, p.v, p.how), now = (p: Pass) => strike(p.kind, p.v, p.how).g, gone = (h: How) => h.cx !== undefined && !h.first;
head(`1. ${BLOCKS * EACH} MAÇ, ${EACH}'ERLİ ${BLOCKS} ÖBEK  (yalnız tuşlarla)`);
{
  const v = passes.map((p) => p.v), some = (f: (h: How) => unknown) => passes.filter((p) => f(p.how)).length; console.log(`     ${passes.length} pas, hız %10 ${f1(at(v, 0.1))}, orta ${f1(at(v, 0.5))}, %90 ${f1(at(v, 0.9))} m/s   iç ${some((h) => h.part === 'inside' && !h.heel)}, dış ${some((h) => h.part === 'outside')}, topuk ${some((h) => h.heel)}, gelişine ${some((h) => h.first)}, ayağından alınmış ${some(gone)}`);
  const rows = Array.from({ length: BLOCKS }, (_, b) => { const l = passes.filter((p) => p.mine && p.block === b), r = { n: l.length, first: span(l.map((p) => FIRST(p.v, p.how))), was: span(l.map(was)), now: span(l.map(now)), bare: span(l.map((p) => strike(p.kind, p.v, { part: p.how.part, heel: p.how.heel }).g)) }; console.log(`     öbek ${b + 1}: ${String(r.n).padStart(4)} pas, %10 ile %90 arası ${f2(r.first)} > ${f2(r.was)} > ${f2(r.now)} dB, bootmix payı ${f2(r.was - r.first)} > ${f2(r.bare - r.first)}`); return r; });
  check('oyuncunun pasları her öbekte öncekinden açık, abartısız', rows.every((r) => r.now > r.was + 0.4 && r.now < 9), `en dar ${f1(Math.min(...rows.map((r) => r.now)))}, en geniş ${f1(Math.max(...rows.map((r) => r.now)))} dB`); check('bootmix koşulu her öbekte tutuyor: ilk karışımdan 1 dB fazla', rows.every((r) => r.bare > r.first + 1), `en az ${f2(Math.min(...rows.map((r) => r.bare - r.first)))} dB`);
  check('her vuruşun sesi var, yığılma yok', !lost && most <= 1.45, `${lost} eksik, en çok ${f2(most)}`);
}

// ------------------------------------------------------------------ 2. one after the other
head('2. PEŞ PEŞE PASLAR VE SÜRÜŞ');
{
  const pairs = passes.slice(1).flatMap((p, i) => (p.t - passes[i].t < 2.5 ? [[passes[i], p]] : [])), apart = (f: (p: Pass) => number) => pairs.map(([a, b]) => Math.abs(dB(f(b) / f(a)))), [a, b] = [apart(was), apart(now)], same = (l: number[]) => l.filter((x) => x < 0.5).length / l.length;
  check('2,5 saniye içindeki iki pas birbirinden daha farklı', pairs.length > 100 && mean(b) > mean(a) * 1.15 && same(b) < same(a), `${pairs.length} çift, ortalama ${f2(mean(a))} > ${f2(mean(b))} dB, yarım dB'den yakın olanlar %${(same(a) * 100).toFixed(0)} > %${(same(b) * 100).toFixed(0)}`);
  const v = at(runs.map((r) => r.v), 0.5), ran = RAN(v), run = mean(Array.from({ length: 200 }, () => { clock += 1; s.touch(0, v / 26); return log.at(-1)!.g; })), heard = at(runs.map((r) => r.g), 0.5), pass = at(passes.map(now), 0.5); check('sürüş öncekinden hafif ve pasın belirgin altında', run < ran * 0.92 && dB(pass / heard) > 6, `${f1(v)} m/s dokunuş ${f2(ran)} > ${f2(run)}; maçta ortanca ${f2(heard)} (${runs.length}), pastan ${f1(dB(pass / heard))} dB aşağıda`);
}

// ------------------------------------------------------------------ 3. boot and moment
head('3. AYNI HIZDA AYAK VE AN');
/** he strikes at a ball at his feet, and a rival's boot gets there `early` steps before his own; 0 = nobody does. null = he only hit air */
function scene(kind: KickKind, seed: number, early: number): { v: number; how: How } | null {
  const S = new Sim({ half: 6000, difficulty: 0.76, seed, human: true }, [0.8, 0.8]) as any, d = S.dir[0], I = newInput(); S.set = null; S.setPhase('play'); S.now = 10; S.sinceKick = 1;
  const put = (id: number, x: number, z: number, way: number) => { const p = S.ps[id]; p.off = false; p.x = x * d; p.z = z; p.face = Math.atan2(way * d, 0); return p; }; for (const p of S.ps) { S.resetTo(p); p.off = !!p.idx; p.x = -S.dir[p.team] * 49; p.z = 0; p.think = 1e9; }
  const p = put(9, 20, 0, 1), to = put(8, 34, 3, 1), foe = put(20, 21.3, 0.5, -1); foe.cool = 99; S.me.man = p; S.putBall(p.x + 0.5 * d, 0); S.gain(p); p.ownT = 1; S.events.length = 0; S.startKick(p, kind, 0.5, d, 0, kind === 'shot' ? null : to);
  for (let i = 0; i < 90; i++) { const k = p.kick; if (early && k && !k.done && p.t >= 0 && k.at - p.t < early * DT) { early = 0; S.winBall(foe, 3.5); } S.step(DT, I); for (const e of S.events.splice(0)) if (e.e === 'kick' && e.p === p) return { v: e.v, how: e.p.kick }; } return null;
}
{
  const V = 13.4, base = strike('pass', V, { part: 'inside' }), ways: [string, How][] = [['iç', { part: 'inside' }], ['dış', { part: 'outside' }], ['topuk', { heel: true }], ['gelişine', { part: 'inside', first: true, cx: 0 }], ['ayağından alınmış', { part: 'inside', cx: 0 }]], [, out, heel, first, dull] = ways.map(([, h]) => strike('pass', V, h));
  console.log(`     ${V} m/s pas: ` + ways.map(([n, h]) => { const b = strike('pass', V, h); return `${n} ${f1(dB(b.g / base.g))} dB · ${Math.round(b.cut)} Hz · x${f2(b.rate)}`; }).join(' | ')); check('dış keskin, topuk hafif ve koyu, gelişine biraz diri, ayağından alınmış en sönük', out.cut > base.cut && out.slap > base.slap && heel.g < base.g * 0.8 && heel.cut < base.cut && first.g > base.g && first.g < base.g * 1.15 && first.cut > base.cut && dull.g < heel.g && dull.cut < heel.cut);
  const L = (['pass', 'through', 'lob', 'shot'] as const).flatMap((kind) => Array.from({ length: 24 }, (_, i) => ({ kind, free: scene(kind, 900 + i, 0), half: scene(kind, 900 + i, 1 + (i % 2)) }))), hits = L.filter((r) => r.free && r.half), kinds = [...new Set(hits.map((r) => r.kind))], quiet = hits.map((r) => { const [a, b] = [r.free!, r.half!].map((x) => strike(r.kind, x.v, x.how)); return { dB: dB(b.g / a.g), ok: gone(r.half!.how) && !gone(r.free!.how) && b.cut < a.cut && !b.boot?.bowl && b.g < 0.6 }; });
  check('oyunda rakibin ayağı son anda topa değince vuruş sönük çıkıyor, tribünden dönmüyor', kinds.length === 4 && hits.length >= 24 && quiet.every((q) => q.ok && q.dB < -3), `${kinds.join(', ')}: ${hits.length}/${L.length} sahne, aynı vuruştan ortalama ${f1(mean(quiet.map((q) => q.dB)))} dB`);
  const SHOT = blowOf(['shot', [0.6, 1.1], [1.05, 0.95], [7500, 16000], [0.1, 0.26], [0.55, 1], [0.35, 0.75], [[0, 0], [0.45, 1]]]), PARTS = { inside: [0.95, 0.95, 0.7, 0.55, 0.65], laces: [1, 1, 1, 1, 1], outside: [0.9, 1.1, 1, 1.3, 0.35] } as const; let off = 0;
  for (const part of ['inside', 'laces', 'outside'] as const) for (const more of [{}, { first: true, cx: 0 }]) for (let v = 14; v <= 44; v++) { const a = SHOT(smooth(18, 42, v)), m = PARTS[part], b = strike('shot', v, { part, ...more }); if (JSON.stringify(b) !== JSON.stringify({ ...a, g: a.g * m[0], rate: a.rate * m[1], cut: a.cut * m[2], slap: a.slap * m[3], thump: a.thump * m[4] })) off++; }
  check('gerçek şut her hızda ve her ayakla olduğu gibi kaldı', !off, `${off} fark`);
}
console.log(`\n${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
