// node tools/blindrun.ts - a team-mate comes short and then goes in round the back of a defender (`slip` in src/game/runs.ts): does whoever sits at the keyboard get more to play with S and W, and what does it cost?
// The same moments are played twice, once without that run and once with it: same seed, same places, same arrows, half of them towards either end, on both wings, in all three formations, on KOLAY, ORTA and ZOR.
//  ORTA   he comes through the middle with his head up         DÖNEN  he sets off like that and turns to the touchline or back
//  SAKLA  he has his back to their goal and shields the ball    OYNA  as ORTA, but he really presses W as soon as somebody is on: does it get there, is it onside?
// After the look the ball is taken off him, and the rivals have a few seconds with it: that is the counter.
// Nobody tackles him before that: this is about the men without the ball. Every limit is checked; the exit code is 1 when one of them is broken.
import { F } from '../src/game/field.ts';
import type { Formation } from '../src/game/formation.ts';
import { course, receiver } from '../src/game/passing.ts';
import { aisle, SLIP } from '../src/game/runs.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), FORMS: Formation[] = ['4-4-2', '4-3-3', '3-5-2'], LEVELS = [0.45, 0.76, 0.95];
/** moments of each kind (he runs in one out of five, so 56 of them are a quick look and too few for a verdict: node tools/blindrun.ts 56); steps he has the ball in each of them, and steps the rivals have it afterwards; the first of the seeds */
const MOMENTS = Math.max(8, Number(process.argv[2]) || 336), HELD = 210, LOST = 360, SEED = 52000;
/** a look at what is on every so many steps; and the looks after the start of a run in which it should have opened something, 1.2 to 2.2 s */
const EVERY = 6, OPEN = [12, 23];
/** how long the button is held, as a share of the bar: somebody who wants a ball in behind, a tap, and a pass to somebody further away */
const PRESS = { through: 0.35, tap: 0.2, long: 0.55 };
/** the same moment without the run: nobody on the ball ever has room enough for it, and nobody looks for one */
const NEAR = SLIP.NEAR, allow = (on: boolean) => { SLIP.NEAR = on ? NEAR : Infinity; };
/** milliseconds and steps, without it and with it */
const cost = [[0, 0], [0, 0]];
const KINDS = ['orta', 'dönen', 'sakla', 'oyna'] as const;
type Kind = (typeof KINDS)[number];
/** sum and count of each figure */
type Sums = Record<string, [number, number]>;
interface Trail { p: Pl; man: Pl | null; at: number; gone: boolean }

/** what one moment had to offer */
class Look {
  sums: Sums = {}; /** look by look: a ball in behind was on, and to the one who runs */ w: boolean[] = []; his: boolean[] = []; /** the look the first run began in */ began = -1;
  private who: Pl | null = null; private way = new Map<Pl, number[]>(); private trails = new Map<object, Trail>(); private S: Sim; private me: Pl;
  constructor(S: Sim, me: Pl) { this.S = S; this.me = me; }
  add(k: string, v: number | boolean = 1, n = 1) { const o = (this.sums[k] ??= [0, 0]); o[0] += +v; o[1] += n; }
  /** the arrows that point at him, if the button then means him */
  private keys(q: Pl, x: number, z: number, mode: 'pass' | 'through', charge: number): [number, number] | null {
    for (const [X, Z] of [[x, z], [q.x, q.z]]) { const a = Math.round(Math.atan2(X - this.me.x, Z - this.me.z) / (Math.PI / 4)) * (Math.PI / 4), k: [number, number] = [Math.sin(a), Math.cos(a)]; if (receiver(this.S, this.me, k[0], k[1], mode, charge) === q) return k; } return null;
  }
  private ready(q: Pl) { const p = this.me; return q !== p && q.idx > 0 && q.state === 'move' && !this.S.rules.beyond(q) && Math.abs(wrap(Math.atan2(q.x - p.x, q.z - p.z) - p.face)) < 1.75; }
  /** W: a ball in behind their last line that he gets to first */
  behind(): { q: Pl; keys: [number, number] } | null {
    const S = this.S, d = S.dir[0], line = S.rules.line(0); for (const q of S.mates(0)) {
      if (!this.ready(q) || line - q.x * d > 9 || q.x * d < S.ball.x * d + 3) continue; const r = course(S, this.me, q, 'through', PRESS.through); if (!r.into || r.m < 0.1 || r.x * d < line + 1) continue; const keys = this.keys(q, r.x, r.z, 'through', PRESS.through); if (keys) return { q, keys };
    }
    return null;
  }
  /** S: how many he can play to along the grass, forward, and near him */
  private feet() {
    const S = this.S, b = S.ball, d = S.dir[0]; let front = 0, near = 0; for (const q of S.mates(0)) {
      const D = hyp(q.x - b.x, q.z - b.z); if (!this.ready(q) || D < 4 || D > 28) continue; const charge = D < 15 ? PRESS.tap : PRESS.long, r = course(S, this.me, q, 'pass', charge); if (r.air || r.m < 0.1 || !this.keys(q, r.x, r.z, 'pass', charge)) continue; if ((r.x - b.x) * d > 4) front++; if (D < 16) near++;
    }
    return { front, near };
  }
  step(i: number) {
    const S = this.S, o = this.me, d = S.dir[0], M = S.mates(0).filter((q) => q !== o && q.idx && q.state === 'move'); this.trail();
    for (const q of M) { // to and fro: he runs, and 0.6 s later he runs back
      const W = this.way.get(q) ?? []; this.way.set(q, W); W.push(hyp(q.vx, q.vz) > 4.5 ? Math.atan2(q.vx, q.vz) : 9); if (W.length > 36) W.shift(); if (W.length === 36 && W[0] < 9 && W[35] < 9 && Math.abs(wrap(W[35] - W[0])) > 2.1) { this.add('geri dönüş', 1, 0); W.length = 0; }
    }
    if (this.began < 0 && this.trails.size) { this.began = Math.ceil(i / EVERY); this.who = [...this.trails.values()][0].p; }
    if (i < 30 || i % EVERY) return; const w = this.behind(), f = this.feet(); this.w[i / EVERY] = !!w; this.his[i / EVERY] = !!w && w.q === this.who;
    this.add('W: arkaya pas var', !!w); this.add('S: öne pas var', f.front > 0); this.add('S ya da W: öne', !!w || f.front > 0); this.add('S: önde kaç adam', f.front); this.add('S: yakında kaç adam', f.near);
    this.add('yanda yakın destek', M.some((q) => { const D = hyp(q.x - o.x, q.z - o.z); return D > 4 && D < 17 && Math.abs(q.z - o.z) > 3 && S.space(q.x, q.z, 1) > 2.2 && aisle(S, o.x, o.z, q.x, q.z, 1) > 1.6; })); this.add('topun arkasında kaç adam', M.filter((q) => q.x * d < S.ball.x * d - 5).length);
  }
  /** every run from its first step to its last */
  private trail() {
    const S = this.S, d = S.dir[0], now = new Set<object>(); for (const p of S.mates(0)) {
      const r = S.slot[p.id]?.run; if (r?.way !== 'slip') continue; now.add(r); let T = this.trails.get(r);
      if (!T) { let man: Pl | null = null, m = 7; for (const f of S.mates(1)) { const l = hyp(f.x - p.x, f.z - p.z); if (f.idx && l < m) { m = l; man = f; } } this.trails.set(r, (T = { p, man, at: S.now, gone: false })); this.add('kaçış', 1, 0); }
      this.add('kaçış: ofsaytta', S.rules.beyond(p)); this.add('kaçış: çizgide bekler, sn', hyp(p.vx, p.vz) < 1.5 && S.rules.line(0) - p.x * d < 1.2 ? DT : 0, 0); if (r.in === undefined || T.gone) continue; T.gone = true; this.add('kaçış: arkaya yöneldi', 1, 0);
      const m = T.man, v = hyp(p.vx, p.vz) || 1; if (m) { this.add('kaçış: markajcının gözünden uzak', Math.abs(wrap(Math.atan2(p.x - m.x, p.z - m.z) - m.face)) > 1.4); this.add('kaçış: markajcı o an kaç m ötede', hyp(m.x - p.x, m.z - p.z)); this.add('kaçış: markajcı refakati (1 = aynı hızda)', (m.vx * p.vx + m.vz * p.vz) / v / v); }
    }
    if (now.size > 1) this.add('aynı anda iki kaçış', 1, 0); for (const [r, T] of this.trails) if (!now.has(r)) { this.trails.delete(r); this.add('kaçış: sürdü, sn', S.now - T.at); this.add('kaçış: cebe döndü', S.slot[T.p.id]?.run?.way === 'gap'); }
  }
}

/** the beginning of a moment: both sides in their shape, he has the ball. d = the way he plays, w = the wing */
function stage(kind: Kind, n: number, human = true) {
  const seed = SEED + n * 17, d: 1 | -1 = n % 2 ? 1 : -1, w = n % 4 < 2 ? 1 : -1, r = (k: number) => { let h = Math.imul(seed * 64 + k, 0x9e3779b1); h = Math.imul(h ^ (h >>> 15), 0x85ebca77); h = Math.imul(h ^ (h >>> 13), 0xc2b2ae3d); return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32; };
  const S = new Sim({ half: 6000, difficulty: LEVELS[Math.floor(n / 3) % 3], seed, human, formations: [FORMS[n % 3], FORMS[Math.floor(n / 2) % 3]] }, [0.8, 0.8]), x = (-8 + 20 * r(1)) * d, z = (kind === 'dönen' ? 6 + 9 * r(2) : 9 * r(2)) * w; S.dir = [d, -d as 1 | -1]; S.set = null; S.setPhase('play'); S.now = 20;
  for (const p of S.ps) { S.resetPl(p); const [a, b] = S.anchor(p, x, z, !p.team); p.x = a + (r(p.id + 3) - 0.5) * 2; p.z = b + (r(p.id + 25) - 0.5) * 2; p.face = (Math.PI / 2) * S.dir[p.team]; p.think = r(p.id + 47) * 0.2; }
  for (const p of S.ps) if (!p.team && p.idx && S.rules.beyond(p)) p.x = d * (S.rules.line(0) - 0.5);
  const me = S.ps.filter((p) => !p.team && p.role === 'MF').sort((a, b) => hyp(a.x - x, a.z - z) - hyp(b.x - x, b.z - z))[0], back = kind === 'sakla' ? -1 : 1; if (human) S.me.man = me; Object.assign(me, { x, z, face: (Math.PI / 2) * d * back }); S.putBall(x + 0.5 * d * back, z); S.gain(me); S.had = 0; S.wonAt = S.now - 6; return { S, me, d, w };
}
/** one moment, from the first step to the end of the counter */
function moment(kind: Kind, n: number, on: boolean): Look {
  allow(on); const { S, me, d, w } = stage(kind, n), I = newInput(), B = I.through, look = new Look(S, me), hold = Math.round(PRESS.through * 0.55 * 60), c = cost[+on], step = () => { const a = performance.now(); S.step(DT, I); c[0] += performance.now() - a; c[1]++; const off = S.events.some((e) => e.e === 'offside'); S.events.length = 0; return off; }; let pressed = -1, runner = false;
  for (let i = 0; i < HELD && S.phase === 'play' && S.ball.owner === me; i++) {
    for (const f of S.ps) if (f.team) f.cool = 9;
    if (pressed < 0) { const turned = kind === 'dönen' && i > 70, back = n % 3 === 0; I.mx = kind === 'sakla' ? (i % 50 < 12 ? -d : 0) : turned ? (back ? -d : 0) : i % 60 < 42 ? d : 0; I.mz = turned && !back && Math.abs(me.z) < F.HZ - 4 ? w : 0; }
    if (kind === 'oyna') { if (pressed < 0 && i > 30 && i < HELD - 40 && i % EVERY === 0) { const b = look.behind(); if (b) { pressed = i; runner = S.slot[b.q.id]?.run?.way === 'slip'; [I.mx, I.mz] = b.keys; } } const down = pressed >= 0 && i < pressed + hold; B.pressed = down && !B.down; B.released = !down && B.down; B.down = down; B.t = down ? B.t + DT : 0; }
    step(); if (kind !== 'oyna' && S.ball.owner === me) look.step(i);
  }
  I.mx = I.mz = 0; B.down = B.pressed = B.released = false;
  if (kind === 'oyna') { // where it ends up: three seconds are enough for any of them
    let got = false, off = false; if (pressed >= 0) for (let i = 0; i < 180 && S.phase === 'play' && !got && S.ball.owner?.team !== 1; i++) { off = step() || off; got = S.ball.owner?.team === 0 && S.ball.owner !== me; }
    look.add('W basıldı', pressed >= 0); look.add('W arkadaşa ulaştı', got); look.add('W ofsayt', off); if (pressed >= 0) { look.add('basılan W: ulaşan', got); look.add('basılan W: kaçan adama', runner); if (runner) look.add('kaçan adama W: ulaşan', got); } return look;
  }
  if (S.phase !== 'play') return look; // it is lost now: how far do they get with it?
  const thief = S.nearest(1, S.ball.x, S.ball.z, 1), shots = S.stats.shots[1]; let left = F.HX + S.ball.x * d; for (const f of S.ps) f.cool = 0; S.gain(thief, true); for (let i = 0; i < LOST && S.phase === 'play'; i++) { step(); if (S.ball.owner?.team === 1) left = Math.min(left, F.HX + S.ball.x * d); }
  look.add('kontra: kalemize kaç m kaldı', left); look.add('kontra: son 30 m', left < 30); look.add('kontra: şut', S.stats.shots[1] > shots); return look;
}
/** Nobody at the keyboard: where everybody is after eight seconds. A match between two of the computer's sides must not notice that the run exists */
function alone(n: number, on: boolean) { allow(on); const { S } = stage('orta', n, false), I = newInput(); for (let i = 0; i < 480; i++) { S.step(DT, I); S.events.length = 0; } return S.ps.map((p) => [p.x, p.z]).concat([[S.ball.x, S.ball.z]]).join(); }

// ------------------------------------------------------------------ the whole test
const t0 = performance.now(), broken: string[] = [], check = (what: string, ok: boolean, is: string) => { console.log(`  ${ok ? 'tamam' : 'BOZUK'}  ${what.padEnd(66)} ${is}`); if (!ok) broken.push(what); };
const all = (L: Look[]) => { const T: Sums = {}; for (const { sums } of L) for (const k in sums) { const o = (T[k] ??= [0, 0]); o[0] += sums[k][0]; o[1] += sums[k][1]; } return T; }, of = (T: Sums, k: string) => (T[k] ? T[k][0] / (T[k][1] || MOMENTS) : 0), one = (l: Look, k: string) => (l.sums[k] ? l.sums[k][0] / (l.sums[k][1] || 1) : 0);
const two = (a: number, b: number) => `${a.toFixed(2)} -> ${b.toFixed(2)}`;
/** the looks in which a run should have opened something, and the very same ones without it */
function opened(was: Look[], is: Look[], some = (_n: number) => true) { let n = 0, a = 0, b = 0, his = 0; is.forEach((B, i) => { if (B.began < 0 || !some(i)) return; for (let j = B.began + OPEN[0]; j < B.began + OPEN[1]; j++) if (was[i].w[j] !== undefined && B.w[j] !== undefined) { n++; a += +was[i].w[j]; b += +B.w[j]; his += +B.his[j]; } }); n ||= 1; return { was: a / n, is: b / n, his: his / n }; }

const res = {} as Record<Kind, { was: Look[]; is: Look[]; A: Sums; B: Sums }>;
for (const kind of KINDS) {
  const was: Look[] = [], is: Look[] = []; for (let n = 0; n < MOMENTS; n++) { was.push(moment(kind, n, false)); is.push(moment(kind, n, true)); } const A = all(was), B = all(is); res[kind] = { was, is, A, B };
  console.log(`\n${kind.toUpperCase()}, ${MOMENTS} an`.padEnd(46), 'önce   sonra    fark   ±'); for (const k of new Set([...Object.keys(A), ...Object.keys(B)])) {
    const D = was.map((l, i) => one(is[i], k) - one(l, k)), m = D.reduce((a, b) => a + b, 0) / D.length, se = Math.sqrt(D.reduce((a, b) => a + (b - m) ** 2, 0) / D.length / (D.length - 1)); console.log('  ' + k.padEnd(42) + (k.startsWith('kaçış') ? '      -' + of(B, k).toFixed(3).padStart(8) : of(A, k).toFixed(3).padStart(7) + of(B, k).toFixed(3).padStart(8) + (of(B, k) - of(A, k)).toFixed(3).padStart(8) + se.toFixed(3).padStart(7)));
  }
}
const { orta, dönen, sakla, oyna } = res, both = { was: [...orta.was, ...dönen.was], is: [...orta.is, ...dönen.is] }, C = all(both.is), o = opened(orta.was, orta.is), ends = [0, 1].map((e) => opened(orta.was, orta.is, (n) => n % 2 === e)), diff = (r: { A: Sums; B: Sums }, k: string) => of(r.B, k) - of(r.A, k), starts = both.is.filter((l) => l.began >= 0).length;
const lost = (k: string) => (diff(orta, k) + diff(dönen, k)) / 2;
console.log('\nSINIRLAR'); check('kaçışın açtığı an, W: arkaya pas en az 0.2 artar', o.is - o.was >= 0.2, `${two(o.was, o.is)}, kaçan adama ${o.his.toFixed(2)}`); check('  sola ve sağa oynarken de artar', ends.every((e) => e.is > e.was), ends.map((e) => two(e.was, e.is)).join('   '));
check('bütün anda W: arkaya pas artar', diff(orta, 'W: arkaya pas var') > 0, two(of(orta.A, 'W: arkaya pas var'), of(orta.B, 'W: arkaya pas var'))); check('S: önde ve yakında adam 0.1 bile azalmaz', [orta, dönen].every((r) => diff(r, 'S: önde kaç adam') > -0.1 && diff(r, 'S: yakında kaç adam') > -0.1), [orta, dönen].map((r) => `${diff(r, 'S: önde kaç adam').toFixed(3)} / ${diff(r, 'S: yakında kaç adam').toFixed(3)}`).join('   '));
check('topu saklayana yandan destek azalmaz', diff(sakla, 'yanda yakın destek') > -0.02, two(of(sakla.A, 'yanda yakın destek'), of(sakla.B, 'yanda yakın destek'))); check('basılan W arkadaşa daha sık ulaşır, ofsayt artmaz', diff(oyna, 'W arkadaşa ulaştı') >= 0 && diff(oyna, 'W ofsayt') <= 0, `${two(of(oyna.A, 'W arkadaşa ulaştı'), of(oyna.B, 'W arkadaşa ulaştı'))}, ofsayt ${two(of(oyna.A, 'W ofsayt'), of(oyna.B, 'W ofsayt'))}`);
check('kaçış olur, aynı anda tek kişi, hiç ofsaytta değil', starts > 0 && !C['aynı anda iki kaçış'] && !C['kaçış: ofsaytta']?.[0], `${2 * MOMENTS} anın ${starts} tanesinde`); check('çizgide beklemez: kaçış başına 0.3 sn altında', (C['kaçış: çizgide bekler, sn']?.[0] ?? 0) / (starts || 1) < 0.3, ((C['kaçış: çizgide bekler, sn']?.[0] ?? 0) / (starts || 1)).toFixed(2));
check('git gel: an başına en çok 0.15 fazla', lost('geri dönüş') < 0.15, lost('geri dönüş').toFixed(3)); check('kontra: kalemize 2 m\'den fazla yaklaşmaz, şut 0.03\'ten fazla artmaz', lost('kontra: kalemize kaç m kaldı') > -2 && lost('kontra: şut') < 0.03, `${lost('kontra: kalemize kaç m kaldı').toFixed(2)} m, şut ${lost('kontra: şut').toFixed(3)}`);
check('bilgisayar aynı oynar, aynı tohum aynı anı verir', [0, 1, 2, 3, 4, 5].every((n) => alone(n, true) === alone(n, false)) && JSON.stringify(moment('orta', 3, true).sums) === JSON.stringify(orta.is[3].sums), '');
console.log(`\nbir adım ${cost.map(([ms, n]) => ((1000 * ms) / n).toFixed(1)).join(' -> ')} µs, ${((performance.now() - t0) / 1000).toFixed(0)} s, ${broken.length ? `${broken.length} sınır bozuk` : 'bütün sınırlar tamam'}`); process.exitCode = broken.length ? 1 : 0;
