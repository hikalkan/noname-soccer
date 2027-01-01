// node tools/onetwofair.ts [tohum sayısı = 20] [ilk tohum = 490700] - the one-two (src/game/onetwo.ts, WALL in src/game/passing.ts): is anybody better off for being the first or the second side, or for playing to the right or to the left?
// 1. the decision by itself: the same picture for both sides and both ways up has to give the same run and the same man for a tap, to the millimetre
// 2. small rules: he goes up the open side, not into a man and not where somebody else is already; and who gets a tap when the runner is the nearer one of two on the arrow
// 3. two people against each other, eleven against eleven, as in tools/onetwo.ts ('S, bakıp S'), three times:
//    - as it is there: every picture begins at step 0. But a side plans anew only every 14 steps, and the second one always 7 steps after the first (think() in ai.ts), so in every picture the same side is asked at the same moment after the pass
//    - the same clock and the same luck: the second side begins so much later that its turn comes at the same moment, and it has the dice the first one had. What is left now is a matter of who is asked first in a step
//    - any clock: both begin at a step drawn by lot, as in a real match. This is the one that says whether the two are equal
// A picture and the one turned round are one number here, not two: they are no two different games. It changes nothing in the game, and no other test reads it. The exit code is 1 when a check fails.
import { Rng } from '../src/core/math.ts';
import { setsOff } from '../src/game/onetwo.ts';
import { receiver, WALL } from '../src/game/passing.ts';
import { aisle } from '../src/game/runs.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

type Side = 0 | 1; type Way = 1 | -1;
const DT = 1 / 60, TAP = 5, LOOK = 0.2, hyp = Math.hypot, N = Number(process.argv[2] ?? 20), FIRST = Number(process.argv[3] ?? 490700), started = Date.now(); let bad = 0;
if (!(N >= 2) || !(FIRST >= 1)) { console.log('node tools/onetwofair.ts [tohum sayısı, en az 2] [ilk tohum]'); process.exit(1); }
const check = (what: string, ok: boolean, value: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${what.padEnd(66)} ${value}`); };
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / (v.length || 1), se = (v: number[]) => { const m = mean(v); return v.length < 2 ? 0 : Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (v.length - 1) / v.length); };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), key = (a: number) => (Math.round(a / (Math.PI / 4)) * Math.PI) / 4, dist = (p: Pl, q: Pl) => hyp(q.x - p.x, q.z - p.z), way = (p: Pl, q: Pl) => Math.atan2(q.z - p.z, q.x - p.x);
/** a key that is up is exactly 0 */
const clean = (x: number) => (Math.abs(x) < 1e-9 ? 0 : x);
/** both sides, both ways up */
const ALL: [Side, Way][] = [[0, 1], [1, 1], [0, -1], [1, -1]];

// ------------------------------------------------------------------ one picture put up by hand, metres as seen by the side that has the ball
type At = [x: number, z: number, vx?: number, vz?: number];
function stage(side: Side, d: Way) {
  const S = new Sim({ half: 6000, difficulty: 0.76, seed: 11, human: true, seats: [0, 1] }, [0.8, 0.8]); S.dir = (side ? [-d, d] : [d, -d]) as [number, number]; S.set = null; S.setPhase('play'); S.sinceKick = 9;
  const own = S.mates(side), foes = S.mates(1 - side), A = own[7], B = own[8], C = own[6]; S.people.give(S.people.of(side)[0], B);
  const put = (p: Pl, [x, z, vx = 0, vz = 0]: At) => { Object.assign(p, { state: 'move', x: x * d, z: z * d, vx: vx * d, vz: vz * d, face: (d * Math.PI) / 2 }); Object.assign(S.plan[p.id], { x: p.x, z: p.z }); };
  const clear = () => { S.slot.fill(null); own.forEach((p, i) => put(p, [i ? -30 - i : -48, i ? 4 * i - 22 : 0])); foes.forEach((p, i) => put(p, [i ? 44 : 48, i ? 5 * i - 27 : 0])); };
  /** where he goes who has just passed it, seen the same way for all four */
  const goes = () => { S.putBall(A.x, A.z); const r = setsOff(S, A, B, B.x, B.z, S.rules.line(side)); return r && ([r.x * d, r.z * d] as const); };
  /** who gets a tap from B with the arrow at `angle`, while A is on his way to `to` */
  const tap = (angle: number, to: At) => { S.putBall(B.x, B.z); S.slot[A.id] = { x: to[0] * d, z: to[1] * d, k: '', run: { way: 'on', at: S.now, until: S.now + 2, by: B } }; B.face = Math.atan2(Math.cos(angle) * d, Math.sin(angle) * d); const q = receiver(S, B, clean(Math.cos(key(angle))) * d, clean(Math.sin(key(angle))) * d, 'pass', 0.1); S.slot[A.id] = null; return q ? q.idx : -1; };
  return { own, foes, A, B, C, put, clear, goes, tap };
}
const stages = ALL.map(([side, d]) => stage(side, d));

console.log('1. KARAR TEK BAŞINA: aynı resim, iki taraf, iki yön');
{
  const R = new Rng(20270101); let runs = 0, other = 0, taps = 0, wrong = 0; const n = 400;
  for (let i = 0; i < n; i++) {
    const spot = (x0: number, x1: number): At => [R.range(x0, x1), R.range(-28, 28), R.range(-4, 6), R.range(-4, 4)], a = spot(-25, 20), t = R.range(0, 2 * Math.PI), r = R.range(6, 14), b: At = [a[0] + Math.cos(t) * r, Math.max(-30, Math.min(30, a[1] + Math.sin(t) * r))], men = Array.from({ length: 8 }, () => spot(-35, 30)), foes = Array.from({ length: 10 }, () => spot(-20, 40));
    const all = stages.map((s) => { s.clear(); s.own.filter((p) => p.idx && p !== s.A && p !== s.B).forEach((p, k) => s.put(p, men[k])); s.foes.filter((p) => p.idx).forEach((p, k) => s.put(p, foes[k])); s.put(s.A, a); s.put(s.B, b); const to = s.goes(); return { to, q: s.tap(Math.atan2(a[1] - b[1], a[0] - b[0]), to ? [to[0], to[1]] : [a[0] + 8, a[1]]) }; }), one = all[0];
    if (one.to) runs++; if (one.q >= 0) taps++; if (all.some(({ to }) => !to !== !one.to || (to && one.to && hyp(to[0] - one.to[0], to[1] - one.to[1]) > 1e-3))) other++; if (all.some(({ q }) => q !== one.q)) wrong++;
  }
  check('aynı koşu: iki taraf, iki yön', runs > n / 4 && !other, `${n} resim, ${runs} koşu, ${other} farklı`); check('kısa pas aynı adama: iki taraf, iki yön', taps > n / 2 && !wrong, `${taps} pas, ${wrong} farklı`);
}

console.log('\n2. KÜÇÜK KURALLAR, dördünde de');
{
  // A has played it to B six metres in front of him. Straight on he would run into him, so it is the left or the right, and the two are the same but for one man
  const side = (who: 'foe' | 'mate', z: number) => stages.map((s) => { s.clear(); s.put(s.A, [0, 0]); s.put(s.B, [6, 0]); if (who === 'foe') s.put(s.foes[5], [13, 9 * z]); else s.put(s.C, [11, 9 * z]); return (s.goes()?.[1] ?? 0) * z; }), show = (v: number[]) => v.map((x) => x.toFixed(1)).join(', ');
  for (const [who, what] of [['foe', 'önü rakiple kapalı yana değil, açık yana koşar'], ['mate', 'arkadaşının olduğu yana değil, öbür yana koşar']] as const) { const v = [...side(who, 1), ...side(who, -1)]; check(what, v.every((x) => x < -2), `${show(v)} m (eksi = açık yan)`); }
  // WALL.SHARED is for somebody nearer to the ball. With the runner as the nearer one it must make no difference, wherever a rival stands
  const SHARED = WALL.SHARED, ask = (a: At, c: At, f: At | null) => stages.map((s) => { s.clear(); s.put(s.A, [a[0], a[1], 7]); s.put(s.B, [0, 0]); s.put(s.C, c); if (f) s.put(s.foes[5], f); return s.tap(0, [a[0] + 9, a[1]]); }), both = (a: At, c: At, f: At | null) => { const now = ask(a, c, f); WALL.SHARED = WALL.WORTH; const full = ask(a, c, f); WALL.SHARED = SHARED; return now.every((q, i) => q === full[i]); };
  let same = 0, n = 0; for (let x = 4; x <= 16; x += 2) for (let z = -6; z <= 6; z += 1.5) { n++; same += +both([7, 0.5], [12.5, -1], [x, z]); } check('koşan iki kişinin yakınıysa payı eksilmez', same === n, `${same} / ${n} rakip yeri`);
  const far = ask([15, 1], [7, -1.5], null); check('koşan uzaktakiyse kısa pas yakındakine', far.every((q) => q === 6), far.map((q) => (q === 7 ? 'koşan' : q === 6 ? 'öteki' : 'başkası')).join(', '));
}

// ------------------------------------------------------------------ two people against each other
interface Scene { seed: number; d: Way; u: number; w: number; side: Side; /** the step it begins at */ tick: number; /** each side has the dice of the other one */ swap: boolean }
/** `print` = every step of it: the same number = the same game */
interface Deed { print: number; asked: boolean; net: number; runs: number; right: number; got: number; kept: number }
const press = (I: Input, k: BtnName | '') => { for (const b of BTNS) { const q = I[b], on = b === k; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : 0; q.down = on; } };
const point = (I: Input, a: number | null) => { I.mx = a === null ? 0 : clean(Math.cos(key(a))); I.mz = a === null ? 0 : clean(Math.sin(key(a))); };
function field(c: Scene): Sim {
  const S = new Sim({ half: 6000, difficulty: [0.45, 0.76, 0.95][c.seed % 3], seed: c.seed, human: true, style: STYLES[c.seed % 5], seats: [0, 1] }, [0.8, 0.8]), x = c.u * c.d, z = c.w * c.d; S.dir = (c.side ? [-c.d, c.d] : [c.d, -c.d]) as [number, number]; S.tick = c.tick; S.set = null; S.setPhase('play'); S.sinceKick = 9;
  if (c.swap) for (let i = 0; i < 11; i++) { const p = S.ps[i], q = S.ps[i + 11]; [p.ph, q.ph] = [q.ph, p.ph]; [p.think, q.think] = [q.think, p.think]; }
  for (const p of S.ps) { const own = p.team === c.side; S.resetTo(p); [p.x, p.z] = S.anchor(p, x, z, own); const X = p.x - x, Z = p.z - z, l = hyp(X, Z) || 1; if (!own && p.idx && l < 6) { p.x = x + (X / l) * 6; p.z = z + (Z / l) * 6; } p.face = Math.atan2(x - p.x, z - p.z); S.plan[p.id].x = p.x; S.plan[p.id].z = p.z; }
  const a = S.nearest(c.side, x, z, 1); Object.assign(a, { x: x - c.d * 0.5, z, face: (c.d * Math.PI) / 2 }); S.putBall(x, z); S.ball.lastTeam = c.side; S.people.give(S.people.of(c.side)[0], a); S.gain(a, true); S.events.length = 0; return S;
}
/** somebody he would play it to, as in tools/onetwo.ts */
function free(S: Sim, p: Pl): Pl | null {
  const d = S.dir[p.team], foe = 1 - p.team, men = S.mates(p.team).filter((q) => q !== p && q.idx && q.state === 'move' && !S.rules.beyond(q) && dist(p, q) > 5 && dist(p, q) < 16 && Math.abs(wrap(way(p, q) - key(way(p, q)))) < 0.3 && S.space(q.x, q.z, foe) > 2 && aisle(S, S.ball.x, S.ball.z, q.x, q.z, foe) > 1.5);
  return men.filter((q) => S.mates(p.team).every((o) => o === q || o === p || dist(p, o) > dist(p, q) * 1.6 || Math.abs(wrap(way(p, o) - key(way(p, q)))) > 0.6)).sort((q, o) => (o.x - q.x) * d)[0] ?? null;
}
/** a tap to somebody near, the arrow on the man who has passed, a look, a tap back to him, and a second up the pitch */
function play(c: Scene): Deed | null {
  const S = field(c), a = S.people.of(c.side)[0].man, I = [newInput(), newInput()], { d } = c, up = d > 0 ? 0 : Math.PI, D: Deed = { print: 1, asked: false, net: 0, runs: 0, right: 0, got: 0, kept: 0 }; let b: Pl | null = null, gone = -1, x0 = 0, held = 0, sent = false;
  const go = (angle: number | null, k: BtnName | '' = '') => { I.forEach((J, i) => { point(J, i === c.side ? angle : null); press(J, i === c.side ? k : ''); }); S.events.length = 0; S.step(DT, I); D.print = Math.imul(D.print ^ Math.round(S.ball.x * 1e4) ^ Math.imul(Math.round(S.ball.z * 1e4), 31), 0x01000193); };
  for (let i = 0; i < 120 && S.ball.owner === a && !b; i++) { go(i < 24 ? null : up); if (i >= 24 && i % 6 === 0) b = free(S, a); } if (!b || S.ball.owner !== a) return null;
  for (let i = 0; i < 300; i++) {
    const near = S.ball.owner === b && b.ownT >= LOOK; if (gone < 0) go(way(a, b), i < TAP ? 'pass' : ''); else if (sent) go(up); else if (!D.asked && !near) go(way(b, a)); else { if (!D.asked) { D.asked = true; D.runs = +(a.vx * d > 3); } go(way(b, a), held++ < TAP ? 'pass' : ''); }
    for (const e of S.events) if (e.e === 'kick') { if (e.p === a && gone < 0) { gone = i; x0 = a.x; } else if (e.p === b && D.asked && !sent) { sent = true; D.right = +(S.ball.target === a); } }
    const h = S.ball.owner; if (gone < 0 && i > 60) return null; if (S.phase !== 'play' || h?.team === 1 - c.side || (gone >= 0 && !D.asked && h && h !== b && h !== a)) break;
    if (sent && h) { if (h === a) { D.got = 1; D.net = (a.x - x0) * d; for (let n = 0; n < 60 && S.phase === 'play'; n++) go(up); D.kept = +(S.phase === 'play' && (S.ball.owner ?? S.ball.target)?.team === c.side); } break; }
  }
  return gone < 0 ? null : D;
}

console.log(`\n3. İKİ KİŞİ KARŞILIKLI, 11'e 11, S, bakıp S, ${N} tohum x 16 yer x 2 yön, ilk tohum ${FIRST}, 1. taraf / 2. taraf`);
{
  /** 105 steps: 7 more than a whole number of turns of 14, and the ball is read and the ring looked at in the same steps as before */
  const LATER = 105, cells = Array.from({ length: N }, (_, i) => [-22, -8, 6, 18].flatMap((u) => [-20, -7, 7, 20].map((w) => ({ seed: FIRST + i * 16 + Math.round(u + w), u, w })))).flat(), WAYS: Way[] = [1, -1];
  type Cell = (typeof cells)[number]; const deal = (side: Side, tick: (c: Cell) => number, swap = false) => cells.map((c) => WAYS.map((d) => play({ ...c, d, side, tick: tick(c), swap }))), lot = (c: Cell) => Math.floor(new Rng(c.seed * 31 + 7).next() * 210);
  const first = deal(0, () => 0), TRIES: [string, (Deed | null)[][], (Deed | null)[][]][] = [['laboratuvardaki gibi', first, deal(1, () => 0)], ['aynı saat, aynı zar', first, deal(1, () => LATER, true)], ['karışık saat', deal(0, lot), deal(1, lot)]];
  const COLS: [string, (p: Deed) => number, number][] = [['net m', (p) => p.net, 1], ['koşuyor %', (p) => p.runs, 100], ['ok kimdeyse %', (p) => p.right, 100], ['aldı %', (p) => p.got, 100], ['1 sn sonra bizde %', (p) => p.kept, 100]];
  /** the same picture on both sides, one number for the two ways up */
  const apart = (A: (Deed | null)[][], B: (Deed | null)[][], f: (p: Deed) => number) => A.flatMap((L, i) => { const v = L.flatMap((p, k) => { const q = B[i][k]; return p?.asked && q?.asked ? [f(p) - f(q)] : []; }); return v.length ? [mean(v)] : []; }), of = (A: (Deed | null)[][], f: (p: Deed) => number) => mean(A.flat().flatMap((p) => (p?.asked ? [f(p)] : [])));
  const twins = (A: (Deed | null)[], B: (Deed | null)[]) => { const L = A.flatMap((p, i) => { const q = B[i]; return p && q ? [+(p.print === q.print)] : []; }); return `%${Math.round(100 * mean(L))}`; };
  console.log('  ' + ''.padEnd(24) + 'adım adım aynı'.padStart(16) + COLS.map(([h]) => h.padStart(30)).join(''));
  for (const [name, A, B] of TRIES) console.log('  ' + name.padEnd(24) + twins(A.flat(), B.flat()).padStart(16) + COLS.map(([, f, k]) => { const v = apart(A, B, f), m = k * mean(v); return `${(k * of(A, f)).toFixed(1)} / ${(k * of(B, f)).toFixed(1)}, ${m < 0 ? '' : '+'}${m.toFixed(1)} ± ${(k * se(v)).toFixed(1)}`.padStart(30); }).join(''));
  const right = [...first, ...TRIES[0][2]].map((L) => [L[0]]), left = [...first, ...TRIES[0][2]].map((L) => [L[1]]), turned = apart(right, left, (p) => p.net); console.log(`  sağa / sola hücum, iki taraf birlikte, laboratuvardaki gibi, net m: ${of(right, (p) => p.net).toFixed(2)} / ${of(left, (p) => p.net).toFixed(2)} m, fark ${mean(turned).toFixed(2)} ± ${se(turned).toFixed(2)}\n`);
  for (const [name, A, B] of TRIES.slice(1)) for (const [what, f, k] of [COLS[0], COLS[4]]) { const v = apart(A, B, f); check(`${name}: iki taraf eşit, ${what}`, v.length > 20 && Math.abs(mean(v)) <= 3 * se(v) + 1e-9, `fark ${(k * mean(v)).toFixed(2)}, en çok ${(3 * k * se(v)).toFixed(2)}`); }
}
console.log(`\n${bad ? `${bad} HATA` : 'HEPSİ GEÇTİ'}, ${((Date.now() - started) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
