// node tools/pullapart.ts - iki takım arkadaşı iç içeyken: biri ayağa kalkar, öteki depardadır. İtme koşanı uçurmaz, kimse içeride kalmaz, olağan temas bit bit aynıdır. ÖNCE = aynı sim.ts, yalnız bu sınır olmadan
// 1. kalkış: yerdeki adam tam üstünden koşulurken kalkar; iki takım, iki yön, iki kanat; hızlı ve ağır oyuncu, sekiz zaman, dört yan mesafe
// 2. ikişerli koşu: yan yana, arka arkaya, omuz omuza, çapraz ve karşı karşıya
// 3. eşlenik maçlar: ilk sınırlanan itmeye kadar bit bit aynı, ve o itme gerçekten 11 m/s'yi aşıyordu
import { registerHooks } from 'node:module';
import { Rng } from '../src/core/math.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const T0 = Date.now(), DT = 1 / 60, hyp = Math.hypot; let bad = 0;
/** m/s with which anybody gets apart at most, see APART in sim.ts; metres from middle to middle at which two of one side stop touching */
const MOST = 11, MATES = 0.95;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(62)} ${note}`); }, cm = (m: number) => `${(m * 100).toFixed(1)} cm`, most = (L: number[]) => L.reduce((a, b) => Math.max(a, b), -Infinity);
const NOW = 'ka = Math.min(k, this.slack(a, -nx, -nz, dt) / (d * wa)), kb = Math.min(k, this.slack(b, nx, nz, dt) / (d * wb))';
registerHooks({ load: (url, c, next) => { const r = next(url, c); if (!url.endsWith('/sim.ts?before')) return r; const source = String(r.source); if (source.split(NOW).length !== 2) throw Error('sim.ts: sınır bulunamadı: ' + NOW); return { ...r, source: source.replace(NOW, 'ka = k, kb = k') }; } });
const Before = ((await import('../src/game/sim.ts?before' as string)) as { Sim: typeof Sim }).Sim;

// ------------------------------------------------------------------ two men and nobody else
/** In a match they are all the same (ability.ts). Two who differ that much are the hardest there can be for a push between them, so here somebody makes them that way */
const BUILD = { hızlı: { speed: 1.076, power: 0.87 }, ağır: { speed: 0.995, power: 1.22 } } as const; type Build = keyof typeof BUILD;
interface End { team: Side; d: 1 | -1; w: 1 | -1 }
const ENDS: End[] = ([0, 1] as const).flatMap((team) => ([1, -1] as const).flatMap((d) => ([1, -1] as const).map((w) => ({ team, d, w }))));
/** where he starts, how fast, and the arrow somebody holds for him: up the pitch, towards the wing */
interface Man { build: Build; x: number; z: number; vx: number; vz: number; ax: number; az: number; /** seconds until he is on his feet, 0 = he is */ up?: number }
interface Trace { /** the most the first and the second man move in one step, metres */ hop: [number, number]; /** seconds they touch, and how near they get */ inside: number; near: number; /** they stand apart at the end */ free: boolean; /** both ways step by step, as seen from their own end */ way: number[] }
/** Two people play the two men with their arrows, everybody else is off the pitch and the ball is kept far away */
function pair(Game: typeof Sim, { team, d, w }: End, men: [Man, Man], steps: number): Trace {
  const S = new Game({ half: 600, difficulty: 0.76, seed: 5, human: true, seats: [team, team] }, [0.8, 0.8]), I = [newInput(), newInput()], P = [S.ps[team * 11 + 9], S.ps[team * 11 + 10]]; S.dir = team ? [-d as 1 | -1, d] : [d, -d as 1 | -1]; S.set = null; S.setPhase('play'); S.tick = 4;      // where the ball rolls is read in every fifth step, here in the very first
  for (const p of S.ps) if (p.idx && !P.includes(p)) p.off = true;
  P.forEach((p, i) => { const m = men[i]; S.resetPl(p); Object.assign(p, BUILD[m.build], { x: m.x * d, z: m.z * w, vx: m.vx * d, vz: m.vz * w, face: Math.atan2((m.ax || m.vx || 1) * d, (m.az || m.vz) * w) }); S.people.take(S.people.all[i], p); if (m.up) { S.setState(p, 'down', 'rise'); p.lock = 0.92; p.t = 0.92 - m.up; } });
  const r: Trace = { hop: [0, 0], inside: 0, near: 99, free: false, way: [] };
  for (let n = 0; n < steps; n++) {
    S.putBall(-30 * d, -28 * w); const was = P.map((p) => [p.x, p.z]); men.forEach((m, i) => { const l = hyp(m.ax, m.az); I[i].mx = m.ax * d; I[i].mz = m.az * w; I[i].sprint = l > 0.99; }); S.step(DT, I); S.events.length = 0; if (S.phase !== 'play' || P.some((p, i) => S.people.all[i].man !== p || !Number.isFinite(p.x + p.z))) throw Error(`sahne bozuldu: adım ${n}, ${S.phase}`);
    P.forEach((p, i) => { r.hop[i] = Math.max(r.hop[i], hyp(p.x - was[i][0], p.z - was[i][1])); r.way.push(p.x * d, p.z * w); }); const D = hyp(P[1].x - P[0].x, P[1].z - P[0].z); r.free = D > MATES - 0.01; if (P.every((p) => p.state === 'move' && !p.leap)) { r.near = Math.min(r.near, D); if (!r.free) r.inside += DT; }
  }
  return r;
}
const same = (a: Trace, b: Trace) => a.way.length === b.way.length && a.way.every((x, i) => x === b.way[i]), apart = (a: Trace, b: Trace) => most(a.way.map((x, i) => Math.abs(x - b.way[i])));

// ------------------------------------------------------------------ somebody gets up under a runner
const PACE = [0, 3, 6, 9], WHO = [['hızlı', 'ağır'], ['ağır', 'hızlı'], ['hızlı', 'hızlı'], ['ağır', 'ağır']] as const, PAST = [-0.45, -0.3, -0.15, 0.02, 0.15, 0.27, 0.45, 0.7] /* metres the runner is past him when he stands */, BESIDE = [0, 0.1, 0.3, 0.6], UP = 0.1;
console.log(`1. Kalkış: koşanın altında biri ayağa kalkar, ${PACE.length * WHO.length * PAST.length * BESIDE.length} an, her biri ${ENDS.length} aynada`);
const rises = PACE.flatMap((v) => WHO.flatMap(([a, b]) => PAST.flatMap((past) => BESIDE.map((by) => { const arrow = Math.min(1, v / 6), men: [Man, Man] = [{ build: a, x: past - v * UP, z: by, vx: v, vz: 0, ax: arrow, az: 0 }, { build: b, x: 0, z: 0, vx: 0, vz: 0, ax: 0, az: 0, up: UP }]; return { v, a, b, was: ENDS.map((e) => pair(Before, e, men, 90)), now: ENDS.map((e) => pair(Sim, e, men, 90)) }; }))));
for (const v of PACE) for (const [a, b] of WHO) { const L = rises.filter((s) => s.v === v && s.a === a && s.b === b), W = L.flatMap((s) => s.was), N = L.flatMap((s) => s.now), show = (T: Trace[]) => `koşan ${cm(most(T.map((t) => t.hop[0])))}, kalkan ${cm(most(T.map((t) => t.hop[1])))}, iç içe en çok ${most(T.map((t) => t.inside)).toFixed(2)} s`; console.log(`    ${v} m/s ${a} koşar, ${b} kalkar`.padEnd(38), `önce ${show(W)}`.padEnd(66), `sonra ${show(N)}`); }
{
  const W = rises.flatMap((s) => s.was), N = rises.flatMap((s) => s.now), slow = rises.filter((s) => s.v <= 3), late = most(rises.flatMap((s) => s.now.map((t, i) => t.inside - s.was[i].inside)));
  ok('eski hata: koşan bir adımda 20 cm’den çok gider', most(W.map((t) => t.hop[0])) > 0.2, `en çok ${cm(most(W.map((t) => t.hop[0])))}`);
  ok('şimdi kimse bir adımda 11 m/s’yi aşmaz', most(N.flatMap((t) => t.hop)) <= MOST * DT + 1e-9, `en çok ${cm(most(N.flatMap((t) => t.hop)))}`);
  ok('gerçekten iç içeydiler', N.filter((t) => t.near < 0.5).length > N.length / 3, `${N.filter((t) => t.near < 0.5).length} / ${N.length} an yarım metreden yakın`);
  ok('kimse içeride kalmaz, ayrılmak uzamaz', N.every((t) => t.free) && late < 2.5 * DT, `iç içe en çok ${most(N.map((t) => t.inside)).toFixed(2)} s, önce ${most(W.map((t) => t.inside)).toFixed(2)}; en çok ${Math.max(0, late / DT).toFixed(0)} adım geç`);
  ok('duran ve yürüyenin altında kalkan: bit bit aynı', slow.every((s) => s.now.every((t, i) => same(t, s.was[i]))), `${slow.length * ENDS.length} an`);
  ok('iki yön ve iki kanat birbirinin aynası', rises.every((s) => s.now.every((t, i) => apart(t, s.now[i & 4]) < 1e-9)), `en büyük fark ${most(rises.flatMap((s) => s.now.map((t, i) => apart(t, s.now[i & 4])))).toExponential(1)} m`);
  ok('iki takım da aynı ayrılır', rises.every((s) => apart(s.now[0], s.now[4]) < 1e-9), `en büyük fark ${most(rises.map((s) => apart(s.now[0], s.now[4]))).toExponential(1)} m`);
}

// ------------------------------------------------------------------ two who run
console.log('\n2. İkişerli koşu, üç saniye');
const run = (build: Build, x: number, z: number, ax: number, az: number, v = 8.5): Man => { const l = hyp(ax, az); return { build, x, z, ax: ax / l, az: az / l, vx: (ax / l) * v, vz: (az / l) * v }; };
const RUNS: [string, (a: Build, b: Build) => [Man, Man]][] = [
  ['yan yana, 1 m', (a, b) => [run(a, 0, 0, 1, 0), run(b, 0, 1, 1, 0)]], ['yan yana, omuzları değer', (a, b) => [run(a, 0, 0, 1, 0), run(b, 0, 0.88, 1, 0)]], ['arka arkaya, 1 m', (a, b) => [run(a, 0, 0, 1, 0), run(b, 1, 0.05, 1, 0)]], ['duruştan birlikte depar', (a, b) => [run(a, 0, 0, 1, 0, 0), run(b, 0, 0.9, 1, 0, 0)]],
  ['omuz omuza sokulurlar', (a, b) => [run(a, 0, 0, 1, 0.12), run(b, 0, 2, 1, -0.12)]], ['çapraz geçerler', (a, b) => [run(a, 0, 0, 1, 1), run(b, 0, 6, 1, -1)]], ['karşı karşıya, omuz omuza', (a, b) => [run(a, 0, 0, 1, 0), run(b, 9, 0.6, -1, 0)]],
];
for (const [name, men] of RUNS) { const L = WHO.flatMap(([a, b]) => ENDS.map((e) => ({ was: pair(Before, e, men(a, b), 180), now: pair(Sim, e, men(a, b), 180) }))); ok(`${name}: bit bit aynı`, L.every((s) => same(s.was, s.now)), `${L.length} koşu, en yakın ${Math.min(...L.map((s) => s.now.near)).toFixed(2)} m, adımda en çok ${cm(most(L.flatMap((s) => s.now.hop)))}`); }

// ------------------------------------------------------------------ whole matches
/** a person who runs at the ball or at goal and presses now and then; dice of his own */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 30; constructor(seed: number) { this.R = new Rng(seed); }
  step(S: Sim, team: Side, p: Pl): Input {
    const { I, R } = this, b = S.ball, gx = S.goalX(team), own = b.owner === p || S.set?.taker === p, x = own ? gx - p.x : b.x + b.vx * 0.25 - p.x, z = own ? -p.z * 0.3 : b.z + b.vz * 0.25 - p.z, l = hyp(x, z) || 1;
    if (--this.left < 0) this.key = ''; if (!this.key && --this.wait < 0) { this.key = own ? (hyp(gx - p.x, p.z) < 22 ? 'shoot' : R.pick(['pass', 'pass', 'through', 'lob'])) : R.pick(['tackle', 'slide', 'pass']); this.left = R.int(4, 26); this.wait = this.left + R.int(20, 60); }
    I.mx = x / l; I.mz = z / l; I.sprint = Math.sin(S.now + p.id) > -0.3; for (const k of BTNS) { const q = I[k], on = this.key === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; } return I;
  }
}
function* match(Game: typeof Sim, seed: number, seats: readonly Side[] | null) {
  const all = seats ?? [0], S = new Game({ half: 70, difficulty: [0.45, 0.76, 0.95, 0.62][seed % 4], seed, human: !!seats, style: STYLES[1 + (seed % 4)], seats: all }, [0.8, 0.8]), hands = all.map((_, i) => new Hand(seed * 7 + i + 1)), none = newInput(); S.setPhase('kickoff');
  for (let n = 0; n < 60 * 4000 && S.phase !== 'full'; n++) { S.step(DT, seats ? S.people.all.map((c, i) => hands[i].step(S, c.team, c.man)) : none); yield S; S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf(); }
}
/** everybody who has moved further in this step than legs and push may together, with a team-mate at his side */
const flung = (S: Sim) => S.ps.filter((p) => { const s = S.stood[p.id]; return !p.off && hyp(p.x - s.x, p.z - s.z) > MOST * DT + 1e-9 && S.ps.some((q) => q !== p && q.team === p.team && !q.off && hyp(q.x - p.x, q.z - p.z) < 1.6); }), touching = (S: Sim) => S.ps.some((p) => !p.off && p.state === 'move' && S.ps.some((q) => q.id > p.id && q.team === p.team && !q.off && q.state === 'move' && hyp(q.x - p.x, q.z - p.z) < MATES));
console.log('\n3. Eşlenik maçlar');
{
  const print = (S: Sim) => [S.phase, S.rng.s, S.ball.x, S.ball.y, S.ball.z, ...S.ps.flatMap((p) => [p.x, p.z, p.vx, p.vz, p.face, p.t])].join(), wrong: string[] = [], where: string[] = []; let equal = 0, steps = 0, touch = 0;
  for (const seats of [null, [0], [0, 1], [0, 0]] as const) for (let i = 0; i < 4; i++) {
    const seed = 610000 + i, A = match(Before, seed, seats), B = match(Sim, seed, seats); let split = false;
    for (;;) { const a = A.next(), b = B.next(); if (a.done || b.done) { if (a.done !== b.done) wrong.push(`${seed} biri önce biter`); break; } steps++; if (touching(b.value)) touch++; if (print(a.value) === print(b.value)) continue; split = true; const L = flung(a.value); if (L.length) where.push(`${seed} ${a.value.phase} ${a.value.now.toFixed(1)} s, ${cm(most(L.map((p) => hyp(p.x - a.value.stood[p.id].x, p.z - a.value.stood[p.id].z))))}`); else wrong.push(`${seed} ${a.value.phase} ${a.value.now.toFixed(1)} s`); break; }
    if (!split) equal++;
  }
  ok('yalnız 11 m/s’yi aşan bir itmede ayrılır', !wrong.length, wrong.slice(0, 4).join(' | ') || `${equal} maç baştan sona bit bit aynı, ${where.length} maç böyle ayrılır${where.length ? ': ' + where.slice(0, 4).join(' | ') : ''}`);
  ok('arada takım arkadaşları gerçekten değişti', touch > 300, `${steps} adımın ${touch} tanesinde temas, sınır ${where.length} kez`);
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
