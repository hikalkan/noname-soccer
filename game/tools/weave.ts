// node tools/weave.ts - somebody keeps the ball for a moment: do the others give him something to choose from, and do their runs belong together?
// 1. on the wing: a person takes it down the line and does not give it away. Who comes to the far post, who draws a man to the near one, who is there for the ball back, and all of it at once
// 2. in the middle: a person comes out with it and waits. One near, one deep, a triangle, nobody who hides behind a rival, and that again when he still has it after two seconds
// 3. a striker drifts out to the wing with it: is his place taken, and do they not all end up on the line?
// 4. who goes: his place decides that and never who he is, and of two strikers one goes about as often as the other  5. whole matches: offside, room for everybody, who is at home, both sides the same  6. what it costs, the same seed twice
// The first three are played on KOLAY, ORTA and ZOR, in all three formations, on both wings and towards both ends, and once more by two people, from the same picture for either side. Nobody tackles there: this is about the men without the ball.
// Everything is looked at from outside. Every limit is checked; the exit code is 1 when one of them is broken.
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import type { Formation } from '../src/game/formation.ts';
import { aisle, type Run } from '../src/game/runs.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Pl, type Post } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, FORMS: Formation[] = ['4-4-2', '4-3-3', '3-5-2'], LEVELS: [string, number][] = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]];
type Sums = Record<string, [number, number]>;
type Scene = 'wing' | 'centre' | 'drift';
/** `two` = a person on either side, the only way there is one on the second: then nobody is a rival who depends on the difficulty, and what the one side does the other must do as well */
interface Lab { kind: Scene; level: number; form: Formation; seeds: number; two?: boolean }
interface Real { kind: 'real'; form: Formation; seed: number }
/** what tools/runs.ts plays, and as much of its answer as is needed here */
interface Match { kind: 'fan' | 'calm' | 'shape' | 'duel'; level: number; rival: number; seed: number; games: number; forms: [Formation, Formation] }
interface Played { sums: [Sums, Sums]; score: [number, number]; pts: [number, number]; ms: number; steps: number; games: number }
/** what tools/levels.ts plays with its own hands, and its answer */
interface Hands { who: string; level: number; rival: number; games: number }
interface Row { n: number; w: number; d: number; l: number; sum: Record<string, number> }
interface Seen { sums: [Sums, Sums]; ms: number; steps: number; print: string }
const merge = (a: Sums, b: Sums) => { for (const k in b) { const o = (a[k] ??= [0, 0]); o[0] += b[k][0]; o[1] += b[k][1]; } return a; };

// ------------------------------------------------------------------ what is looked at
/** where a run began, and where the rival next to him was then */
interface Trail { p: Pl; x: number; z: number; t: number; foe: Pl | null; fx: number; fz: number; open: boolean }
class Eye {
  sums: [Sums, Sums] = [{}, {}]; private S: Sim; private hid = new Map<Pl, number>(); private runs = new Map<Run, Trail>();
  constructor(S: Sim) { this.S = S; }
  add(t: number, k: string, v: number | boolean = 1, n = 1) { const o = (this.sums[t][k] ??= [0, 0]); o[0] += +v; o[1] += n; }
  /** boot and ball get it to him along the grass */
  open(o: Pl, q: Pl) { if (this.S.rules.beyond(q)) return false; const r = this.S.route(o, q); return !r.air && r.m >= 0.1; }
  /** and it looks like it: nobody within 2.2 m of him and nobody within 1.65 m of the way there */
  seen(o: Pl, q: Pl) { const S = this.S, foe = 1 - o.team, D = hyp(q.x - o.x, q.z - o.z); return D > 4 && D < 27 && !S.rules.beyond(q) && S.space(q.x, q.z, foe) > 2.2 && aisle(S, o.x, o.z, q.x, q.z, foe) > 1.65; }
  men(o: Pl) { return this.S.mates(o.team).filter((q) => q !== o && q.idx && q.state === 'move' && !this.S.who(q)); }
  /** nobody in the same place, nobody offside, enough of them at home, no crowd on the touchline or on the last line: whatever else they do */
  order(o: Pl) {
    const S = this.S, t = o.team, d = S.dir[t], M = this.men(o), u = o.x * d, L = S.rules.line(t), side = Math.sign(o.z) || 1; let pairs = 0; for (let i = 0; i < M.length; i++) for (let j = i + 1; j < M.length; j++) if (hyp(M[i].x - M[j].x, M[i].z - M[j].z) < 3.5) pairs++;
    const touch = M.filter((q) => q.z * side > 19 && Math.abs(q.x - o.x) < 24).length + +(Math.abs(o.z) > 19), last = L < 38 ? M.filter((q) => q.x * d > L - 2).length : 0, z = M.map((q) => q.z);
    this.add(t, 'üst üste, çift', pairs); this.add(t, 'ofsaytta duran', M.filter((q) => S.rules.beyond(q, 0.3)).length); this.add(t, 'taç çizgisinde dört', touch > 3); this.add(t, 'taç çizgisinde adam', touch); this.add(t, 'son çizgide dört', last > 3); this.add(t, 'genişlik, metre', Math.max(...z, o.z) - Math.min(...z, o.z));
    if (u > 5) { const home = (k: number) => S.mates(k).filter((q) => q.idx && q.x * d < u - 6).length, own = home(t); this.add(t, 'topun arkasında adam', own); this.add(t, 'arkada üçten az', own < 3); this.add(t, 'arkada sayı üstünlüğü yok', own - home(1 - t) < 1); }
  }
  wing(o: Pl) {
    const S = this.S, t = o.team, d = S.dir[t], u = o.x * d, side = Math.sign(o.z), L = S.rules.line(t), M = this.men(o); if (u < 14) return;
    const far = M.some((q) => q.x * d > Math.min(36, L - 4) && q.z * side <= -1 && q.z * side > -13), near = M.some((q) => q.x * d > Math.min(38, L - 3) && q.z * side > -1 && q.z * side < 11); this.add(t, 'uzak direk', far); this.add(t, 'yakın direk', near); if (u < 24) { const way = M.some((q) => q.x * d > L - 5 && q.z * side < -1 && q.z * side > -18), mid = M.some((q) => q.x * d > L - 5 && q.z * side > -1 && q.z * side < 12); this.add(t, 'yoldayken uzak direğe doğru', way); this.add(t, 'yoldayken ikisi de', way && mid); } if (u < 27) return;
    const back = M.filter((q) => (o.x - q.x) * d > 1 && q.x * d > 24 && Math.abs(q.z) < 12.5 && this.open(o, q)); this.add(t, 'geri pas açık', back.length > 0); this.add(t, 'geri pas, çevresi 3 m boş', back.some((q) => S.space(q.x, q.z, 1 - t) > 3)); this.add(t, 'üçü birden', far && near && back.length > 0); if (u > 34) { this.add(t, 'dipte: geri pas açık', back.length > 0); this.add(t, 'dipte: üçü birden', far && near && back.length > 0); }
    let hole = false; for (let x = 25; x < u - 1 && !hole; x += 2.5) for (let z = -12; z <= 12 && !hole; z += 3) hole = S.space(x * d, z, 1 - t) > 2.4 && S.cut(o.x, o.z, x * d, z, S.ground(o.x, o.z, x * d, z).v, 1 - t) > 0.12; this.add(t, 'geri pasa açık bir yer vardı', hole);
  }
  centre(o: Pl, held: number) {
    const S = this.S, t = o.team, d = S.dir[t], M = this.men(o), seen = M.filter((q) => this.seen(o, q)), D = (q: Pl) => hyp(q.x - o.x, q.z - o.z), way = (q: Pl) => Math.atan2(q.x - o.x, q.z - o.z);
    const near = seen.some((q) => D(q) < 14.5 && this.open(o, q)), deep = M.some((q) => (q.x - o.x) * d > 9 && ((seen.includes(q) && this.open(o, q)) || (!S.rules.beyond(q) && q.vx * d > 4 && S.runInto(o, q).m > 0.05))), three = seen.some((a, i) => seen.slice(i + 1).some((b) => { const k = Math.cos(way(a) - way(b)); return k < 0.77 && k > -0.87 && D(a) < 24 && D(b) < 24 && hyp(a.x - b.x, a.z - b.z) > 7 && ((a.x - o.x) * d > 2 || (b.x - o.x) * d > 2); }));
    for (const k of ['', ...(held > 2 ? ['tutunca: '] : [])]) { this.add(t, k + 'yakın açık', near); this.add(t, k + 'derin açık', deep); this.add(t, k + 'yakın ve derin', near && deep); this.add(t, k + 'üçgen', three); this.add(t, k + 'öne görünen adam', seen.some((q) => (q.x - o.x) * d > 4.5)); this.add(t, k + 'kimse yok', !seen.length); }
    let hole = false; for (let f = 10; f < 22 && !hole; f += 3) for (let w = -15; w < 16 && !hole; w += 3) { const x = o.x + f * d, z = o.z + w, foe = 1 - t; hole = x * d < S.rules.line(t) && Math.abs(z) < 30 && S.space(x, z, foe) > 2.4 && aisle(S, o.x, o.z, x, z, foe) > 1.7 && S.cut(o.x, o.z, x, z, S.ground(o.x, o.z, x, z).v, foe) > 0.1; } this.add(t, 'derinde açık bir yer vardı', hole); if (held > 2) this.add(t, 'tutunca: derinde açık bir yer vardı', hole);
    // somebody near who cannot be played to and stands there: hiding is that for longer than a second
    let hides = 0; for (const q of M) { const off = S.slot[q.id]?.k !== 'rest' && D(q) < 17 && !this.seen(o, q) && hyp(q.vx, q.vz) < 1.6; const T = off ? (this.hid.get(q) ?? 0) + 0.1 : 0; this.hid.set(q, T); if (T > 1) hides++; } this.add(t, 'gölgede duran adam', hides);
  }
  drift(o: Pl, held: number) {
    const S = this.S, t = o.team, d = S.dir[t], L = S.rules.line(t), M = this.men(o); if (Math.abs(o.z) < 14 || held < 1) return; this.add(t, 'göbekte topla aynı hizada biri', M.some((q) => Math.abs(q.z) < 11 && q.x * d > o.x * d - 3)); this.add(t, 'göbekte önde biri', M.some((q) => Math.abs(q.z) < 11 && q.x * d > Math.min(L, 42) - 6)); this.add(t, 'göbekte önde biri ve arkasında ikinci', M.some((q) => Math.abs(q.z) < 11 && q.x * d > Math.min(L, 42) - 6) && M.some((q) => Math.abs(q.z) < 13 && q.x * d > o.x * d - 14 && q.x * d <= Math.min(L, 42) - 6));
  }
  /** every run from its first step to its last: how many, by whom, did it ever open, and does the man at his side go with him */
  trails() {
    const S = this.S, o = S.ball.owner, now = new Set<Run>(); for (const p of S.ps) {
      const r = S.slot[p.id]?.run; if (!r || p.off) continue; now.add(r); let R = this.runs.get(r); if (!R) { let foe: Pl | null = null, m = 6.5; for (const f of S.mates(1 - p.team)) { const l = hyp(f.x - p.x, f.z - p.z); if (f.idx && l < m) { m = l; foe = f; } } this.runs.set(r, (R = { p, x: p.x, z: p.z, t: S.now, foe, fx: foe?.x ?? 0, fz: foe?.z ?? 0, open: false })); }
      if (o && o !== p && o.team === p.team && S.tick % 6 === 0 && this.open(o, p)) R.open = true;
    }
    for (const [r, R] of this.runs) if (!now.has(r)) this.over(r, R);
  }
  /** the attack is over, and so are the runs that are still on */
  flush() { for (const [r, R] of this.runs) this.over(r, R); }
  private over(r: Run, R: Trail) {
    this.runs.delete(r); const p = R.p, t = p.team, l = hyp(p.x - R.x, p.z - R.z); this.add(t, `koşu ${r.way}/deneme`, 1, 0); this.add(t, `koşu ${r.way}: açıldı`, R.open); this.add(t, `koşu ${r.way}: metre`, l); this.add(t, `koşu ${r.way}: sn`, this.S.now - R.t); this.add(t, `kim ${r.way}: ${p.post}`, 1, 0); if (p.post === 'st') this.add(t, `forvet ${p.idx}`, 1, 0);
    if (R.foe && l > 2) this.add(t, `koşu ${r.way}: savunmacı onunla gitti`, ((R.foe.x - R.fx) * (p.x - R.x) + (R.foe.z - R.fz) * (p.z - R.z)) / l > 2);
  }
}

// ------------------------------------------------------------------ in the workers
/** One attack: the person has the ball at (u, w), everybody else stands where his formation wants him */
function attack(j: Lab, seed: number, side: 0 | 1, end: 1 | -1, w: 1 | -1): { eye: Eye; ms: number; steps: number; log: string } {
  const S = new Sim({ half: 6000, difficulty: j.level, seed, human: true, seats: j.two ? [0, 1] : [0], formations: [j.form, j.form] }, [0.8, 0.8]), I = newInput(), still = newInput(), hands = side ? [still, I] : [I, still], eye = new Eye(S), d = side ? -end : end, r = (n: number) => { let h = Math.imul(seed * 64 + n, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca77); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae3d); return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32; }, nr = (p: Pl) => p.idx + (p.team === side ? 0 : 11) /* both sides begin from the same picture */; S.dir = side ? [-d as 1 | -1, d as 1 | -1] : [d as 1 | -1, -d as 1 | -1];
  const [u, z] = j.kind === 'wing' ? [2 + 6 * r(1), 20 + 3 * r(2)] : j.kind === 'drift' ? [6 + 8 * r(1), 5 + 3 * r(2)] : [-16 + 14 * r(1), 1 + 6 * r(2)], x = u * d; S.set = null; S.setPhase('play'); S.now = 20; S.tick = Math.floor(r(90) * 14) + side * 7;      // the two sides think again seven steps apart: whoever has the ball, he gets it at the same moment of that
  for (const p of S.ps) { S.resetPl(p); const [a, b] = S.anchor(p, x, z * w, p.team === side); p.x = a + (r(nr(p) + 3) - 0.5) * 2; p.z = b + (r(nr(p) + 25) - 0.5) * 2; p.face = (Math.PI / 2) * S.dir[p.team]; p.think = r(nr(p) + 47) * 0.2; }
  for (const p of S.ps) if (p.team === side && p.idx && S.rules.beyond(p)) p.x = S.dir[side] * (S.rules.line(side) - 0.5);
  const fit = S.ps.filter((p) => p.team === side && (j.kind === 'wing' ? Math.abs(p.fz) > 0.6 && p.role !== 'DF' : j.kind === 'drift' ? p.post === 'st' : p.post === 'cm')), me = fit.sort((a, b) => hyp(a.x - x, a.z - z * w) - hyp(b.x - x, b.z - z * w))[0], c = S.people.all[side]; c.man = me; Object.assign(me, { x, z: z * w }); S.putBall(x + 0.5 * d, z * w); S.ball.lastTeam = side; S.gain(me); S.had = side; S.wonAt = S.now - 6; S.events.length = 0;
  let ms = 0, steps = 0; const log: number[] = []; for (let i = 0; i < 60 * (j.kind === 'centre' ? 5 : 7) && S.phase === 'play' && S.ball.owner === me; i++) {
    for (const f of S.ps) if (f.team !== side) f.cool = 9;
    if (i % 10 === 0) { // six looks a second, eight directions
      const v = me.x * d, a = Math.abs(me.z); let X = 0, Z = 0; if (j.kind === 'centre') { X = i < 40 || i % 100 > 60 ? 0 : 1; } else { X = v < 38 ? 1 : 0; Z = j.kind === 'drift' && a < 20 ? 1 : a < 18 ? 1 : a > 25 ? -1 : 0; } const l = hyp(X, Z) || 1; I.mx = (X * d) / l; I.mz = (Z * w) / l; I.sprint = j.kind !== 'centre' && i % 90 < 60 && v < 36;
    }
    const at = performance.now(); S.step(DT, hands); ms += performance.now() - at; steps++; if (S.ball.owner !== me) break; eye.trails(); if (S.tick % 6 || i < 30) continue; const T = i * DT; eye.order(me); if (j.kind === 'wing') eye.wing(me); else if (j.kind === 'centre') eye.centre(me, T); else eye.drift(me, T);
  }
  eye.flush(); eye.add(side, 'topla geçen süre, sn', steps * DT); for (const p of S.ps) log.push(p.x, p.z); return { eye, ms, steps, log: log.join() };
}
function lab(j: Lab): Seen { const out: Seen = { sums: [{}, {}], ms: 0, steps: 0, print: '' }; for (let n = 0; n < j.seeds; n++) for (const side of j.two ? [0, 1] as const : [0] as const) for (const w of [1, -1] as const) { const a = attack(j, 500 + n * 13, side, n % 2 ? 1 : -1, w); merge(out.sums[side], a.eye.sums[side]); out.ms += a.ms; out.steps += a.steps; if (n < 4) out.print += a.log; } return out; }
/** a match as it is, the computer against itself */
function real(j: Real): Seen {
  const S = new Sim({ half: 110, difficulty: 0.76, seed: j.seed, human: false, draw: true, style: STYLES, formations: [j.form, j.form] }, [0.8, 0.8]), eye = new Eye(S), I = newInput(); S.setPhase('kickoff'); let ms = 0, steps = 0;
  for (let i = 0; i < 40000 && S.phase !== 'full'; i++) { const at = performance.now(); S.step(DT, I); ms += performance.now() - at; steps++; S.events.length = 0; if (S.phase === 'play') eye.trails(); if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf(); }
  return { sums: eye.sums, ms, steps, print: '' };
}
if (!isMainThread && workerData === 'lab') parentPort!.on('message', (j: Lab | Real) => parentPort!.postMessage(j.kind === 'real' ? real(j) : lab(j)));
else if (!isMainThread && workerData === 'hands') await import('./levels.ts');
else if (!isMainThread) {
  // the matches are those of tools/runs.ts, its hands and its eyes: it plays, this looks on after every step
  let sums: [Sums, Sums] = [{}, {}]; const eyes = new WeakMap<Sim, Eye>(), step = Sim.prototype.step; Sim.prototype.step = function (this: Sim, ...a: Parameters<typeof step>) {
    step.apply(this, a); let e = eyes.get(this); if (!e) { eyes.set(this, (e = new Eye(this))); e.sums = sums; } if (this.phase !== 'play') return; e.trails(); const o = this.ball.owner; if (!o?.idx || o.state !== 'move' || o.ownT < 0.25 || this.tick % 12) return; e.order(o); if (Math.abs(o.z) > 13) e.wing(o); else if (Math.abs(o.x) < 25) e.centre(o, o.ownT);
  };
  await import('./runs.ts'); parentPort!.on('message', () => { parentPort!.postMessage(sums); sums = [{}, {}]; });      // its answer to the job goes out first, this one right behind it
} else {
  // ---------------------------------------------------------------- the whole test
  const T0 = Date.now(), broken: string[] = [], check = (what: string, ok: boolean, value: string) => { if (!ok) broken.push(what); console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(62)} ${value}`); };
  const pool = async <J, R>(jobs: J[], role: 'lab' | 'match' | 'hands', parts: number, join: (a: unknown[]) => R) => { const out: R[] = Array(jobs.length); let n = 0; await Promise.all(Array.from({ length: Math.max(1, Math.min(6, jobs.length, availableParallelism() - 2)) }, () => new Promise<void>((done, fail) => { const w = new Worker(new URL(import.meta.url), { workerData: role }); let i = 0, got: unknown[] = []; const go = () => { if (n >= jobs.length) { void w.terminate(); done(); } else w.postMessage(jobs[(i = n++)]); }; w.on('error', fail); w.on('message', (r) => { got.push(r); if (got.length < parts) return; out[i] = join(got); got = []; go(); }); go(); }))); return out; };
  interface Col { name: string; sums: Sums; games: number }
  const val = (C: Col, k: string) => { const v = C.sums[k]; return !v ? 0 : k.endsWith('/deneme') || k.startsWith('kim ') || !v[1] ? v[0] / C.games : v[0] / v[1]; }, ORDER = ['üst üste, çift', 'ofsaytta duran', 'taç çizgisinde dört', 'son çizgide dört', 'arkada üçten az', 'topun arkasında adam', 'genişlik, metre'], table = (cols: Col[], keys: string[]) => { console.log('  ' + ''.padEnd(46) + cols.map((C) => C.name.padStart(9)).join('')); for (const k of [...keys, ...ORDER]) console.log('  ' + k.padEnd(46) + cols.map((C) => val(C, k).toFixed(2).padStart(9)).join('')); };
  const show = (C: Col[], k: string) => C.map((c) => val(c, k).toFixed(2)).join(' / '), low = (C: Col[], k: string, m: number, what = k) => check(what, Math.min(...C.map((c) => val(c, k))) >= m, `${show(C, k)}, en az ${m}`), high = (C: Col[], k: string, m: number, what = k) => check(what, Math.max(...C.map((c) => val(c, k))) <= m, `${show(C, k)}, en çok ${m}`);

  const SEEDS = 40, scenes: Scene[] = ['wing', 'centre', 'drift'], labs: Lab[] = scenes.flatMap((kind) => FORMS.flatMap((form) => [...LEVELS.map(([, level]) => ({ kind, form, level, seeds: SEEDS })), { kind, form, level: 0.76, seeds: SEEDS, two: true }])), seen = await pool(labs, 'lab', 1, (a) => a[0] as Seen);
  const cols = (kind: Scene) => FORMS.flatMap((form) => LEVELS.map(([name, level]): Col => ({ name: `${form.replaceAll('-', '')} ${name[0]}`, sums: seen[labs.findIndex((j) => !j.two && j.kind === kind && j.form === form && j.level === level)].sums[0], games: SEEDS * 2 }))), sides = (kind: Scene) => [0, 1].map((t): Col => ({ name: `P${t + 1}`, games: SEEDS * 6, sums: labs.reduce<Sums>((a, j, i) => (j.two && j.kind === kind ? merge(a, seen[i].sums[t]) : a), {}) }));
  const W = cols('wing'), C = cols('centre'), D = cols('drift');
  console.log(`1. Topu kanattan taşıyan (${SEEDS * 2}'er atak; K = KOLAY, O = ORTA, Z = ZOR)`); table(W, ['uzak direk', 'yakın direk', 'geri pas açık', 'geri pasa açık bir yer vardı', 'üçü birden', 'dipte: geri pas açık', 'dipte: üçü birden', 'yoldayken uzak direğe doğru', 'yoldayken ikisi de', 'koşu dart/deneme', 'koşu dart: metre', 'koşu dart: savunmacı onunla gitti', 'koşu pull/deneme', 'taç çizgisinde adam']);
  console.log('\n2. Merkezden çıkıp bekleyen'); table(C, ['yakın açık', 'derin açık', 'derinde açık bir yer vardı', 'yakın ve derin', 'üçgen', 'öne görünen adam', 'kimse yok', 'gölgede duran adam', 'tutunca: yakın açık', 'tutunca: derin açık', 'tutunca: üçgen', 'koşu stretch/deneme', 'koşu stretch: açıldı', 'koşu stretch: sn', 'koşu deep/deneme', 'koşu short/deneme']); console.log('\n3. Kanada açılan forvet'); table(D, ['göbekte önde biri', 'göbekte önde biri ve arkasında ikinci', 'taç çizgisinde adam', 'koşu dart/deneme']);

  const reals: Real[] = Array.from({ length: 10 }, (_, n) => FORMS.map((form, i) => ({ kind: 'real' as const, form, seed: 4000 + n * 10 + i }))).flat(), cl = await pool(reals, 'lab', 1, (a) => a[0] as Seen), total = (L: Seen[]) => L.reduce<Sums>((a, x) => merge(merge(a, x.sums[0]), x.sums[1]), {}), who = total(cl), KIND: Post[] = ['st', 'wf', 'wm', 'cm', 'dm', 'wb', 'fb', 'cb'];
  const ways = [...new Set(Object.keys(who).filter((k) => k.startsWith('kim ')).map((k) => k.slice(4).split(':')[0]))].sort(), goes = (way: string, post: Post) => (who[`kim ${way}: ${post}`]?.[0] ?? 0) / reals.length / 2; console.log(`\n4. Kim koşuyor (${reals.length} maç, takım başına, sahadaki yerine göre)\n  ` + ''.padEnd(10) + KIND.map((k) => k.padStart(10)).join('')); for (const way of ways) console.log('  ' + way.padEnd(10) + KIND.map((k) => goes(way, k).toFixed(2).padStart(10)).join(''));

  const G = 8, jobs: Match[] = [...LEVELS.flatMap(([, level]) => [1, 2, 3, 4].map((rival) => ({ kind: level === 0.76 ? 'calm' as const : 'fan' as const, level, rival, seed: 64000 + rival * 100, games: G / 2, forms: [FORMS[rival % 3], FORMS[(rival + 1) % 3]] as [Formation, Formation] }))), ...FORMS.flatMap((form, i) => [0, 1].map((k) => ({ kind: 'duel' as const, level: 0.76, rival: 0, seed: 71000 + i * 100 + k * 50, games: G, forms: [form, form] as [Formation, Formation] })))];
  const res = await pool(jobs, 'match', 2, ([o, s]) => ({ o: o as Played, s: s as [Sums, Sums] })), col = (name: string, which: (j: Match, t: number) => boolean): Col => { const c: Col = { name, sums: {}, games: 0 }; res.forEach(({ o, s }, i) => { for (const t of [0, 1]) if (which(jobs[i], t)) { merge(c.sums, s[t]); for (const k of ['ofsayt/maç', 'kaptırınca yenen kontra şutu/maç']) if (o.sums[t][k]) merge(c.sums, { [k]: o.sums[t][k] }); merge(c.sums, { gol: [o.score[t], 0], 'yenen gol': [o.score[1 - t], 0], 'puan payı': [o.pts[t], 0] }); c.games += o.games; } }); return c; };
  const M = [...LEVELS.flatMap(([name, level]) => [0, 1].map((side) => col(`${name[0]} ${side ? 'cpu' : 'biz'}`, (j, t) => j.kind !== 'duel' && j.level === level && t === side))), ...FORMS.map((f) => col(f, (j) => j.kind === 'duel' && j.forms[0] === f)), ...[0, 1].map((side) => col(`P${side + 1}`, (j, t) => j.kind === 'duel' && t === side))]; console.log(`\n5. Maçlar (${jobs.reduce((n, j) => n + j.games, 0)}, koşular maç başına)`); table(M, ['yakın açık', 'derin açık', 'yakın ve derin', 'üçgen', 'uzak direk', 'yakın direk', 'geri pas açık', 'üçü birden', 'yoldayken ikisi de', ...['short', 'gap', 'deep', 'stretch', 'round', 'on', 'far', 'dart', 'pull'].map((k) => `koşu ${k}/deneme`), 'koşu dart: savunmacı onunla gitti', 'koşu stretch: açıldı', 'ofsayt/maç', 'kaptırınca yenen kontra şutu/maç', 'gol', 'yenen gol', 'puan payı']);

  // how much of a contest it is, by the hands of tools/levels.ts. A hair more of difficulty changes nothing but the way every match goes
  const LINES: [string, string, number, number][] = [['KOLAY', 'ilk akşam', 0.45, 4], ['ORTA', 'alışmış', 0.76, 4], ['ZOR', 'usta pas', 0.95, 1]], hands: Hands[] = LINES.flatMap(([, who, level, takes]) => Array.from({ length: takes }, (_, k) => [1, 2, 3, 4].map((rival) => ({ who, level: level + (k + 1) * 1e-7, rival, games: 14 }))).flat()), rows = await pool(hands, 'hands', 1, (a) => a[0] as Row);
  console.log('\n6. Zorluk'); const points = LINES.map(([name, who]) => { const R = rows.filter((_, i) => hands[i].who === who), sum = (f: (r: Row) => number) => R.reduce((a, r) => a + f(r), 0), n = sum((r) => r.n), per = (k: string) => (sum((r) => r.sum[k] ?? 0) / n).toFixed(2), share = (sum((r) => r.w) + sum((r) => r.d) / 2) / n; console.log(`  ${name.padEnd(6)} ${who.padEnd(10)} puan payı ${share.toFixed(3)} ± ${(0.42 / Math.sqrt(n)).toFixed(3)}   gol ${per('gf')}-${per('ga')}   şut ${per('sf')}-${per('sa')}   pas ${(sum((r) => r.sum.ok) / sum((r) => r.sum.pass)).toFixed(3)}   ${n} maç   ${Array.from({ length: R.length / 4 }, (_, i) => (R.slice(i * 4, i * 4 + 4).reduce((a, r) => a + r.w + r.d / 2, 0) / 56).toFixed(2)).join(' ')}`); return share; });

  console.log('\nSINIRLAR (4-4-2 / 4-3-3 / 3-5-2)'); const forms = (C: Col[]): Col[] => FORMS.map((name, i) => { const G = C.slice(i * 3, i * 3 + 3); return { name, sums: G.reduce<Sums>((a, c) => merge(a, c.sums), {}), games: G.reduce((n, c) => n + c.games, 0) }; }), [w, c, r] = [forms(W), forms(C), forms(D)], back4 = w.slice(0, 2), ours = M.filter((_, i) => i < 6 && i % 2 === 0), duels = M.slice(6, 9);
  low(w, 'uzak direk', 0.55, 'kanattan: uzak direkte biri'); low(w, 'yakın direk', 0.4, 'kanattan: yakın direkte biri'); low(w, 'dipte: geri pas açık', 0.38, 'dipte: geri pasa müsait biri'); low(w, 'dipte: üçü birden', 0.34, 'dipte: üçü birden');
  low(back4, 'koşu dart/deneme', 0.35, 'dörtlü savunmalarda yakın direğe sahte koşu, atak başına'); high(back4, 'koşu dart: metre', 8.5, 'o koşu kısa, metre'); low(back4, 'koşu dart: savunmacı onunla gitti', 0.2, 'o koşu savunmacıyı peşinden sürüklüyor');
  low(c, 'yakın açık', 0.95, 'merkezden: yakında biri'); low(c.slice(0, 2), 'yakın ve derin', 0.26, 'merkezden: biri yakın, biri derin, dörtlü savunma'); low(c.slice(2), 'yakın ve derin', 0.17, 'merkezden: biri yakın, biri derin, üçlü savunma'); low(c, 'üçgen', 0.8, 'merkezden: üçgen'); low(c, 'tutunca: üçgen', 0.74, 'top tutulunca: yine üçgen'); low(c, 'koşu stretch: açıldı', 0.8, 'derine açılan topu alabilecek yerde'); high(c, 'gölgede duran adam', 0.05, 'rakibin gölgesinde duran');
  low(r, 'göbekte önde biri', 0.75, 'forvet kanattayken göbekte biri');
  for (const [name, X, home] of [['kanattan', w, 0.05], ['merkezden', c, 0.15], ['kayınca', r, 0.05], ['maçta', duels, 0.25]] as [string, Col[], number][]) { high(X, 'taç çizgisinde dört', 0.05, `${name}: taç çizgisinde dört`); high(X, 'son çizgide dört', 0.03, `${name}: son çizgide dört`); high(X, 'arkada üçten az', home, `${name}: arkada üçten az`); high(X, 'ofsaytta duran', 0.12, `${name}: ofsaytta duran`); high(X, 'üst üste, çift', name === 'maçta' ? 0.45 : 0.22, `${name}: aynı yerde iki kişi`); low(X, 'genişlik, metre', 34, `${name}: genişlik, metre`); }
  high(ours, 'ofsayt/maç', 0.7, 'ofsayt, insanın takımı, K / O / Z');
  const all = (way: string, posts: Post[]) => posts.reduce((n, k) => n + goes(way, k), 0), only = (what: string, a: number, b: number) => check(what, a > 0 && !b, `${a.toFixed(2)} ve ${b.toFixed(2)}`); only('derine forvet kaçar, savunma ve ön libero yerinde kalır', all('deep', ['st']), all('deep', ['cb', 'fb', 'dm'])); only('kanattan bindirmeye stoper, ön libero ve santrfor gitmez', all('round', ['fb', 'wb', 'wm', 'wf', 'cm']), all('round', ['cb', 'dm', 'st']));
  { const two = total(cl.filter((_, i) => reals[i].form !== '4-3-3')), [a, b] = [9, 10].map((n) => two[`forvet ${n}`]?.[0] ?? 0); check('iki forvet eşit: hiçbiri ötekinin iki katı koşmaz', a > 0 && b > 0 && Math.max(a, b) < 2 * Math.min(a, b), `9 numara ${a}, 10 numara ${b} koşu`); }
  const same = (S: Col[], k: string, what: string) => { const [a, b] = S.map((s) => val(s, k)); check(`iki takım bir: ${what}`, Math.abs(a - b) < 0.05, `${a.toFixed(2)} / ${b.toFixed(2)}, fark en çok 0.05`); }; same(sides('wing'), 'dipte: üçü birden', 'dipte üçü birden'); same(sides('wing'), 'uzak direk', 'uzak direk'); same(sides('centre'), 'yakın ve derin', 'yakın ve derin'); same(sides('centre'), 'üçgen', 'üçgen'); same(M.slice(9), 'üçgen', 'maçta üçgen');
  ([[0.68, 0.9], [0.65, 0.8], [0.18, 0.55]] as const).forEach(([a, b], i) => check(`${LINES[i][0]} ${LINES[i][1]}: puan payı`, points[i] > a && points[i] < b, `${points[i].toFixed(3)}, ${a} ile ${b} arası`));
  const again = Array.from({ length: 4 }, () => lab(labs[0])), cost = Math.min(...again.map((x) => (1000 * x.ms) / x.steps)); check('aynı tohum aynı atak', again.every((x) => x.print === seen[0].print), `${again.length} kez 8 atak`); check('bir adım 60 Hz karesinin yüzde birinden kısa', cost < 160, `${cost.toFixed(0)} µs, dört ölçünün en kısası`);
  console.log(`\n${broken.length ? `${broken.length} SORUN: ${broken.join(', ')}` : 'hepsi sınırların içinde'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (broken.length) process.exitCode = 1;
}
