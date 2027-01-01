// node tools/partner.ts [matches] - two people on one side: does a short pass get to the other person when the arrow points at him, and to somebody else when it does not?
// 1. scenes, played through arrows and buttons alone: keys and stick, either seat, four ways round, everybody a little off his place
// 2. whole matches of two people who look for each other: whom a tap leaves for, by the distance between the two, and what becomes of the men they play
// 3. one person, two against each other and the computer alone: the numbers there have to be the same before and after a change that is about two people on one side
// It asks nothing of the game that older versions do not have: run it in both of them and compare. The exit code is 1 when a limit is broken.
import { Rng } from '../src/core/math.ts';
import type { Control } from '../src/game/control.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, DEG = Math.PI / 180, MATCHES = Math.max(1, +(process.argv[2] ?? 12) || 12); let bad = 0;
const head = (t: string) => console.log('\n' + t), check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); };
const pc = (a: number, b: number) => (b ? `%${((100 * a) / b).toFixed(0)}` : '-').padStart(5), mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), num = (x: number, w = 5) => x.toFixed(1).padStart(w);
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), dist = (p: Pl, q: Pl) => Math.hypot(q.x - p.x, q.z - p.z), way = (p: Pl, q: Pl) => Math.atan2(q.z - p.z, q.x - p.x);
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
/** keys know eight ways, and a key that is up is 0, not nearly 0 */
const eighth = (a: number) => (Math.round(a / (45 * DEG)) * 45) * DEG, clean = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x);
/** the arrow, as an angle from +x towards +z; null = none */
const point = (I: Input, a: number | null, keys: boolean) => { const w = a === null ? 0 : keys ? eighth(a) : a; I.mx = a === null ? 0 : clean(Math.cos(w)); I.mz = a === null ? 0 : clean(Math.sin(w)); };

// ------------------------------------------------------------------ 1. scenes
/** x = towards the goal, z = across, metres from the man on the ball; vx, vz = as he runs, m/s */
type Man = readonly [x: number, z: number, vx?: number, vz?: number];
interface Scene {
  name: string; /** the partner, the other men of the side (the first one is meant when `to` says so) and the rivals */ mate: Man; others?: Man[]; foes?: Man[]; to?: 'other';
  k?: 'pass' | 'through'; /** steps the button is held */ ticks?: number; /** degrees; without it the arrow points at the partner */ arrow?: number; /** the way he looks */ face?: number; /** arrow and button in the same moment, before he has turned: it has to be the heel */ snap?: true;
  /** he runs that fast to begin with */ run?: readonly [number, number]; /** he runs at his partner and presses when he is that near */ at?: number;
  /** x of the last rival but the keeper */ line?: number; /** the partner lies on the grass */ down?: true; /** the partner taps it back while it is still on its way to him */ back?: true; on?: 'keys' | 'stick';
}
const BEHIND: Man[] = [[11, 0.8]], AROUND: Man[] = [[11, 0.8], [7, 8], [6, -9]];
const SCENES: { title: string; list: Scene[] }[] = [
  { title: 'KISA PAS, AYNI YÖNDE 11 METREDE BİR ARKADAŞ DAHA', list: [1, 1.2, 1.5, 1.7, 2.2, 3, 4.5, 7].map((d) => ({ name: `eşi ${d.toFixed(1)} m önünde`, mate: [d, 0] as Man, others: AROUND })) },
  { title: 'KISA AMA ACELESİZ BASIŞ, 0,17 SN', list: [{ name: 'eşi 1,5 m önünde', mate: [1.5, 0], others: AROUND, ticks: 10 }, { name: 'eşi 3 m önünde', mate: [3, 0], others: AROUND, ticks: 10 }] },
  { title: 'EŞİNE DOĞRU KOŞUP BASAR', list: [
    { name: '1,5 metrede basar', mate: [5, 0], others: AROUND, at: 1.5 }, { name: '2,5 metrede basar', mate: [6, 0], others: AROUND, at: 2.5 },
    { name: 'çaprazdaki eşine, 1,6 metrede', mate: [3.5, 3.5], others: [[9, 9], [10, 0]], at: 1.6 }, { name: 'eşi de ona geliyor, 2 metrede', mate: [9, 0, -5, 0], others: AROUND, at: 2 },
  ] },
  { title: 'YAN YANA VE HAREKETLİ', list: [
    { name: 'yan yana koşarken, 1,6 m', mate: [0, 1.6, 5.8, 0], others: [[8, 8], [1, 12]], run: [5.8, 0] }, { name: 'yan yana koşarken, 2,5 m', mate: [0, 2.5, 5.8, 0], others: [[8, 8], [1, 12]], run: [5.8, 0] }, { name: 'yan yana koşarken, 4 m', mate: [0, 4, 5.8, 0], others: [[8, 9], [1, 13]], run: [5.8, 0] },
    { name: 'eşi önünden çapraz geçer', mate: [3.5, -1.8, 0, 5.5], others: BEHIND }, { name: 'eşi ileri koşar', mate: [3, 0.5, 5.8, 0], others: [[12, 1]] }, { name: 'eşi topa gelir', mate: [6, 0, -5, 0], others: BEHIND },
    { name: 'verkaç: eşi ilk dokunuşta geri verir', back: true, mate: [4, 0], others: AROUND }, { name: 'ara pas, ileri koşan eşine', k: 'through', mate: [4, 1, 5.8, 0], others: [[13, 1.5]] },
  ] },
  { title: 'RAKİP VE VÜCUT YÖNÜ', list: [
    { name: 'eşinin sırtında rakip', mate: [2.5, 0], others: AROUND, foes: [[3.9, 0.3]] }, { name: 'pası verenin yanında rakip', mate: [2, 0], others: AROUND, foes: [[-0.3, 1.5]] },
    { name: 'eşi arkasında, 3 m (topuk)', mate: [-3, 0], others: [[-11, 0.8]], face: 0, snap: true }, { name: 'eşi arkasında, 3 m (dönerek)', mate: [-3, 0], others: [[-11, 0.8]], face: 0 }, { name: 'eşi arkasında, 1,5 m (dönerek)', mate: [-1.5, 0], others: [[-11, 0.8]], face: 0 }, { name: 'eşi yanında, 1,5 m', mate: [0, 1.5], others: [[0.8, 11]], face: 0 },
  ] },
  { title: 'BİLEREK BAŞKASINA', list: [
    { name: 'ok başkasında, eşi 1,5 m yanda', to: 'other', mate: [0, 1.5], others: [[10, 0]], arrow: 0 }, { name: 'ok çaprazdakinde, eşi 2,5 m önde', to: 'other', mate: [2.5, 0], others: [[8, 8]], arrow: 45 }, { name: 'çubuk uzaktakinde, eşi 3 m, 35° yanda', to: 'other', mate: [2.5, 1.7], others: [[10, 0]], arrow: 0, on: 'stick' },
    { name: 'kısa basış: 9 metredeki, eşi onun 6 m arkasında', to: 'other', mate: [15, 0.5], others: [[9, 0]] }, { name: 'uzun basış: eşinin arkasındaki', to: 'other', mate: [3, 0], others: [[20, 0.5]], ticks: 24 }, { name: 'orta basış: eşinin arkasındaki', to: 'other', mate: [2, 0], others: [[16, 0.5]], ticks: 17 }, { name: 'uzun ara pas: eşinin arkasındaki', to: 'other', k: 'through', mate: [2.5, 0], others: [[18, 0.5, 3, 0]], ticks: 24 },
    { name: 'eşi ofsaytta: yandaki', to: 'other', mate: [5, 0], others: [[2.5, 2.4]], arrow: 0, line: 3 }, { name: 'eşi yerde: arkasındaki', to: 'other', mate: [2.5, 0], others: BEHIND, arrow: 0, down: true },
  ] },
];
const OTHERS = [6, 8, 10], FOES = [6, 7, 3], WARM = 10, TRIES = 5, TURNS = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
interface Played { /** whom the ball left for: his partner, the first of the others, anybody else, or not at all */ to: 'mate' | 'other' | 'else' | 'none'; /** the one who is meant has it */ got: boolean; /** both play whom they should */ kept: boolean; heel: boolean; /** m/s: off the boot, as it comes up to the one who takes it, and as he runs then */ v: number; comes: number; runs: number; /** seconds from the press until it is there */ t: number; /** the furthest anything has gone in one step, m: the ball, a man */ ball: number; man: number }
function play(c: Scene, seed: number, seat: number, [sx, sz]: readonly [number, number], keys: boolean): Played {
  const R = new Rng(seed), s = new Sim({ half: 6000, difficulty: 0.76, seed: 11, human: true, seats: [0, 0] }, [0.8, 0.8]), C = s.people.all, I = [newInput(), newInput()], X = c.line === undefined ? -8 : 10 /* nobody is offside in his own half */, n = (c.snap ? 2 : c.ticks ?? 5) + R.int(-1, 1), k = c.k ?? 'pass';
  s.dir = [sx, -sx]; s.set = null; s.setPhase('play'); s.sinceKick = 1; for (const q of s.ps) { s.resetTo(q); q.off = !!q.idx; q.x = (q.team ? 49 : -49) * sx; q.z = 0; q.think = 1e9; }
  const put = (id: number, [x, z, vx = 0, vz = 0]: Man, off = 0) => Object.assign(s.ps[id], { off: false, x: (X + x + R.range(-off, off)) * sx, z: (z + R.range(-off, off)) * sz, vx: vx * sx, vz: vz * sz, state: 'move', cool: 0 });
  const turn = (x: number, z: number) => Math.atan2(z * sz, x * sx), look = (q: Pl, a: number) => { q.face = Math.atan2(Math.cos(a), Math.sin(a)); };
  const p = put(7, [0, 0, ...(c.run ?? [])]), m = put(9, c.mate, 0.1), cast = [...(c.others ?? []).map((q, i) => [put(OTHERS[i], q, 0.4), q] as const), ...(c.foes ?? []).map((q, i) => [put(11 + FOES[i], q, 0.1), q] as const)].map(([q, [, , vx = 0, vz = 0]]) => ({ q, x: q.x, z: q.z, vx: vx * sx, vz: vz * sz }));
  const other = cast[0]?.q, runs = (q: Pl) => (Math.hypot(q.vx, q.vz) > 1 ? Math.atan2(q.vz, q.vx) : null), mine = runs(p), his = runs(m), aim = () => (c.arrow === undefined ? way(p, m) : turn(Math.cos(c.arrow * DEG), Math.sin(c.arrow * DEG)));
  look(p, c.face !== undefined ? turn(Math.cos(c.face * DEG), Math.sin(c.face * DEG)) : mine ?? aim()); look(m, his ?? way(m, p));
  /** two of either side far away from it all: they make the line for offside */ const guard = () => { for (const t of [0, 1]) for (const i of [1, 4]) Object.assign(s.ps[t * 11 + i], { off: false, x: (t ? (c.line === undefined ? 48.5 : X + c.line) : -48.5) * sx, z: i === 1 ? -31 : 31, vx: 0, vz: 0, state: 'move', cool: 9 }); }; guard();
  C[seat].man = p; C[1 - seat].man = m; s.putBall(p.x + Math.sin(p.face) * 0.5, p.z + Math.cos(p.face) * 0.5); s.ball.lastTeam = 0; s.gain(p); s.now += 1; s.events.length = 0;
  const out: Played = { to: 'none', got: false, kept: true, heel: false, v: 0, comes: 0, runs: 0, t: 0, ball: 0, man: 0 }; let press = c.at ? 1e9 : 0, struck = false, since = -1 /* steps after the strike */, back = false;
  for (let i = -WARM; i < 240; i++) {
    if (c.at && press > i && dist(p, m) <= c.at) press = i; const [J, K] = [I[seat], I[1 - seat]], turned = !!c.at || i >= press - (c.snap ? 0 : 3); if (c.at && press === 1e9 && i > 120) break;
    point(J, struck ? null : turned ? aim() : mine, keys); point(K, c.down ? null : his, keys); hold(J, k, i >= press && i < press + n); if (c.down) Object.assign(m, { state: 'down', clip: 'fall', t: 0.5, lock: 9, vx: 0, vz: 0 });
    if (!struck) for (const { q, x, z, vx, vz } of cast) { const t = (i + WARM) * DT; Object.assign(q, { x: x + vx * t, z: z + vz * t, vx, vz, wx: 0, wz: 0, state: 'move' }); }
    if (c.back && struck) { since++; point(K, way(m, p), keys); hold(K, 'pass', since >= 1 && since < 6); }
    const b = s.ball, was = [b.x, b.z, p.x, p.z, m.x, m.z], { vx, vz } = b; s.step(DT, I); guard(); out.ball = Math.max(out.ball, Math.hypot(b.x - was[0], b.z - was[1])); out.man = Math.max(out.man, Math.hypot(p.x - was[2], p.z - was[3]), Math.hypot(m.x - was[4], m.z - was[5]));
    if (!struck && s.events.some((e) => e.e === 'kick' && e.p === p)) { const t = b.target; struck = true; out.heel = !!p.kick?.heel; out.v =Math.hypot(b.vx, b.vz); out.to = t === m ? 'mate' : t && t === other ? 'other' : 'else'; } if (c.back && s.events.some((e) => e.e === 'kick' && e.p === m)) back = b.target === p; s.events.length = 0;
    // the passer stays who he is, and so does his partner unless the ball is meant for a man nobody plays: that one is his then
    const o = struck ? b.owner : null, due = !c.to ? m : o?.team === 0 ? o : null; if (C[seat].man !== p || (due && C[1 - seat].man !== due)) out.kept = false;
    if (o && !(c.back && o === m)) { out.got = o === (c.to ? other : c.back ? p : m) && back === !!c.back; out.t = (i - press) * DT; out.comes = Math.hypot(vx - o.vx, vz - o.vz); out.runs = Math.hypot(o.vx, o.vz); break; }
  }
  return out;
}
const TOTAL = { n: 0, right: 0, got: 0, kept: 0, ball: 0, man: 0 }, HEELS = { n: 0, done: 0 }, weak: string[] = [];
head('1. SAHNELER  (doğru adama çıkan pas; onun aldığı; ikisinin de adamında kaldığı; m/s: ayaktan çıkış, alana göre geliş, alanın koşusu; basıştan topun varışına geçen süre)');
for (const { title, list } of SCENES) {
  console.log(`  ${title.padEnd(52)}   tuş  çubuk   aldı  kaldı çıkış geliş  koşu     sn`);
  list.forEach((c, id) => {
    const all: Record<'keys' | 'stick', Played[]> = { keys: [], stick: [] }; for (const on of ['keys', 'stick'] as const) if (!c.on || c.on === on) for (let t = 0; t < TRIES; t++) for (const turn of TURNS) for (const seat of [0, 1]) all[on].push(play(c, 100 * id + t, seat, turn, on === 'keys'));
    const A = [...all.keys, ...all.stick], right = (L: Played[]) => L.filter((r) => r.to === (c.to ?? 'mate')).length, got = A.filter((r) => r.got).length, kept = A.filter((r) => r.kept).length, there = A.filter((r) => r.got);
    for (const r of A) if (c.snap) { HEELS.n++; if (r.heel && r.got) HEELS.done++; } TOTAL.n += A.length; TOTAL.right += right(A); TOTAL.got += got; TOTAL.kept += kept; TOTAL.ball = Math.max(TOTAL.ball, ...A.map((r) => r.ball)); TOTAL.man = Math.max(TOTAL.man, ...A.map((r) => r.man)); if (right(A) < A.length * 0.95) weak.push(`${c.name} ${pc(right(A), A.length).trim()}`);
    console.log(`    ${c.name.padEnd(50)} ${pc(right(all.keys), all.keys.length)}  ${pc(right(all.stick), all.stick.length)}  ${pc(got, A.length)}  ${pc(kept, A.length)} ${num(mean(A.filter((r) => r.to !== 'none').map((r) => r.v)))} ${num(mean(there.map((r) => r.comes)))} ${num(mean(there.map((r) => r.runs)))}  ${mean(there.map((r) => r.t)).toFixed(2).padStart(5)}`);
  });
}
check('her sahnede pas en az %95 kastedilen adama çıkar', !weak.length, weak.length ? weak.join('; ') : `${TOTAL.right}/${TOTAL.n}`); check('onu alan da odur', TOTAL.got >= TOTAL.n * 0.95, `${TOTAL.got}/${TOTAL.n}`); check('pas kimseyi keyfince başka adama atmaz', TOTAL.kept >= TOTAL.n * 0.98, `${TOTAL.kept}/${TOTAL.n}`);
check('arkasındaki eşine dönmeden topukla verir', HEELS.done >= HEELS.n * 0.95, `${HEELS.done}/${HEELS.n}`); check('ne top ne oyuncu sıçrar', TOTAL.ball < 0.45 && TOTAL.man < 0.18, `bir adımda top en çok ${TOTAL.ball.toFixed(2)} m, oyuncu ${TOTAL.man.toFixed(2)} m`);

// ------------------------------------------------------------------ 2. matches
/** what a hand has in mind: the ball for that man, and why he was chosen */
interface Plan { from: Pl; to: Pl; kind: 'mate' | 'other'; /** steps since he has made up his mind, how long he holds the button */ n: number; ticks: number }
/** Somebody who looks for his partner: with the ball he often taps it to him, without it he stays near the man who has it. Everything goes through arrows and buttons */
class Hand {
  I = newInput(); plan: Plan | null = null; private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 40; private spot = [2, 3]; private keys: boolean;
  constructor(seed: number, keys: boolean) { this.R = new Rng(seed); this.keys = keys; }
  private press(k: BtnName, n: number) { this.key = k; this.left = n; this.wait = n + 14; }
  /** whom he would like to give it to now. Somebody else only when the arrow for him leaves no doubt: nobody else is that way, and the partner is well beside it */
  private choose(s: Sim, me: Control): Plan | null {
    const p = me.man, m = me.mate?.man, R = this.R, free = (q: Pl) => q !== p && q.idx > 0 && q.state === 'move' && !s.rules.beyond(q); if (m && free(m) && dist(p, m) < 16 && R.chance(0.7)) return { from: p, to: m, kind: 'mate', n: 0, ticks: R.int(4, 6) };
    const men = s.mates(p.team).filter((q) => q !== m && free(q) && dist(p, q) > 6 && dist(p, q) < 16), arrow = (q: Pl) => (this.keys ? eighth(way(p, q)) : way(p, q)), off = (q: Pl, a: number) => Math.abs(wrap(way(p, q) - a));
    const clear = men.filter((q) => { const a = arrow(q); return off(q, a) < 0.25 && !(m && dist(p, m) < 25 && off(m, a) < 0.75) && s.mates(p.team).every((o) => o === q || o === p || !o.idx || dist(p, o) > 30 || off(o, a) > 0.6); }); return clear.length ? { from: p, to: R.pick(clear), kind: 'other', n: 0, ticks: R.int(4, 6) } : null;
  }
  step(s: Sim, me: Control): Input {
    const { I, R } = this, p = me.man, b = s.ball, d = s.dir[me.team], gx = s.goalX(me.team), own = b.owner === p, set = s.set?.taker === p, mate = me.mate?.man, dg = Math.hypot(gx - p.x, p.z); let x = b.x + b.vx * 0.25 - p.x, z = b.z + b.vz * 0.25 - p.z; this.wait--;
    if (this.plan && (!own || this.plan.from !== p || p.state !== 'move' || s.phase !== 'play')) this.plan = null; I.sprint = Math.sin(s.now * 0.9 + p.id) > 0.2;
    if (own || set) { x = gx - d * 5 - p.x; z = -p.z * (dg < 30 ? 1 : 0.2); if (Math.sin(s.now * 1.7 + p.id) > 0.6) z += 9; } else if (mate && b.owner === mate) { if (R.chance(0.01)) this.spot = [R.range(-2, 5), (R.chance(0.5) ? 1 : -1) * R.range(1.2, 8)]; x = mate.x + this.spot[0] * d - p.x; z = mate.z + this.spot[1] - p.z; if (Math.hypot(x, z) < 0.6) x = z = 0; }
    if (s.pk && s.phase !== 'play') { x = 0; z = Math.sin(s.now * 3 + p.id); if (s.pk.taker === p && !this.key && this.wait < 0 && s.phaseT > 0.7) this.press('shoot', 31); }
    else if (!this.key && this.wait < 0 && !this.plan) {
      if (set && s.phase !== 'play') this.press(s.set!.kind === 'corner' ? 'lob' : 'pass', R.int(4, 20)); else if (own && !p.idx) this.press('pass', 8); else if (own && dg < 20) this.press('shoot', R.int(14, 40)); else if (own && p.ownT > 0.25 && R.chance(0.06)) this.plan = this.choose(s, me);
      else if (!own && b.owner && b.owner.team !== me.team && Math.hypot(x, z) < 3 && R.chance(0.08)) this.press('tackle', R.int(3, 30)); else if (!own && b.owner?.team !== me.team && R.chance(0.004)) this.press('change', 3);
    }
    if (this.plan) { const P = this.plan; x = P.to.x - p.x; z = P.to.z - p.z; if (P.n++ === 8) this.press('pass', P.ticks); }
    point(I, Math.hypot(x, z) < 0.05 ? null : Math.atan2(z, x), this.keys); if (--this.left < 0) this.key = ''; for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
}
const usher = (s: Sim) => { if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf(); };
const match = (seed: number, seats: readonly Side[], human = true) => new Sim({ half: 60, difficulty: [0.45, 0.76, 0.95][seed % 3], seed, human, draw: true, style: STYLES[seed % 5], seats }, [0.8, 0.84]);
/** a tap, from the step in which the button goes down */
interface Tap { by: number; from: Pl; to: Pl; kind: Plan['kind']; D: number; n: number; left: boolean; right: boolean }
interface Row { n: number; right: number; got: number; lost: number; /** the partner was thrown over to another man because the ball did not leave for his own */ thrown: number; /** he had to change although it was meant for him and left for him, or the passer had to */ moved: number }
const row = (): Row => ({ n: 0, right: 0, got: 0, lost: 0, thrown: 0, moved: 0 }), EDGES = [1.8, 4, 8, 16], NAMES = ['1,8 metreden yakın', '1,8 - 4 m', '4 - 8 m', '8 - 16 m'], near = NAMES.map(row), aside = row(); let never = 0, finished = 0, /** the arrow showed somebody else and the partner got it all the same */ pulled = 0;
head(`2. MAÇLAR  (${MATCHES} tam maç, P1 tuşlarla, P2 çubukla; ikisi birbirini arar)`);
for (let g = 0; g < MATCHES; g++) {
  const s = match(400 + g, [0, 0]), C = s.people.all, hands = [new Hand(g * 7 + 1, true), new Hand(g * 7 + 2, false)]; let tap: Tap | null = null; s.setPhase('kickoff');
  for (let n = 0; n < 60 * 400 && s.phase !== 'full'; n++) {
    const I = C.map((c, i) => hands[i].step(s, c)), men = C.map((c) => c.man);
    hands.forEach((h, by) => { const P = h.plan; if (P && P.n === 9 && h.I.pass.pressed) tap = { by, from: P.from, to: P.to, kind: P.kind, D: dist(P.from, P.to), n, left: false, right: false }; });
    s.step(DT, I); const T = tap as Tap | null, b = s.ball;
    if (T) {
      const o = T.kind === 'other' ? aside : near[EDGES.findIndex((e) => T.D < e)] ?? near[3], other = 1 - T.by;
      if (!T.left && s.events.some((e) => e.e === 'kick' && e.p === T.from)) { T.left = true; T.right = b.target === T.to; o.n++; if (T.right) o.right++; else if (T.kind === 'mate' && C[other].man !== men[other]) o.thrown++; else if (T.kind === 'other' && b.target === men[other]) pulled++; if (T.right && (C[T.by].man !== T.from || (T.kind === 'mate' && C[other].man !== T.to))) o.moved++; }
      if (T.left && b.owner) { if (b.owner === T.to) o.got++; else if (b.owner.team) o.lost++; tap = null; } else if (s.phase !== 'play' || n - T.n > 240) { if (!T.left) never++; tap = null; } else if (!T.left && (b.owner !== T.from || n - T.n > 70)) { never++; tap = null; }
    }
    s.events.length = 0; usher(s);
  }
  if (s.phase === 'full') finished++;
}
console.log(`  ${'okla eşi istenince, aradaki mesafe'.padEnd(36)}    pas  eşine   aldı  rakip  eşi başka adama atıldı`); near.forEach((o, i) => console.log(`    ${NAMES[i].padEnd(34)} ${String(o.n).padStart(6)}  ${pc(o.right, o.n)}  ${pc(o.got, o.n)}  ${pc(o.lost, o.n)}  ${o.thrown}`)); console.log(`    ${'ok açıkça başkasını gösterince: ona'.padEnd(34)} ${String(aside.n).padStart(5)}  ${pc(aside.right, aside.n)}  ${pc(aside.got, aside.n)}  ${pc(aside.lost, aside.n)}`);
const close = [near[0], near[1], near[2]], sum = (k: keyof Row, L: Row[] = close) => L.reduce((a, o) => a + o[k], 0);
check('maçlar biter', finished === MATCHES, `${finished}/${MATCHES}, ${never} basışta vuruşa zaman kalmadı`); check('8 metreden yakındaki eşe giden pas', sum('n') > 5 * MATCHES && sum('right') >= sum('n') * 0.93, `${sum('right')}/${sum('n')}`); check('ona çıkan pas ona varır', sum('got') >= sum('n') * 0.85, `${sum('got')}/${sum('n')}, rakibe ${sum('lost')}`);
check('ok başkasını gösterince başkasına gider', aside.n > MATCHES && aside.right >= aside.n * 0.9, `${aside.right}/${aside.n}, ${pulled} kez eşine`); check('pası veren de alan da kendi adamında kalır', sum('moved', [...near, aside]) === 0, `${sum('moved', [...near, aside])} kez değişti`);

// ------------------------------------------------------------------ 3. everybody else
head('3. TEK KİŞİ, KARŞILIKLI, BİLGİSAYAR  (değişiklikten önce ve sonra aynı sayılar çıkmalı)');
for (const [name, seats, human] of [['tek kişi', [0], true], ['karşılıklı', [0, 1], true], ['bilgisayar', [0], false]] as const) {
  const prints: string[] = []; for (let g = 0; g < 4; g++) {
    const s = match(800 + g, seats, human), hands = [new Hand(g * 5 + 1, true), new Hand(g * 5 + 2, false)]; let h = 2166136261; const add = (v: number) => { h = Math.imul(h ^ Math.round(v * 1e6), 16777619) >>> 0; }; s.setPhase('kickoff');
    for (let n = 0; n < 60 * 400 && s.phase !== 'full'; n++) { s.step(DT, human ? s.people.all.map((c, i) => hands[i].step(s, c)) : newInput()); s.events.length = 0; const b = s.ball; for (const v of [b.x, b.y, b.z, b.vx, b.vz, s.rng.s, s.score[0], s.score[1]]) add(v); for (const c of s.people.all) { add(c.man.id); add(c.aimAt?.id ?? -1); } for (const p of s.ps) { add(p.x); add(p.z); add(p.face); } usher(s); }
    prints.push(`${h.toString(16).padStart(8, '0')} ${s.score.join('-')}`);
  }
  console.log(`    ${name.padEnd(12)} ${prints.join('   ')}`);
}

console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
