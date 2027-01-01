// node tools/throwspace.ts - taç atanın yeri: top elinden çıkana dek kimse onu itemez, koşan içinden değil yanından geçer, sonra herkes gibi itilir. ÖNCE = aynı sim.ts, yalnız bu kural olmadan. Aynı tohumla hep aynı sonuç
// 1. bildirilen maç, tohum 530029: takım arkadaşı elinde top olan atıcıya koşuyor. Oyun değişince o çarpışma bu maçta doğmayabilir, o zaman YOK yazar
// 1b. aynı çarpışma her sürümde: herkes dizilişte, rakipten çıkan top, kuralın verdiği taç, kişinin ve bilgisayarın kendi koşusu, 1. ile aynı sınırlar
// 2. iki çizgi, iki takım; kişinin oynadığı arkadaş, bilgisayarın arkadaşı, rakip; beş yönden, tam üstüne ve biraz yanına
// 3. top çıkınca kural biter, yanından geçeni hiç ilgilendirmez
// 4. eşlenik maçlar: elinde top olan atıcıya kimse dayanmadıkça bit bit aynı
import { registerHooks } from 'node:module';
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type BtnName, type Input, type Pl } from '../src/game/types.ts';

const T0 = Date.now(), DT = 1 / 60, hyp = Math.hypot; let bad = 0;
/** he stands that far behind the line, and the ball is that far in front of him; as near as two of one side and two rivals get to each other. Metres */
const HEELS = 0.32, HANDS = 0.1, MATES = 0.95, FOES = 0.8;
const ok = (name: string, good: boolean, note = '') => { if (!good) bad++; console.log(`  ${good ? 'ok  ' : 'HATA'} ${name.padEnd(58)} ${note}`); }, cm = (m: number) => `${(m * 100).toFixed(1)} cm`, most = (L: number[]) => Math.max(...L), least = (L: number[]) => Math.min(...L);
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };
const RULE = 'if (T && (a === T || b === T)) { this.pullUp(a === T ? b : a, T, rr, dt); continue; }';
registerHooks({ load: (url, c, next) => { const r = next(url, c); if (!url.endsWith('/sim.ts?before')) return r; const source = String(r.source); if (source.split(RULE).length !== 2) throw Error('sim.ts: kural bulunamadı: ' + RULE); return { ...r, source: source.replace(RULE, '') }; } });
const Before = ((await import('../src/game/sim.ts?before' as string)) as { Sim: typeof Sim }).Sim;

/** one throw-in, from the step in which he has the ball until it leaves him. Metres */
interface Throw {
  by: Pl; /** his place */ x: number; z: number; /** how far he was moved from it, across the line and along it, and how far off it the ball has left him */ out: number; along: number; off: number; /** thrown, and after how many steps */ done: boolean; steps: number;
  /** how near anybody came to him, who, and for how many steps they touched */ near: number; who: Pl | null; touched: number; /** the most somebody beside him moved in one step, and by how much that changed his speed, m/s */ step: number; jolt: number;
}
/** `step` after every step of the match, while its events are still there. In the step of the release he is free again, so the man himself is looked at up to the one before */
function watch(S: Sim) {
  const all: Throw[] = [], copy = () => S.ps.map(({ x, z, vx, vz, state }) => ({ x, z, vx, vz, state })); let t: Throw | null = null, was = copy();
  return { all, step() {
    const s = S.set, on = S.phase === 'setpiece' && s?.kind === 'throwin', first = !t; if (t && !on) { t.done = S.events.some((e) => e.e === 'kick' && e.kind === 'throwin'); if (t.done) t.off = hyp(S.ball.x - t.x, S.ball.z - t.z + Math.sign(t.z) * HANDS); t = null; }
    if (on && first) all.push((t = { by: s.taker, x: s.x, z: s.z + Math.sign(s.z) * HEELS, out: 0, along: 0, off: 0, done: false, steps: 0, near: 99, who: null, touched: 0, step: 0, jolt: 0 }));
    if (t) {
      t.steps++; t.out = Math.max(t.out, Math.abs(t.by.z - t.z)); t.along = Math.max(t.along, Math.abs(t.by.x - t.x)); let near = 99;
      for (const p of S.ps) if (p !== t.by && !p.off) { const d = hyp(p.x - t.by.x, p.z - t.by.z), q = was[p.id]; near = Math.min(near, d); if (d < t.near) { t.near = d; t.who = p; } if (first || d > 2.4) continue; t.step = Math.max(t.step, hyp(p.x - q.x, p.z - q.z)); if (p.state === 'move' && q.state === 'move') t.jolt = Math.max(t.jolt, hyp(p.vx - q.vx, p.vz - q.vz)); }
      if (near < MATES + 0.02) t.touched++;
    }
    was = copy();
  } };
}
/** he has stood where he belongs, and the ball has left him there */
const firm = (t: Throw) => !t.out && !t.along && t.off < 1e-9;
/** as far as he was dragged in the reported match, and what has become of it: somebody leans on him and he stands */
const dragged = (t?: Throw) => !!t && t.touched > 0 && t.out > 0.7 && t.along > 0.5 && t.off > 0.8, stood = (t?: Throw) => !!t && t.touched > 5 && firm(t);

// ------------------------------------------------------------------ whole matches
/** the hands of tools/territory.ts, so that a seed is the same match here */
class Hand {
  I = newInput(); private R: Rng; private key: BtnName | '' = ''; private left = 0; private wait = 30; constructor(seed: number) { this.R = new Rng(seed); }
  step(s: Sim, team: Side, p: Pl) {
    const { I, R } = this, b = s.ball, gx = s.goalX(team), own = b.owner === p, set = s.set?.taker === p, dg = Math.hypot(gx - p.x, p.z), press = (k: BtnName, n: number) => { this.key = k; this.left = n; this.wait = n + 14; }; let x = own || set ? gx - p.x : b.x + b.vx * 0.25 - p.x, z = own || set ? -p.z * 0.3 : b.z + b.vz * 0.25 - p.z; const l = Math.hypot(x, z) || 1; x /= l; z /= l; I.sprint = Math.sin(s.now + p.id) > -0.3;
    if (!this.key && --this.wait < 0) { if (set && s.phase !== 'play') press(s.set!.kind === 'corner' ? 'lob' : s.set!.kind === 'penalty' ? 'shoot' : 'pass', R.int(6, 28)); else if (own && dg < 22 && R.chance(0.1)) press('shoot', R.int(20, 34)); else if (own && R.chance(0.05)) press(R.pick(['pass', 'pass', 'through', 'lob']), R.int(4, 22)); else if (!own && b.owner && b.owner.team !== team && l < 5 && R.chance(0.08)) press(R.pick(['tackle', 'slide']), R.int(3, 30)); }
    I.mx = x; I.mz = z; if (--this.left < 0) this.key = ''; for (const k of BTNS) hold(I, k, this.key === k); return I;
  }
}
interface Match { seed: number; seats: readonly Side[] | null }
/** from kick-off to the last whistle, yielded after every step while its events are still there */
function* match(Game: typeof Sim, { seed, seats }: Match) {
  const all = seats ?? [0], S = new Game({ half: 70, difficulty: [0.45, 0.76, 0.95, 0.62][seed % 4], seed, human: !!seats, style: STYLES[1 + (seed % 4)], seats: all }, [0.8, 0.8]), hands = all.map((_, i) => new Hand(seed * 7 + i + 1)), none = newInput(); S.setPhase('kickoff');
  for (let n = 0; n < 60 * 4000 && S.phase !== 'full'; n++) { S.step(DT, seats ? S.people.all.map((c, i) => hands[i].step(S, c.team, c.man)) : none); yield S; S.events.length = 0; if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf(); }
}
const throws = (Game: typeof Sim, m: Match) => { let W: ReturnType<typeof watch> | null = null; for (const S of match(Game, m)) (W ??= watch(S)).step(); return W!.all; };

console.log('1. Bildirilen maç, tohum 530029');
{
  const m: Match = { seed: 530029, seats: [0, 0] }, hit = (t: Throw) => t.by.id === 6 && t.who?.id === 5 && t.touched > 0, was = throws(Before, m).find(hit), L = throws(Sim, m), now = L.find(hit), say = (t?: Throw) => (t ? `${cm(t.out)} dışa, ${cm(t.along)} yana, top ${cm(t.off)} öteden` : 'çarpışma yok');
  if (was || now) { ok('eski hata: id5 elinde top olan id6’yı sürükler', dragged(was), say(was)); ok('şimdi aynı çarpışmada kıpırdamaz', stood(now), `${say(now)}; id5 ${now?.touched} adım dibinde, en yakın ${now?.near.toFixed(2)} m`); }
  else console.log('  YOK  id5 ile id6 bugünkü oyunda bu maçta çarpışmıyor, burada ölçülmedi: aynı sınırlarla 1b ölçer');
  ok('bu maçın bütün taçları yerinden atılır', L.length > 0 && L.every(firm), `${L.length} taç`);
}

// ------------------------------------------------------------------ the reported collision, built by hand
/** A match changes with the football, and then a seed no longer leads to the collision. This throw-in does not need one: everybody has his place in the shape, a rival's ball rolls over the line, the rules do the rest and nobody is steered or cleared away.
 *  A person's man runs with the `Hand` of the matches, a computer's man walks back to his place, and the way there leads through the thrower */
type Spot = readonly [number, number];
const PAIRS: { name: string; people: 0 | 1 | 2; /** where the one who runs is when the ball goes out: metres up the pitch from there, and over the line */ from: Spot[] }[] = [
  { name: 'iki kişi', people: 2, from: [[4, -4], [-4, -4], [-7, -2]] },
  { name: 'kişi atar, bilgisayar yürür', people: 1, from: [[-4, 3]] },
  { name: 'ikisi de bilgisayar', people: 0, from: [[-4, 3]] },
];
/** metres from the halfway line, in his own half: from here a computer's man has his place further up, before the throw-in and during it. A person throws after so many steps */
const DEEP = 24, WAITS = 120;
interface Case { people: 0 | 1 | 2; team: Side; side: 1 | -1; half: 1 | 2; seed: number; from: Spot }
interface Meeting { t: Throw; /** the right two have met */ right: boolean; /** how far apart they are when the throw-in begins, and how near anybody else gets to the thrower */ gap: number; third: number }
function meeting(Game: typeof Sim, { people, team, side, half, seed, from }: Case): Meeting {
  const S = new Game({ half: 70, difficulty: 0.76, seed, human: people > 0, style: STYLES[2], seats: people ? Array<Side>(people).fill(team) : undefined }, [0.8, 0.8]);
  if (half === 2) S.nextHalf(); else S.setPhase('kickoff'); for (let i = 0; i < 10; i++) S.step(DT, newInput()); S.setPhase('play');
  // the reported two, id5 and id6. A computer's man has his place on his own wing only: on the other one it is their mirror image
  const d = S.dir[team], x = -DEEP * d, z = side * F.HZ, man = (idx: number) => S.ps[team * 11 + idx], [runner, thrower] = people === 2 || side === -d ? [man(5), man(6)] : [man(8), man(7)], foe = S.ps[(1 - team) * 11 + 6];
  for (const p of S.ps) if (p.idx) [p.x, p.z] = S.anchor(p, x, z, p.team === team);
  Object.assign(thrower, { x: x + 0.9 * d, z: z - side * 0.4 }); Object.assign(runner, { x: x + from[0] * d, z: z + side * from[1] }); [thrower, runner].slice(0, people).forEach((p, i) => S.people.take(S.people.all[i], p));
  Object.assign(S.ball, { x, z: z - side * 0.05, vz: side * 9, last: foe, lastTeam: foe.team }); S.events.length = 0;
  const W = watch(S), I = [newInput(), newInput()], legs = new Hand(seed); let held = 0, gap = 0, third = 99;
  for (let i = 0; i < 600 && !W.all[0]?.done; i++) {
    if (people) hold(I[0], 'pass', held >= WAITS && held < WAITS + 10); if (people === 2) I[1] = legs.step(S, team, runner); S.step(DT, I); W.step(); S.events.length = 0; if (S.phase !== 'setpiece') continue;
    if (!held++) gap = hyp(runner.x - thrower.x, runner.z - thrower.z); for (const p of S.ps) if (p !== thrower && p !== runner) third = Math.min(third, hyp(p.x - thrower.x, p.z - thrower.z));
  }
  const t = W.all[0]; if (!t?.done) throw Error(`taç atılmadı: ${JSON.stringify({ people, team, side, half, seed, from })}`); return { t, right: t.by === thrower && t.who === runner, gap, third };
}
console.log('\n1b. Aynı çarpışma, maçtan bağımsız kurulmuş: iki çizgi, iki takım, iki devre, dört tohum');
for (const { name, people, from } of PAIRS) {
  const L = from.flatMap((from) => ([0, 1] as const).flatMap((team) => ([1, -1] as const).flatMap((side) => ([1, 2] as const).flatMap((half) => [530029, 1, 2, 3].map((seed) => { const c: Case = { people, team, side, half, seed, from }; return { was: meeting(Before, c), now: meeting(Sim, c) }; }))))), both = L.flatMap((s) => [s.was, s.now]), W = L.map((s) => s.was.t), T = L.map((s) => s.now.t);
  console.log(`  ${name}, ${L.length} taç`);
  ok('koşan uzaktan gelir, başka kimse karışmaz', both.every((m) => m.right && m.gap > 1.5 && m.third > 2.4) && L.every((s) => s.was.gap === s.now.gap), `en az ${least(both.map((m) => m.gap)).toFixed(2)} m öteden başlar, üçüncü adam en yakın ${least(both.map((m) => m.third)).toFixed(2)} m`);
  ok('eski hata: her birinde atıcıyı sürükler', W.every(dragged), `en az ${cm(least(W.map((t) => t.out)))} enine, ${cm(least(W.map((t) => t.along)))} boyuna, top ${cm(least(W.map((t) => t.off)))} öteden; en çok ${most(W.map((t) => t.off)).toFixed(2)} m`);
  ok('şimdi aynı çarpışmada kıpırdamaz', T.every(stood) && least(T.map((t) => t.near)) > MATES - 0.01, `en az ${least(T.map((t) => t.touched))} adım dibinde, en yakın ${least(T.map((t) => t.near)).toFixed(2)} m; kayma en çok ${cm(most(T.map((t) => Math.max(t.out, t.along, t.off))))}`);
}

// ------------------------------------------------------------------ somebody runs at him
type Who = 'kişi' | 'arkadaş' | 'rakip'; interface Scene { team: Side; side: 1 | -1; who: Who; /** where he comes from: along the line, into the pitch; and how far beside the man he wants to pass */ from: readonly [number, number]; by: number }
interface Run { t: Throw; /** seconds until he is past him, Infinity = not before the ball has gone */ past: number; /** how far the man is moved in the half second after the release, and the most either of the two moves in one step of it */ after: number; hop: number; /** as far as the one who runs gets in one step at a full sprint, `move` in sim.ts */ sprint: number; /** the way of both, step by step */ way: string }
/** A throw-in with nobody near but the one who runs: a person holds his arrow and sprints, a computer's man has his place behind him and goes there as he always does */
function run(Game: typeof Sim, c: Scene): Run {
  const human = c.who === 'kişi', S = new Game({ half: 600, difficulty: 0.76, seed: 11, human, seats: human ? [c.team, c.team] : undefined }, [0.8, 0.8]), I = [newInput(), newInput()]; S.setPhase('play'); S.dead('throwin', c.team, -4, c.side * F.HZ); for (let i = 0; i < 400 && S.phase !== 'setpiece'; i++) S.step(DT, I);
  const t = S.set!.taker, his = S.people.who(t), q = human ? his!.mate!.man : S.mates(c.who === 'rakip' ? 1 - c.team : c.team).find((p) => p !== t && p.idx > 5)!, x = c.from[0], z = -c.side * c.from[1], l = hyp(x, z), ux = -x / l, uz = -z / l, two = [t, q], spots = () => two.map((p) => ({ x: p.x, z: p.z }));
  const clear = () => { for (const p of S.ps) if (!two.includes(p) && p.idx) { p.x = 30 + p.idx; p.z = -c.side * (10 + p.team * 8); p.vx = p.vz = 0; } }; clear(); Object.assign(q, { x: t.x + x - uz * c.by, z: t.z + z + ux * c.by, vx: ux * 5, vz: uz * 5, state: 'move', kick: null }); S.events.length = 0;
  const W = watch(S), way: number[] = []; W.step(); const r: Run = { t: W.all[0], past: Infinity, after: 0, hop: 0, sprint: 8.6 * 1.05 * q.speed * DT, way: '' }; let gone = -1, last = spots(), left = last[0];
  for (let i = 0; i < 260 && gone < 30; i++) {
    clear(); if (human) { const me = I[his!.mate!.seat]; me.mx = ux; me.mz = uz; me.sprint = true; hold(I[his!.seat], 'pass', i >= 80 && i < 90); } else { q.think = 9; Object.assign(S.plan[q.id], { x: t.x + ux * 6 - uz * c.by, z: t.z + uz * 6 + ux * c.by, run: true }); }
    S.step(DT, I); W.step(); S.events.length = 0; way.push(t.x, t.z, q.x, q.z); if (r.t.done) { if (++gone === 0) left = spots()[0]; r.after = Math.max(r.after, hyp(t.x - left.x, t.z - left.z)); two.forEach((p, j) => { r.hop = Math.max(r.hop, hyp(p.x - last[j].x, p.z - last[j].z)); }); }
    else if (r.past === Infinity && (q.x - t.x) * ux + (q.z - t.z) * uz > MATES) r.past = (i + 1) * DT; last = spots();
  } r.way = way.join(); return r;
}
const FROM = [[-4, 0], [4, 0], [0, 4], [-3, 3], [2.5, -2.5]] as const /* along the line from either end, straight and across from the pitch, and from behind */, WHO = ['kişi', 'arkadaş', 'rakip'] as const;
const scenes = (by: number) => WHO.flatMap((who) => ([0, 1] as const).flatMap((team) => ([1, -1] as const).flatMap((side) => FROM.map((from) => ({ c: { team, side, who, from, by }, was: run(Before, { team, side, who, from, by }), now: run(Sim, { team, side, who, from, by }) })))));
const straight = scenes(0), brush = [0.15, 0.4, 0.7].flatMap(scenes), all = [...straight, ...brush], beside = [1.3, -1.6].flatMap(scenes);
console.log(`\n2. Üstüne koşulan ${all.length} taç: iki çizgi, iki takım, beş yön`);
for (const who of WHO) { const L = all.filter((s) => s.c.who === who), T = L.map((s) => s.was.t); ok(`eski hata: ${who} her birinde onu iter`, L.every((s) => s.was.t.off > 0.05), `topun çıktığı yer en az ${cm(least(T.map((t) => t.off)))}, en çok ${(most(T.map((t) => t.off))).toFixed(2)} m kayar`); ok('şimdi ayağı çizgide, top elinde', L.every((s) => s.now.t.done && firm(s.now.t)), `${L.length} taç, ${cm(most(L.map((s) => s.now.t.off)))}`); }
{ const L = all.map((s) => ({ ...s, lap: (s.c.who === 'rakip' ? FOES : MATES) - s.now.t.near })), hit = L.filter((s) => s.lap > -0.02); ok('kimse içinden geçmez, dibine kadar gelebilir', most(L.map((s) => s.lap)) < 0.01 && hit.length > all.length / 2, `iki gövde en çok ${cm(Math.max(0, most(L.map((s) => s.lap))))} iç içe; ${hit.length} taçta değerler`); }
{ const T = all.map((s) => s.now.t), W = all.map((s) => s.was.t); ok('koşan ışınlanmaz, duvara çarpmış gibi de durmaz', all.every((s) => s.now.t.step <= s.now.sprint + 1e-9) && most(T.map((t) => t.jolt)) < 1.2, `adımda en çok ${cm(most(T.map((t) => t.step)))}, kendi deparından hızlı değil; hızı adımda en çok ${most(T.map((t) => t.jolt)).toFixed(2)} m/s değişir, önce ${most(W.map((t) => t.jolt)).toFixed(2)}`); }
{ const L = brush.filter((s) => s.c.by >= 0.4), slow = most(L.map((s) => s.now.past - s.was.past)); ok('omzuna gelen takılmaz, yanından geçip gider', L.every((s) => s.now.past < 1.4) && slow < 0.1, `en geç ${most(L.map((s) => s.now.past)).toFixed(2)} s, öncekinden en çok ${Math.max(0, slow).toFixed(2)} s geç`); }
ok('taç gecikmez', all.every((s) => s.now.t.steps === s.was.t.steps), `${least(all.map((s) => s.now.t.steps))} ile ${most(all.map((s) => s.now.t.steps))} adım, hepsi önceki kadar`);

console.log('\n3. Kuralın sınırı');
{ const L = straight.filter((s) => s.c.who === 'kişi'); ok('top çıkınca atıcı yine itilir', L.every((s) => s.now.after > 0.05), `üstüne yürüyen kişi yarım saniyede en az ${cm(least(L.map((s) => s.now.after)))} iter`); ok('bırakış anında kimse sıçramaz', all.every((s) => s.now.hop <= s.now.sprint + 1e-9), `adımda en çok ${cm(most(all.map((s) => s.now.hop)))}`); }
ok('yanından geçene karışmaz', beside.every((s) => s.now.way === s.was.way), `1,3 ve 1,6 m öteden ${beside.length} koşu bit bit aynı`);

// ------------------------------------------------------------------ the rest of the football
console.log('\n4. Eşlenik maçlar');
{
  const print = (S: Sim) => [S.phase, S.rng.s, S.ball.x, S.ball.y, S.ball.z, ...S.ps.flatMap((p) => [p.x, p.z, p.vx, p.vz, p.face, p.t])].join(), sets = new Map<string, number>(), wrong: string[] = []; let same = 0, split = 0, held = 0, soft = 0;
  for (const seats of [null, [0], [0, 1], [0, 0]] as const) for (let i = 0; i < 6; i++) {
    const m: Match = { seed: 530000 + i, seats }, A = match(Before, m), B = match(Sim, m); let parted = false; for (;;) {
      const a = A.next(), b = B.next(); if (a.done || b.done) { if (a.done !== b.done) wrong.push(`${m.seed} biri önce biter`); break; } const S = b.value; for (const e of S.events) if (e.e === 'kick' && S.sinceKick === 0 && S.rules.direct) sets.set(S.rules.direct, (sets.get(S.rules.direct) ?? 0) + 1); if (S.ball.owner && S.inHands(S.ball.owner)) held++;
      if (print(a.value) === print(S)) continue; parted = true; const s = S.set, t = s?.taker; if (S.phase !== 'setpiece' || s?.kind !== 'throwin' || !S.ps.some((p) => p !== t && Math.hypot(p.x - t!.x, p.z - t!.z) < 2)) wrong.push(`${m.seed} ${S.phase} ${s?.kind}`); break;
    } if (parted) split++; else same++;
  }
  for (let i = 0; i < 12; i++) soft += +throws(Sim, { seed: 530000 + i, seats: [0, 0] }).some((t) => t.done && !firm(t));
  ok('yalnız elinde top olan atıcıya dayanılan taçta ayrılır', !wrong.length && same > split, wrong.slice(0, 4).join(' | ') || `${same} maç bit bit aynı, ${split} maç böyle bir taçta ayrılır`); ok('aynı kalanlarda öteki duran toplar ve kaleci de vardı', ['corner', 'goalkick', 'freekick', 'penalty'].every((k) => sets.has(k)) && held > 600, `${[...sets].map(([k, n]) => `${k} ${n}`).join(', ')}; top ${(held * DT).toFixed(0)} s kalecinin elinde`); ok('iki kişinin aynı takımda oynadığı maçlarda hiçbir taç kaymaz', !soft, '12 maç');
}
console.log(bad ? `\n${bad} HATA` : `\nhepsi sınırların içinde, ${((Date.now() - T0) / 1000).toFixed(0)} s`); process.exitCode = bad ? 1 : 0;
