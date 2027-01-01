// node tools/stepcost.ts [matches per scene] - what does a step of the match cost, before and after the hot helpers were rewritten, and is it still the same match?
// 1. the same matches on both, the whole state compared after every step: men, ball, dice, events, everything the match object holds
// 2. the same matches again with a clock on every step, one of each in turn, so that both see the same machine
// 3. where the time goes now
// "Before" is the source as it is with the pieces in WAS put back while it is loaded: nothing is written to disk, and everything else is the same on both sides. The exit code is 1 when a match differs or nothing is gained.
import { Session } from 'node:inspector/promises';
import { registerHooks } from 'node:module';
import type { Config, Sim } from '../src/game/sim.ts';
import type { BtnName, Input } from '../src/game/types.ts';

/** file in src/game: what stands there now, and what stood there before */
const WAS: Record<string, [now: string, before: string][]> = {
  'metric.ts': [
    ['if (y !== undefined) return Math.hypot(x, z, y);', 'return y !== undefined ? Math.hypot(x, z, y) : Math.hypot(x, z);'], ['const b = a + Math.PI; return b >= 0 && b < TAU ? b - Math.PI : round(a);', 'return round(a);'],
    ['const t = (x > -1 && x < 1 ? x : x % 1) + 1; return t < 1 ? t : t < 2 ? t - 1 : t % 1;', 'return ((x % 1) + 1) % 1;'],
  ],
  'sim.ts': [
    ['mates(t: number) { const M: Pl[] = []; for (const p of this.ps) if (p.team === t && !p.off) M.push(p); return M; }', 'mates(t: number) { return this.ps.filter((p) => p.team === t && !p.off); }'],
    ['{ let m = 99, in2 = 1e4 /* only who may be nearer than the nearest so far gets a root */; for (const p of men) if (p.team === foe && !p.off && p.state !== \'down\') { const dx = p.x - x, dz = p.z - z; if (dx * dx + dz * dz > in2) continue; m = Math.min(m, hypot(dx, dz)); in2 = m * m * (1 + 1e-9); } return m; }', '{ let m = 99; for (const p of men) if (p.team === foe && !p.off && p.state !== \'down\') m = Math.min(m, hypot(p.x - x, p.z - z)); return m; }'],
    ['const P = this.pred, last = P.length / 3 - 1; for (let i = 0; i < 28; i++) { const k = Math.min(i, last) * 3, T = i * 0.1 + 0.02; if (P[k + 1] < 1.95 && !this.tooFar(p, P[k], P[k + 2], T) && this.eta(p, P[k], P[k + 2]) <= T) return i * 0.1; }', 'for (let i = 0; i < 28; i++) { const [x, y, z] = this.predAt(i); if (y < 1.95 && this.eta(p, x, z) <= i * 0.1 + 0.02) return i * 0.1; }'],
    ['    for (let i = 1; i <= n; i++) { const f = i / n, s = D * f; WAY.x[i] = lerp(x0, x1, f); WAY.z[i] = lerp(z0, z1, f); WAY.t[i] = (v - Math.sqrt(Math.max(1, v * v - 2 * a * s))) / a; }      // the ball rolls the same way for all of them\n', ''],
    ['const x = WAY.x[i], z = WAY.z[i], t = WAY.t[i], late = i > 1 ? react : react * 0.5; if (this.tooFar(q, x, z, m - late + t, 0.62)) continue; const need = this.eta(q, x, z, 0.62) + late - t;', 'const f = i / n, s = D * f, t = (v - Math.sqrt(Math.max(1, v * v - 2 * a * s))) / a, need = this.eta(q, lerp(x0, x1, f), lerp(z0, z1, f), 0.62) + (i > 1 ? react : react * 0.5) - t;'],
    [', them = Math.min(9, this.soonest(foe, x, z, 0.5) + 0.22);', '; let them = 9; for (const f of this.ps) if (f.team === foe && !f.off && f.state !== \'down\') them = Math.min(them, this.eta(f, x, z, 0.5) + 0.22);'],
  ],
  'ai.ts': [
    [' || S.tooFar(p, x, z, T + 0.02 - late))) continue;', ')) continue;'],
    ['  const others = S.ps.filter((q) => q.team === p.team && q !== p && q !== o && q.idx && !q.off).map((q) => { const { x, z } = S.plan[q.id], C = hypot(x - hx, z - hz); return { x, z, way: C < 27 && C > 3 ? Math.atan2(x - hx, z - hz) : null }; });\n', ''],
    ['for (const c of others) {', 'for (const q of S.ps) {'],
    ['const e = hypot(c.x - x, c.z - z); if (e < 6.5) s -= (6.5 - e) * 0.34; if (D < 27 && c.way !== null) s -= Math.max(0, 0.7 - Math.abs(wrapPi(c.way - a))) * 2.2 * w;', 'if (q.team !== p.team || q === p || q === o || !q.idx || q.off) continue; const c = S.plan[q.id], e = hypot(c.x - x, c.z - z), C = hypot(c.x - hx, c.z - hz); if (e < 6.5) s -= (6.5 - e) * 0.34; if (D < 27 && C < 27 && C > 3) s -= Math.max(0, 0.7 - Math.abs(wrapPi(Math.atan2(c.x - hx, c.z - hz) - a))) * 2.2 * w;'],
  ],
  'shape.ts': [
    ['const cost = (p: Pl, s: Slot) => { const c', 'const cost = (p: Pl, s: Slot | null) => { if (!s) return 6; const c'], ['  const costs = men.map((p) => L.map((s) => cost(p, s))), pays = (i: number, k: number) => (k < 0 ? 6 : costs[i][k]);\n', ''],
    ['const jobs = men.map(() => -1), free = new Set(men.keys()); for (let k = 0; k < L.length; k++) { let bi = -1, bc = 1e9; for (const i of free) { const c = costs[i][k]; if (c < bc) { bc = c; bi = i; } } if (bi < 0) break; jobs[bi] = k; free.delete(bi); }', 'const jobs: (Slot | null)[] = men.map(() => null), free = new Set(men.keys()); for (const s of L) { let bi = -1, bc = 1e9; for (const i of free) { const c = cost(men[i], s); if (c < bc) { bc = c; bi = i; } } if (bi < 0) break; jobs[bi] = s; free.delete(bi); }'],
    ['if (pays(i, jobs[j]) + pays(j, jobs[i]) < pays(i, jobs[i]) + pays(j, jobs[j]) - 0.5)', 'if (cost(men[i], jobs[j]) + cost(men[j], jobs[i]) < cost(men[i], jobs[i]) + cost(men[j], jobs[j]) - 0.5)'],
    ['const s = jobs[i] < 0 ? null : L[jobs[i]];', 'const s = jobs[i];'],
  ],
  'intercept.ts': [[`  const short = (i: number) => Math.max(S.eta(p, W[i].x, W[i].z, LOOK.NEAR) - i * LOOK.STEP, 0.01);      // by how much he misses it at that moment
  for (let i = 0; i < W.length; i++) {
    const { x, z, up } = W[i], t = i * LOOK.STEP; if (up || S.tooFar(p, x, z, t, LOOK.NEAR)) continue; const need = S.eta(p, x, z, LOOK.NEAR), over = need - t;
    if (over <= 0) return (i ? t - (LOOK.STEP * -over) / (short(i - 1) - over) : 0) + need * LOOK.WAIT;
  }
  return LATE + short(W.length - 1);`, `  let short = 0; for (let i = 0; i < W.length; i++) {
    const { x, z, up } = W[i], t = i * LOOK.STEP, need = S.eta(p, x, z, LOOK.NEAR), over = need - t;
    if (!up && over <= 0) return (i ? t - (LOOK.STEP * -over) / (short - over) : 0) + need * LOOK.WAIT; short = Math.max(over, 0.01);
  }
  return LATE + short;`]],
  'runs.ts': [[', them = Math.min(9, S.soonest(foe, x, z, 0.5) + 0.2);', '; let them = 9; for (const f of S.ps) if (f.team === foe && !f.off && f.state !== \'down\') them = Math.min(them, S.eta(f, x, z, 0.5) + 0.2);']],
};
const OLD = '?before';
registerHooks({
  resolve(what, ctx, next) { const r = next(what, ctx); return what.startsWith('.') && ctx.parentURL?.endsWith(OLD) && !r.url.endsWith(OLD) ? { ...r, url: r.url + OLD } : r; },
  load(url, ctx, next) {
    const r = next(url, ctx); if (!url.endsWith(OLD)) return r; let source = String(r.source).replaceAll('\r\n', '\n');
    for (const [now, before] of WAS[url.slice(url.lastIndexOf('/') + 1, -OLD.length)] ?? []) { if (source.split(now).length !== 2) throw new Error(`${url}: bir kez bulunmalıydı: ${now.slice(0, 90)}`); source = source.replace(now, () => before); }
    return { ...r, source };
  },
});
interface World { Sim: typeof Sim; newInput: () => Input; STYLES: Config['style'][] }
const world = async (tag: string): Promise<World> => ({ ...(await import(`../src/game/sim.ts${tag}`)), ...(await import(`../src/game/types.ts${tag}`)), ...(await import(`../src/game/styles.ts${tag}`)) });
const before = await world(OLD), now = await world('');

// ------------------------------------------------------------------ matches
const DT = 1 / 60, FULL = 60000, N = Math.max(1, +(process.argv[2] ?? 1));
interface Scene { name: string; level: number; rival: number; cfg: Partial<Config> }
const SCENES: Scene[] = [
  { name: 'KOLAY, tek kişi', level: 0.45, rival: 1, cfg: { human: true } },
  { name: 'ORTA, tek kişi, 4-3-3 / 3-5-2', level: 0.76, rival: 2, cfg: { human: true, formations: ['4-3-3', '3-5-2'] } },
  { name: 'ZOR, tek kişi', level: 0.95, rival: 3, cfg: { human: true } },
  { name: 'iki kişi karşı karşıya', level: 0.76, rival: 0, cfg: { human: true, seats: [0, 1], formations: ['3-5-2', '4-4-2'] } },
  { name: 'iki kişi birlikte', level: 0.95, rival: 4, cfg: { human: true, seats: [0, 0] } },
  { name: 'bilgisayar kendi kendine, uzatmalı', level: 0.76, rival: 1, cfg: { human: false, extra: true } },
];
/** Somebody at the keyboard: runs at the goal or after the ball in eight directions and uses every button. What he does follows from his seed and from the match alone */
function hand(s: Sim, I: Input, seat: number, seed: number) {
  let r = seed * 7919 + 13, key: BtnName | '' = '', left = 0, t = 0; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, pick = (keys: BtnName[]) => keys[Math.floor(rnd() * keys.length)];
  return () => {
    const c = s.people.all[seat], p = c.man, b = s.ball, own = b.owner === p, gx = s.goalX(c.team), near = Math.hypot(gx - p.x, p.z) < 22;
    if (t % 10 === 0) { const x = own ? gx - p.x : b.x + b.vx * 0.3 - p.x, z = own ? -p.z * 0.4 + (rnd() - 0.5) * 30 : b.z + b.vz * 0.3 - p.z, a = Math.round(Math.atan2(z, x) / (Math.PI / 4)) * (Math.PI / 4); I.mx = Math.cos(a); I.mz = Math.sin(a); I.sprint = rnd() < 0.7; }
    if (!key && t % 9 === 0 && rnd() < (own ? 0.3 : 0.15)) { key = own || s.set?.taker === p ? (near ? 'shoot' : pick(['pass', 'pass', 'pass', 'through', 'through', 'lob', 'shoot', 'slide', 'tackle'])) : pick(['tackle', 'tackle', 'slide', 'change', 'pass', 'shoot', 'dummy']); left = 3 + Math.floor(rnd() * 28); }
    for (const k of ['pass', 'through', 'shoot', 'lob', 'tackle', 'slide', 'change', 'dummy'] as const) { const q = I[k], down = key === k; q.pressed = down && !q.down; q.released = !down && q.down; q.down = down; q.t = down ? q.t + DT : 0; } if (--left <= 0) key = ''; t++;
  };
}
/** one match, to be stepped by whoever asks */
function match(w: World, scene: Scene, seed: number) {
  const seats = scene.cfg.seats ?? [0], s = new w.Sim({ half: 60, difficulty: scene.level, seed, human: true, style: w.STYLES[scene.rival], ...scene.cfg }, [0.8, 0.82]), I = seats.map(() => w.newInput()), hands = scene.cfg.human ? seats.map((_, i) => hand(s, I[i], i, seed + i)) : []; for (const r of s.refs) r.ph = 0; /* the only dice without a seed: on which foot the officials begin to run */ s.setPhase('kickoff');
  return { s, over: () => s.phase === 'full', ready() { s.events.length = 0; if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); for (const h of hands) h(); }, step() { s.step(DT, I); } };
}

// ------------------------------------------------------------------ the same match?
const cell = new Float64Array(1), bits = new Uint32Array(cell.buffer);
/** everything the match object holds in one number, on top of what there was before: every bit of every number, and who points at whom */
function mark(root: object, h: number) {
  const seen = new Map<object, number>(), word = (w: number) => { h = Math.imul(h ^ w, 16777619); h ^= h >>> 15; };
  const walk = (v: unknown) => {
    if (typeof v === 'number') { cell[0] = v; if (v !== v) word(9); else { word(bits[0]); word(bits[1]); } } else if (typeof v === 'string') for (let i = 0; i < v.length; i++) word(v.charCodeAt(i));
    else if (typeof v !== 'object' || v === null) word(v === true ? 1 : v === false ? 2 : v === null ? 3 : 4);
    else { const n = seen.get(v); if (n !== undefined) { word(n + 5); return; } seen.set(v, seen.size); if (v instanceof Map || v instanceof Set) walk([...v]); const keys = Object.keys(v); word(keys.length); for (const k of keys) walk((v as Record<string, unknown>)[k]); }
  }; walk(root); return h;
}
/** the first place where two of them differ */
function differs(a: any, b: any, path = 'sim', seen = new Set<object>()): string {
  if (typeof a !== 'object' || a === null || typeof b !== 'object' || b === null) return Object.is(a, b) || (typeof a === 'function' && typeof b === 'function') ? '' : `${path}: ${a} -> ${b}`; if (seen.has(a)) return ''; seen.add(a);
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { const d = differs(a[k], b[k], `${path}.${k}`, seen); if (d) return d; } return '';
}

let broken = false; console.log(`node ${process.version}, sahne başına ${N} maç\n\n1. Adım adım aynı maç mı?`);
{ // metric.ts on its own, over far more numbers than the matches hold: those of the pitch, very small, very large, and the odd ones
  const { cycle, hypot, wrapPi } = await import('../src/game/metric.ts'), { wrapPi: round } = await import('../src/core/math.ts'), odd = [0, -0, 0.5, 1, -1, 2, Math.PI, -Math.PI, 2 * Math.PI, 1 - 2 ** -53, 2 ** -54, -(2 ** -54), 1e-320, 1e-160, 1e160, 1e308, Infinity, -Infinity, NaN];
  let bad = 0, n = 0, r = 1; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647 - 0.5, look = (x: number, z: number) => { n++; if (!Object.is(hypot(x, z), Math.hypot(x, z)) || !Object.is(wrapPi(x), round(x)) || !Object.is(cycle(x), ((x % 1) + 1) % 1)) bad++; };
  for (const x of odd) for (const z of odd) look(x, z); for (let i = 0; i < 3e6; i++) { const k = i % 3 ? [3, 20, 120][i % 7 % 3] : 10 ** (rnd() * 40); look(rnd() * k, rnd() * (i % 5 ? k : 1)); } if (bad) broken = true; console.log(`  ${bad ? 'FARKLI' : 'aynı '} ${'metric.ts, son bitine kadar'.padEnd(36)} ${n} sayı çifti${bad ? `, ${bad} farklı` : ''}`);
}
for (const [i, scene] of SCENES.entries()) for (let g = 0; g < N; g++) {
  const a = match(before, scene, 500 + i * 40 + g), b = match(now, scene, 500 + i * 40 + g); let t = 0, x = 1, y = 1; for (; t < FULL && !a.over() && x === y; t++) { a.ready(); b.ready(); a.step(); b.step(); x = mark(a.s, x); y = mark(b.s, y); }
  const { shots, pass, fouls } = b.s.stats; if (x !== y) broken = true; console.log(`  ${x === y ? 'aynı ' : 'FARKLI'} ${scene.name.padEnd(36)} ${String(t).padStart(6)} adım, ${b.s.score.join('-')}, şut ${shots.join('-')}, pas ${pass.join('-')}, faul ${fouls.join('-')}, iz ${(y >>> 0).toString(16)}${x === y ? '' : `, ilk fark: ${differs(a.s, b.s)}`}`);
}

// ------------------------------------------------------------------ what it costs
const clocks: [number[], number[]] = [[], []];
for (const [i, scene] of SCENES.entries()) for (let g = 0; g < N; g++) {
  const M = [before, now].map((w) => match(w, scene, 900 + i * 40 + g)); for (let t = 0; t < FULL && !M[0].over() && !M[1].over(); t++) for (const k of t & 1 ? [1, 0] : [0, 1]) { M[k].ready(); const at = performance.now(); M[k].step(); clocks[k].push((performance.now() - at) * 1000); }
}
const [was, is] = clocks.map((c) => { const L = Float64Array.from(c).sort(), at = (q: number) => L[Math.floor(q * (L.length - 1))]; return { ortalama: c.reduce((n, v) => n + v, 0) / c.length, ortanca: at(0.5), '%99': at(0.99), '%99.9': at(0.999) }; });
console.log(`\n2. Bir adımın süresi, µs (${clocks[0].length} adım, sırayla biri biri)`.padEnd(66), 'önce  şimdi   fark'); for (const k of Object.keys(was) as (keyof typeof was)[]) console.log('  ' + k.padEnd(60), was[k].toFixed(1).padStart(7), is[k].toFixed(1).padStart(6), `%${((is[k] / was[k] - 1) * 100).toFixed(0)}`.padStart(6));
if (is.ortalama >= was.ortalama) broken = true;

// ------------------------------------------------------------------ where it goes
const eye = new Session(); eye.connect(); await eye.post('Profiler.enable'); await eye.post('Profiler.setSamplingInterval', { interval: 250 }); await eye.post('Profiler.start');
for (const [i, scene] of SCENES.entries()) { const m = match(now, scene, 900 + i * 40); for (let t = 0; t < FULL && !m.over(); t++) { m.ready(); m.step(); } }
const { profile } = await eye.post('Profiler.stop'), nodes = new Map(profile.nodes.map((n) => [n.id, n])), self = new Map<string, number>(), total = new Map<string, number>(), add = (M: Map<string, number>, k: string, n: number) => M.set(k, (M.get(k) ?? 0) + n);
const all = (function walk(id: number, over: readonly string[]): number { // `over` = who has called it: whoever calls himself counts once
  const { callFrame: f, hitCount = 0, children = [] } = nodes.get(id)!, k = `${f.functionName || '(adsız)'}  ${f.url ? `${f.url.slice(f.url.lastIndexOf('/') + 1)}:${f.lineNumber + 1}` : ''}`, n = children.reduce((sum, c) => sum + walk(c, [...over, k]), hitCount); add(self, k, hitCount); if (!over.includes(k)) add(total, k, n); return n;
})(profile.nodes[0].id, []);
const share = (n = 0) => `${((100 * n) / all).toFixed(1).padStart(5)}%`, top = (M: Map<string, number>) => [...M].filter(([k]) => !k.startsWith('(root)')).sort((a, b) => b[1] - a[1]).slice(0, 40), left = top(self), right = top(total);
console.log(`\n3. Süre şimdi nereye gidiyor\n  ${'işlevin kendi payı'.padEnd(42)}çağırdıklarıyla birlikte`); left.forEach(([k, n], i) => console.log(`  ${share(n)}  ${k.padEnd(34)} ${share(right[i][1])}  ${right[i][0]}`));
eye.disconnect(); if (broken) process.exitCode = 1;
